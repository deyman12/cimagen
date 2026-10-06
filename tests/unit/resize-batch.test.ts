import { describe, expect, it } from "vitest";
import JSZip from "jszip";
import {
  MAX_DIMENSION,
  CUSTOM_PRESET_ID,
  type ResizeSettings,
} from "../../src/features/image-resizer/lib/resizeMath.js";
import {
  ResizeCancelledError,
  bytesLabel,
  outputName,
  resizeItemsToZip,
  type ResizeQueueItem,
} from "../../src/features/image-resizer/lib/resizeBatch.js";

/**
 * EX-02: the batch queue, proved with an inert canvas and a fake encoder.
 *
 * `resampleToSize` and `exportCanvasToBlob` only exist in a browser, so this file
 * cannot prove that a resized picture looks right — `tests/tools/image-resizer.spec.ts`
 * drives the real pipeline and reads back the pixels. What is provable here is the
 * queue's promises, which are the parts a browser test is bad at: that an
 * over-limit row skips *only itself*, that a superseded job cannot publish a
 * half-built ZIP, that the files are handled one at a time (the claim behind the
 * memory bound), and that the entry names are the sizes the user was shown.
 */

type FakeCanvas = {
  width: number;
  height: number;
  getContext: (kind: string) => {
    drawImage: () => void;
    imageSmoothingEnabled: boolean;
    imageSmoothingQuality: string;
  };
};

function fakeCanvas(width: number, height: number): FakeCanvas {
  return {
    width,
    height,
    getContext: () => ({
      drawImage: () => undefined,
      imageSmoothingEnabled: false,
      imageSmoothingQuality: "low",
    }),
  };
}

// `resampleToSize` builds its output through `document.createElement`; a plain
// object with settable width/height is the whole interface it uses.
(globalThis as { document?: unknown }).document = {
  createElement: () => fakeCanvas(0, 0),
};

function makeItem(id: string, name: string, width: number, height: number): ResizeQueueItem & {
  file: File;
} {
  const file = new File([new Uint8Array(4)], name, { type: "image/png" });
  Object.defineProperty(file, "__size", { value: { width, height } });
  return { id, file, name, source: { width, height } };
}

function settings(partial: Partial<ResizeSettings> = {}): ResizeSettings {
  return {
    mode: "pixels",
    width: 100,
    height: 50,
    percent: 100,
    lockAspect: false,
    presetId: CUSTOM_PRESET_ID,
    ...partial,
  };
}

type EncodeCall = {
  width: number;
  height: number;
  format: string;
  quality: number;
};

/**
 * The queue hands whatever the encoder returned to JSZip, and JSZip reads a real
 * `Blob` through `FileReader`, which this process does not have — it rejects
 * asynchronously and the rejection outlives the assertion. So the double is a
 * `Uint8Array` carrying the two fields the product actually reads, `size` and
 * `type`. The real Blob path is proven end to end by
 * `tests/tools/image-resizer.spec.ts`, which unzips a downloaded archive.
 */
function fakeBlob(size: number, type: string): Blob {
  return Object.assign(new Uint8Array(size), { size, type }) as unknown as Blob;
}

function harness(options: {
  blobType?: string;
  failOnCall?: number;
} = {}) {
  const calls: EncodeCall[] = [];
  const decodeCalls: string[] = [];
  let inFlight = 0;
  let peakConcurrency = 0;

  const encode = async (
    canvas: HTMLCanvasElement,
    format: "png" | "jpg" | "webp",
    quality: number,
  ): Promise<Blob> => {
    const index = calls.length + 1;
    calls.push({
      width: canvas.width,
      height: canvas.height,
      format,
      quality,
    });
    if (options.failOnCall === index) throw new Error("Encoder refused this file.");
    return fakeBlob(8, options.blobType ?? "image/png");
  };

  const decode = async (file: File): Promise<HTMLCanvasElement> => {
    inFlight += 1;
    peakConcurrency = Math.max(peakConcurrency, inFlight);
    decodeCalls.push(file.name);
    const size = (
      file as unknown as { __size: { width: number; height: number } }
    ).__size;
    await Promise.resolve();
    inFlight -= 1;
    return fakeCanvas(size.width, size.height) as unknown as HTMLCanvasElement;
  };

  const names: string[] = [];
  const seal = captureSeal(names);

  return {
    calls,
    decodeCalls,
    encode,
    decode,
    names,
    seal,
    peak: (): number => peakConcurrency,
  };
}

