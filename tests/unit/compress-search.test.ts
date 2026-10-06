import { describe, expect, it } from "vitest";
import {
  MIN_SCALE,
  QUALITY_MAX,
  QUALITY_MIN,
  SearchCancelledError,
  compressToTarget,
  extensionForType,
  labelForType,
  qualityTrialsPerPass,
} from "../../src/features/image-compressor/lib/compressSearch.js";

/**
 * EX-01: the target-size search, proved against a fake encoder.
 *
 * The search's whole contract is about what the encoder *does back* — sizes
 * monotonic in quality, and a blob whose `type` is not what was asked for —
 * and neither of those is reproducible from a real canvas in a node process.
 * The `CanvasEncoder` seam exists for exactly this: the browser legs in
 * `tests/tools/image-compressor.spec.ts` prove the real encoders fit the seam,
 * and this file proves the search behaves when they do and when they don't.
 *
 * The fake canvas is inert: the search only reads `width`/`height` and hands
 * the canvas to the encoder, so a plain object with those two numbers is the
 * whole interface. `document` is stubbed only while a pass steps the
 * dimensions down, because `scaledCanvas` is the one place that touches it.
 */

function fakeCanvas(width = 100, height = 100): HTMLCanvasElement {
  return { width, height } as unknown as HTMLCanvasElement;
}

function blobOfType(type: string, size: number): Blob {
  return new Blob([new Uint8Array(size)], { type });
}

// `scaledCanvas` builds the smaller canvas through `document.createElement`,
// then draws through the 2D context. Neither is observed by the search, so the
// stub only has to not throw.
(globalThis as { document?: unknown }).document = {
  createElement: () => ({
    width: 0,
    height: 0,
    getContext: () => ({ drawImage: () => undefined }),
  }),
};

const jpegLike = (quality: number, scale: number): number =>
  Math.round(quality * 1000 * scale * scale);