/**
 * Stands in for `zip.generateAsync`, which needs a `FileReader` this process does
 * not have. The names it records are the promise being tested: what the user is
 * told a row will be called is what the archive has to be called.
 */
function captureSeal(names: string[]): (archive: JSZip) => Promise<Blob> {
  return async (archive) => {
    names.push(...Object.keys(archive.files));
    return new Blob([new Uint8Array(1)], { type: "application/zip" });
  };
}

describe("outputName", () => {
  it("carries the size it was written at and the requested spelling", () => {
    expect(outputName("photo.png", { width: 640, height: 360 }, "jpg")).toBe(
      "photo_640x360.jpg",
    );
    expect(outputName("no extension", { width: 1, height: 1 }, "webp")).toBe(
      "no extension_1x1.webp",
    );
    expect(outputName("archive.tar.gz", { width: 2, height: 3 }, "png")).toBe(
      "archive.tar_2x3.png",
    );
  });

  it("does not leave an empty stem behind", () => {
    expect(outputName(".png", { width: 4, height: 4 }, "png")).toBe("image_4x4.png");
  });
});

/**
 * One queue prints a size in two places — each row and the export card's summary —
 * so the arithmetic lives once. It is *not* promoted to `src/shared`: this
 * measures a browser-reported byte count, and `reports/104` records that
 * `image-compressor`, `watermark-tool` and `metadata-viewer` each already spell
 * their own bytes (different rounding, different units), so a shared formatter
 * would silently rewrite three existing screens.
 */
describe("bytesLabel", () => {
  it("prints raw bytes below the first threshold", () => {
    expect(bytesLabel(0)).toBe("0 B");
    expect(bytesLabel(1023)).toBe("1023 B");
  });

  it("switches to KB at exactly 1024 and keeps one decimal", () => {
    expect(bytesLabel(1024)).toBe("1.0 KB");
    expect(bytesLabel(1536)).toBe("1.5 KB");
    expect(bytesLabel(1024 * 1024 - 1)).toBe("1024.0 KB");
  });

  it("switches to MB at exactly 1 MiB and keeps two decimals", () => {
    expect(bytesLabel(1024 * 1024)).toBe("1.00 MB");
    expect(bytesLabel(5_011_973)).toBe("4.78 MB");
  });
});