describe("compressToTarget: the lossy search", () => {
  it("keeps the largest fit inside the window", async () => {
    const encodes: number[] = [];
    const outcome = await compressToTarget(
      fakeCanvas(),
      "jpg",
      600,
      {
        encode: async (_c, _f, q) => {
          encodes.push(q);
          return blobOfType("image/jpeg", jpegLike(q, 1));
        },
      },
    );
    expect(outcome.reachedTarget).toBe(true);
    expect(outcome.encoderFallback).toBe(false);
    expect(outcome.encodedType).toBe("image/jpeg");
    expect(outcome.quality! * 1000).toBeLessThanOrEqual(600);
    // The search narrowed: every midpoint tried was larger than the kept one,
    // or smaller and rejected. The kept quality is the largest *accepted*.
    const accepted = encodes.filter((q) => jpegLike(q, 1) <= 600);
    expect(outcome.quality).toBe(Math.max(...accepted));
    expect(encodes.length).toBe(qualityTrialsPerPass());
  });

  it("makes the explicit floor attempt only when the window found no fit", async () => {
    // size(q) = q*1000, target 50: every midpoint is over 50 until the window
    // closes at >0.05, and only the floor attempt at QUALITY_MIN fits exactly.
    const encodes: number[] = [];
    const outcome = await compressToTarget(
      fakeCanvas(),
      "webp",
      50,
      {
        encode: async (_c, _f, q) => {
          encodes.push(q);
          return blobOfType("image/webp", jpegLike(q, 1));
        },
      },
    );
    expect(outcome.reachedTarget).toBe(true);
    expect(outcome.quality).toBe(QUALITY_MIN);
    expect(encodes.length).toBe(qualityTrialsPerPass() + 1);
    expect(encodes[encodes.length - 1]).toBe(QUALITY_MIN);
  });

  it("steps dimensions down to the floor and says the target was missed", async () => {
    // size 10000 > any target of 100: nothing fits at any quality. The search
    // owes the caller the *smallest encode it found*, with `reachedTarget:
    // false` — the copy never promises under-target, and this is the state
    // that makes that sentence true.
    const stages: string[] = [];
    let plannedSeen = 0;
    const outcome = await compressToTarget(
      fakeCanvas(100, 100),
      "jpg",
      100,
      {
        encode: async (_c, _f, q) =>
          blobOfType("image/jpeg", jpegLike(q, 1) + 9000),
        onProgress: (p) => {
          stages.push(p.stage);
          plannedSeen = p.planned;
        },
      },
    );
    expect(outcome.reachedTarget).toBe(false);
    expect(outcome.scale).toBe(MIN_SCALE);
    expect(outcome.width).toBe(20); // 100 * 0.2, through the stubbed document
    expect(outcome.blob.size).toBeLessThan(10000);
    expect(stages[0], "first pass is the full size").toContain("full size");
    expect(stages[stages.length - 1], "last pass states its own scale").toContain(
      "20% size",
    );
    expect(plannedSeen).toBe(qualityTrialsPerPass() + 1);
    // Passes until the scale floor: 1, .8, .64, .512, .4096, .32768, .262144,
    // .2097152, .2 — the loop returns only when the *current* pass is at the
    // floor, so eight steps, not seven.
    expect(new Set(stages).size, "each pass names itself").toBe(9);
  });

  it("refuses to binary-search an encoder that ignores quality", async () => {
    // The measured browser fact this whole design hangs on: an unsupported
    // `toBlob` mime returns a PNG *successfully*. One encode, `quality: null`,
    // `encoderFallback: true` — the search must not spend 7 encodes walking a
    // parameter the fallback encoder never read.
    const encodes: number[] = [];
    const outcome = await compressToTarget(
      fakeCanvas(),
      "webp",
      500,
      {
        encode: async () => {
          encodes.push(1);
          return blobOfType("image/png", 275);
        },
      },
    );
    expect(encodes.length).toBe(1);
    expect(outcome.encoderFallback).toBe(true);
    expect(outcome.quality).toBeNull();
    expect(outcome.encodedType).toBe("image/png");
  });

  it("runs PNG as one encode per pass, because there is no knob", async () => {
    let encodes = 0;
    const planned: number[] = [];
    const outcome = await compressToTarget(
      fakeCanvas(),
      "png",
      100,
      {
        encode: async () => {
          encodes += 1;
          return blobOfType("image/png", 5000);
        },
        onProgress: (p) => planned.push(p.planned),
      },
    );
    expect(outcome.reachedTarget).toBe(false);
    expect(outcome.encoderFallback).toBe(false);
    expect(encodes).toBe(9); // one per dimension pass, no quality walk
    expect([...new Set(planned)], "the denominator says one").toEqual([1]);
  });

  it("cancels a superseded search instead of downloading two results", async () => {
    let allow = true;
    await expect(
      compressToTarget(fakeCanvas(), "jpg", 600, {
        encode: async () => {
          if (!allow) throw new SearchCancelledError();
          allow = false; // cancel from the second encode onward
          return blobOfType("image/jpeg", 100);
        },
        shouldCancel: () => !allow,
      }),
    ).rejects.toBeInstanceOf(SearchCancelledError);
  });

  it("reports progress against the pass it is in, not the whole search", async () => {
    const done: number[] = [];
    await compressToTarget(fakeCanvas(), "jpg", 600, {
      encode: async (_c, _f, q) => blobOfType("image/jpeg", jpegLike(q, 1)),
      onProgress: (p) => done.push(p.done),
    });
    expect(done).toEqual([1, 2, 3, 4, 5, 6]);
  });
});

describe("the type-reading helpers", () => {
  it("name files and labels by what the blob actually is", () => {
    expect(extensionForType("image/jpeg")).toBe("jpg");
    expect(extensionForType("image/webp")).toBe("webp");
    expect(extensionForType("image/png")).toBe("png");
    expect(extensionForType("image/avif")).toBe("img");
    expect(labelForType("image/jpeg")).toBe("JPEG");
    expect(labelForType("image/webp")).toBe("WebP");
    expect(labelForType("image/png")).toBe("PNG");
    expect(labelForType("image/avif")).toBe("image/avif");
  });

  it("pins the window so the progress denominator cannot drift from the loop", () => {
    // `qualityTrialsPerPass` is the bar's denominator; if the epsilon or the
    // bounds change without the loop's halving, every browser-leg progress
    // assertion silently lies.
    expect(QUALITY_MIN).toBe(0.05);
    expect(QUALITY_MAX).toBe(0.95);
    expect(qualityTrialsPerPass()).toBe(6);
    expect(MIN_SCALE).toBe(0.2);
  });
});