describe("the batch queue", () => {
  it("writes every ready file into one ZIP, at the size the panel showed", async () => {
    const h = harness();
    const items = [
      makeItem("a", "first.png", 1000, 500),
      makeItem("b", "second.png", 800, 400),
    ];

    const result = await resizeItemsToZip(items, {
      format: "png",
      settings: settings({ width: 100, height: 50 }),
      decode: h.decode,
      encode: h.encode,
      seal: h.seal,
    });

    expect(h.names.sort()).toEqual([
      "first_100x50.png",
      "second_100x50.png",
    ]);
    expect(result.outcomes).toEqual([
      { id: "a", status: "done", filename: "first_100x50.png", bytes: 8, message: null },
      { id: "b", status: "done", filename: "second_100x50.png", bytes: 8, message: null },
    ]);
    expect(h.calls).toEqual([
      { width: 100, height: 50, format: "png", quality: 0.92 },
      { width: 100, height: 50, format: "png", quality: 0.92 },
    ]);
  });

  it("resolves each row against its own source, so a locked resize is per file", async () => {
    const h = harness();
    const items = [
      makeItem("a", "wide.png", 1000, 500),
      makeItem("b", "tall.png", 500, 1000),
    ];

    const result = await resizeItemsToZip(items, {
      format: "png",
      // One width field, two shapes: the lock derives each height from the row's
      // own ratio, which is the reason it lives in the resolver rather than in the
      // panel's writers. A paired (500 x 500) target stretched both of these.
      settings: settings({ width: 500, height: 500, lockAspect: true }),
      decode: h.decode,
      encode: h.encode,
      seal: h.seal,
    });

    expect(h.names.sort()).toEqual(["tall_500x1000.png", "wide_500x250.png"]);
    expect(result.outcomes.map((outcome) => outcome.filename)).toEqual([
      "wide_500x250.png",
      "tall_500x1000.png",
    ]);
    expect(h.calls).toEqual([
      { width: 500, height: 250, format: "png", quality: 0.92 },
      { width: 500, height: 1000, format: "png", quality: 0.92 },
    ]);
  });

  it("scales each row by its own source in percent mode", async () => {
    const h = harness();
    const items = [
      makeItem("a", "wide.png", 1000, 500),
      makeItem("b", "tall.png", 500, 1000),
    ];

    await resizeItemsToZip(items, {
      format: "png",
      settings: settings({ mode: "percent", percent: 50 }),
      decode: h.decode,
      encode: h.encode,
      seal: h.seal,
    });

    expect(h.names.sort()).toEqual(["tall_250x500.png", "wide_500x250.png"]);
  });

  it("skips an over-limit row and still delivers the rest", async () => {
    const h = harness();
    const items = [
      // Percent mode is where one setting can overflow for one source and not
      // another: 5000 x 5000 at 400 % is 20000, which the measured browser
      // blank-canvas refuses; 1000 x 1000 at the same setting is 4000.
      makeItem("big", "big.png", 5000, 5000),
      makeItem("small", "small.png", 1000, 1000),
    ];

    const result = await resizeItemsToZip(items, {
      format: "png",
      settings: settings({ mode: "percent", percent: 400 }),
      decode: h.decode,
      encode: h.encode,
      seal: h.seal,
    });

    expect(result.outcomes.map((outcome) => [outcome.id, outcome.status])).toEqual([
      ["big", "failed"],
      ["small", "done"],
    ]);
    expect(result.outcomes[0]?.message).toBe(
      "20000 x 20000 exceeds the 16384 px limit",
    );
    expect(h.names).toEqual(["small_4000x4000.png"]);
    expect(h.calls).toEqual([
      { width: 4000, height: 4000, format: "png", quality: 0.92 },
    ]);
  });

  it("refuses a pixel target above the measured bound before touching the encoder", async () => {
    const h = harness();
    const result = await resizeItemsToZip([makeItem("a", "one.png", 100, 100)], {
      format: "png",
      settings: settings({ width: MAX_DIMENSION + 1, height: 10 }),
      decode: h.decode,
      encode: h.encode,
      seal: h.seal,
    });

    expect(result.outcomes[0]).toEqual({
      id: "a",
      status: "failed",
      filename: null,
      bytes: null,
      message: `${MAX_DIMENSION + 1} x 10 exceeds the ${MAX_DIMENSION} px limit`,
    });
    expect(h.calls).toEqual([]);
  });

  it("skips a row whose *derived* height overflows while the width is legal", async () => {
    const h = harness();
    const items = [
      makeItem("tall", "tall.png", 100, 3000),
      makeItem("square", "square.png", 100, 100),
    ];

    const result = await resizeItemsToZip(items, {
      format: "png",
      settings: settings({ width: 4000, height: 4000, lockAspect: true }),
      decode: h.decode,
      encode: h.encode,
      seal: h.seal,
    });

    expect(result.outcomes.map((outcome) => [outcome.id, outcome.status])).toEqual([
      ["tall", "failed"],
      ["square", "done"],
    ]);
    expect(result.outcomes[0]?.message).toBe(
      `4000 x ${30 * 4000} exceeds the ${MAX_DIMENSION} px limit`,
    );
    expect(h.names).toEqual(["square_4000x4000.png"]);
  });

  it("keeps going when the encoder itself refuses one file", async () => {
    const h = harness({ failOnCall: 1 });
    const items = [
      makeItem("a", "one.png", 100, 100),
      makeItem("b", "two.png", 200, 200),
    ];

    const result = await resizeItemsToZip(items, {
      format: "png",
      settings: settings({ width: 10, height: 10 }),
      decode: h.decode,
      encode: h.encode,
      seal: h.seal,
    });

    expect(result.outcomes.map((outcome) => outcome.status)).toEqual([
      "failed",
      "done",
    ]);
    expect(result.outcomes[0]?.message).toBe("Encoder refused this file.");
    expect(h.names).toEqual(["two_10x10.png"]);
  });

  it("reports a silent re-encode instead of trusting the requested format", async () => {
    // EX-01's lesson: a browser that cannot encode a type answers with a PNG and
    // no error. The row has to say what the bytes actually are.
    const h = harness({ blobType: "image/png" });
    const items = [makeItem("a", "one.png", 100, 100)];

    const result = await resizeItemsToZip(items, {
      format: "webp",
      settings: settings({ width: 10, height: 10 }),
      decode: h.decode,
      encode: h.encode,
      seal: h.seal,
    });

    expect(result.outcomes[0]).toEqual({
      id: "a",
      status: "done",
      filename: "one_10x10.webp",
      bytes: 8,
      message: "Encoded as image/png.",
    });
  });

  it("aborts the whole job when a newer export claims the surface", async () => {
    const h = harness();
    const items = [
      makeItem("a", "one.png", 100, 100),
      makeItem("b", "two.png", 200, 200),
    ];
    let claims = 0;

    await expect(
      resizeItemsToZip(items, {
        format: "png",
        settings: settings({ width: 10, height: 10 }),
        decode: h.decode,
        encode: h.encode,
        seal: h.seal,
        shouldCancel: () => {
          claims += 1;
          return claims > 1;
        },
      }),
    ).rejects.toBeInstanceOf(ResizeCancelledError);

    // The first file was encoded and then thrown away with the ZIP that never
    // shipped: a superseded job cannot hand the user a partial archive.
    expect(h.calls).toHaveLength(1);
  });

  it("handles the queue one file at a time, which is what bounds the memory", async () => {
    const h = harness();
    const items = [
      makeItem("a", "one.png", 100, 100),
      makeItem("b", "two.png", 200, 200),
      makeItem("c", "three.png", 300, 300),
    ];

    await resizeItemsToZip(items, {
      format: "png",
      settings: settings({ width: 10, height: 10 }),
      decode: h.decode,
      encode: h.encode,
      seal: h.seal,
    });

    expect(h.decodeCalls).toEqual(["one.png", "two.png", "three.png"]);
    expect(h.peak()).toBe(1);
  });

  it("counts progress off the files it attempted, failures included", async () => {
    const h = harness({ failOnCall: 1 });
    const steps: Array<[number, number, string]> = [];
    const items = [
      makeItem("a", "one.png", 100, 100),
      makeItem("b", "two.png", 200, 200),
    ];

    await resizeItemsToZip(items, {
      format: "png",
      settings: settings({ width: 10, height: 10 }),
      decode: h.decode,
      encode: h.encode,
      seal: h.seal,
      onProgress: (progress) =>
        steps.push([progress.done, progress.planned, progress.stage]),
    });

    expect(steps).toEqual([
      [0, 2, "Resizing 2 images"],
      [1, 2, "Resizing 1 of 2"],
      [2, 2, "Resizing 2 of 2"],
    ]);
  });

  it("names the singular stage for a queue of one", async () => {
    const h = harness();
    const stages: string[] = [];

    const result = await resizeItemsToZip([makeItem("a", "one.png", 100, 100)], {
      format: "png",
      settings: settings({ width: 10, height: 10 }),
      decode: h.decode,
      encode: h.encode,
      seal: h.seal,
      onProgress: (progress) => stages.push(progress.stage),
    });

    expect(stages[0]).toBe("Resizing 1 image");
    expect(result.outcomes).toHaveLength(1);
  });

  it("produces an empty archive rather than throwing on a queue with nothing in it", async () => {
    const h = harness();
    const result = await resizeItemsToZip([], {
      format: "png",
      settings: settings(),
      decode: h.decode,
      encode: h.encode,
      seal: h.seal,
    });

    expect(result.outcomes).toEqual([]);
    expect(h.names).toEqual([]);
    expect(result.blob.type).toBe("application/zip");
    expect(h.calls).toEqual([]);
  });
});
