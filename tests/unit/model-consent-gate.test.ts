import { describe, expect, it, beforeAll, beforeEach } from "vitest";

import {
  buildModelFileIndex,
  buildModelUrlPrefixes,
  capabilityForUrl,
  disclosureFiles,
  getModelCapabilityIds,
  MODEL_CAPABILITIES,
  ocrCoreUrl,
  ocrLangPath,
  resolveCapabilities,
  upscalerModelJson,
  wasmSimdSupported,
  weightsFiles,
  type ModelFileAsset,
} from "../../src/shared/model/modelAssets.js";
import {
  approveModels,
  cancelModels,
  evictRejectedLoad,
  getGateSnapshot,
  installModelFetchGate,
  isModelDownloadDeclined,
  isModelUrl,
  missingModelBytes,
  missingModelFiles,
  ModelDownloadDeclinedError,
  requireModels,
  subscribeGate,
  __resetModelGateForTests,
} from "../../src/shared/model/modelGate.js";
import { listVaultEntries, matchModel, storeModel } from "../../src/shared/model/modelVault.js";
import { UPSCALER_MODELS } from "../../src/features/image-upscaler/lib/modelRegistry.js";

/**
 * QL-1..QL-3: the model byte manifest, the consent gate and the vault.
 *
 * DEC-Q4-1 says no model byte may move without a dialog that names the model and
 * its size first. That is a claim about three things at once — the numbers the
 * dialog can quote, the state machine that blocks a call site, and the `fetch`
 * patch that blocks a path nobody primed — so all three are driven here.
 *
 * The suite runs in Node (`vitest.config.ts`), which is exactly the environment
 * the gate must survive: `absoluteUrl` falls back to `http://localhost/` instead
 * of touching `location`, and the vault is stubbed through the same
 * `globalThis.caches` surface the browser provides. A capability is granted at
 * most once per file, so each scenario below uses its own capability id and the
 * session grants cannot leak between tests.
 */

// ---------------------------------------------------------------------------
// Fakes
// ---------------------------------------------------------------------------

/** Body-recycling Cache: a real vault hands out a readable response per match. */
class FakeVault {
  private bodies = new Map<string, { body: string; contentType: string }>();

  async match(input: string): Promise<Response | null> {
    const stored = this.bodies.get(new URL(input, "http://localhost/").href);
    if (!stored) return null;
    return new Response(stored.body, {
      headers: { "content-type": stored.contentType },
    });
  }

  async put(input: string, response: Response): Promise<void> {
    const body = await response.clone().text();
    this.bodies.set(new URL(input, "http://localhost/").href, {
      body,
      contentType: response.headers.get("content-type") ?? "application/octet-stream",
    });
  }

  async keys(): Promise<{ url: string; headers: Headers }[]> {
    return [...this.bodies.keys()].map((url) => ({
      url,
      headers: new Headers(),
    }));
  }

  async delete(input: string): Promise<boolean> {
    return this.bodies.delete(new URL(input, "http://localhost/").href);
  }

  get size(): number {
    return this.bodies.size;
  }
}

const vault = new FakeVault();

/** Every request that would have reached the network, post-gate. */
let wire: string[] = [];
let failNext = false;
/** A request that never gets an answer — an offline click, not a bad server. */
let dropNext = false;

const okResponse = (url: string): Response =>
  new Response(`bytes-for:${url}`, {
    status: 200,
    headers: { "content-type": "application/octet-stream" },
  });

const absolute = (path: string): string => new URL(path, "http://localhost/").href;

const fileFor = (capabilityId: string, label: string): ModelFileAsset => {
  const file = disclosureFiles([capabilityId]).find((entry) => entry.label === label);
  if (!file) throw new Error(`no disclosed file labelled ${label} in ${capabilityId}`);
  return file;
};

const totalOf = (capabilityIds: string[]): number =>
  disclosureFiles(capabilityIds).reduce((sum, file) => sum + file.bytes, 0);

const hasCapability = (id: string): boolean =>
  (getGateSnapshot().request?.capabilities ?? []).some((capability) => capability.id === id);

const waitForState = async (predicate: () => boolean): Promise<void> => {
  // The gate reaches its dialog through a few awaited cache reads, so the test
  // yields ticks rather than assuming one microtask is enough.
  for (let tick = 0; tick < 100; tick += 1) {
    if (predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  throw new Error("the gate did not reach the expected state");
};

const waitForDialog = async (): Promise<void> => {
  await waitForState(() => getGateSnapshot().request !== null);
};

/**
 * Wait for the dialog to close on its own. The ready frame is held for a fixed
 * wall-clock beat, so this is time-based rather than a tick budget: a
 * `waitForState` poll could give up before the dwell elapses.
 */
const waitForClosed = async (): Promise<void> => {
  const deadline = Date.now() + 3_000;
  while (getGateSnapshot().request !== null) {
    if (Date.now() > deadline) {
      throw new Error("the ready frame did not close within its dwell");
    }
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
};

beforeAll(() => {
  // The vault is a global the module reads lazily, and `installModelFetchGate`
  // binds the fetch that exists at install time — so both are in place once,
  // before the gate's own memoised cache and interceptor are built.
  (globalThis as { caches?: unknown }).caches = {
    open: async () => vault,
  } as unknown as CacheStorage;

  const recorder = async (input: RequestInfo | URL): Promise<Response> => {
    const url = absolute(typeof input === "string" ? input : String(input));
    wire.push(url);
    if (dropNext) {
      throw new TypeError("Failed to fetch");
    }
    if (failNext) {
      return new Response("nope", { status: 503 });
    }
    return okResponse(url);
  };
  globalThis.fetch = recorder as unknown as typeof fetch;
  installModelFetchGate();
});

beforeEach(() => {
  wire = [];
  failNext = false;
  dropNext = false;
  // The ready frame auto-closes on a timer. A scenario that ends while that
  // beat is still pending must not hand its timer to the next one.
  __resetModelGateForTests();
});

// ---------------------------------------------------------------------------
// QL-1/QL-3: the manifest is the single place a model byte is named
// ---------------------------------------------------------------------------

describe("the model byte manifest", () => {
  it("is keyed by its own ids and never names a zero-byte file", () => {
    const ids = getModelCapabilityIds();
    expect(ids).toEqual([
      "mediapipe-runtime",
      "face-detection",
      "background-removal",
      "upscale-slim-x2",
      "upscale-slim-x4",
      "upscale-medium-x2",
      "upscale-medium-x4",
      "upscale-legacy-x2",
      "upscale-legacy-x4",
      "upscale-thick-x2",
      "upscale-thick-x4",
      "ocr-runtime",
      "ocr-eng",
      "ocr-ind",
    ]);

    const urls = new Set<string>();
    for (const [key, capability] of Object.entries(MODEL_CAPABILITIES)) {
      expect(capability.id, `capability key ${key} declares its own id`).toBe(key);
      expect(capability.label.length, key).toBeGreaterThan(0);
      expect(capability.files.length, key).toBeGreaterThan(0);
      for (const file of capability.files) {
        expect(file.bytes, `${key} ${file.label} is measured`).toBeGreaterThan(0);
        expect(Number.isInteger(file.bytes), `${key} ${file.label} is bytes`).toBe(true);
        expect(
          /^https:\/\//.test(file.url) || file.url.startsWith("/"),
          `${file.url} is a URL or an app-absolute path`,
        ).toBe(true);
        urls.add(file.url);
      }
      for (const required of capability.requires || []) {
        expect(ids, `${key} requires a declared capability`).toContain(required);
      }
    }

    // One identity per byte: the same URL in two capabilities would make the
    // "who owns this file" answer in the dialog a coin flip.
    expect(urls.size).toBe(
      Object.values(MODEL_CAPABILITIES).reduce((sum, c) => sum + c.files.length, 0),
    );
  });

  it("pins the disclosed totals the dialog quotes", () => {
    // Measured in reports/128: fetch each remote URL, stat each bundled asset.
    // Both are the SIMD device's numbers — see the variant test below for why
    // a runtime that cannot run that pair legitimately has different totals.
    expect(
      wasmSimdSupported(),
      "these pins are the WASM-SIMD pair's bytes; this runtime probes false",
    ).toBe(true);
    expect(totalOf(["face-detection"])).toBe(12_064_080);
    expect(totalOf(["background-removal"])).toBe(14_614_510);
    expect(totalOf(["upscale-slim-x2"])).toBe(900_636);
    expect(totalOf(["upscale-medium-x2"])).toBe(2_802_991);
    expect(totalOf(["upscale-legacy-x4"])).toBe(2_696_545);
    expect(totalOf(["upscale-thick-x4"])).toBe(29_236_958);
    expect(totalOf(["ocr-eng"])).toBe(6_963_652);
  });

  it("enumerates shards up front so the heaviest tier asks once", () => {
    const thick = disclosureFiles(["upscale-thick-x2"]);
    expect(thick).toHaveLength(8); // model.json + 7 shards
    expect(thick.filter((file) => file.kind === "weights")).toHaveLength(8);
    // The last shard is the remainder, not another full 4 MiB.
    expect(thick[thick.length - 1]?.bytes).toBe(3_794_048);
  });

  it("discloses the variant this device can run, and holds the other back", () => {
    // Both runtimes choose a WASM variant by probing the engine, so the
    // manifest chooses with the same probe: a dialog that names bytes this
    // device will never fetch is a consent nobody gave (QL-2).
    const simd = wasmSimdSupported();
    expect(
      simd,
      "the pinned totals below are the SIMD pair's; a runtime without WASM SIMD " +
        "has no business asserting them",
    ).toBe(true);

    const names = (files: ModelFileAsset[]): string[] =>
      files.map((file) => file.url.split("/").pop() || file.url);

    const runtime = MODEL_CAPABILITIES["mediapipe-runtime"]?.files || [];
    expect(names(runtime.filter((file) => !file.fallback))).toEqual([
      "vision_wasm_internal.js",
      "vision_wasm_internal.wasm",
    ]);
    expect(names(runtime.filter((file) => file.fallback))).toEqual([
      "vision_wasm_nosimd_internal.js",
      "vision_wasm_nosimd_internal.wasm",
    ]);
    expect(
      disclosureFiles(["face-detection"]).some((file) => /nosimd/.test(file.url)),
      "the held-back pair is not part of this device's disclosure",
    ).toBe(false);
    expect(
      weightsFiles(["mediapipe-runtime"]),
      "a runtime file is never the reason a dialog opens",
    ).toEqual([]);

    // The property, not one device's answer: every file name either runtime can
    // request for itself is declared, so none of them can arrive unasked-for.
    const index = buildModelFileIndex();
    for (const name of [
      "vision_wasm_internal.js",
      "vision_wasm_internal.wasm",
      "vision_wasm_nosimd_internal.js",
      "vision_wasm_nosimd_internal.wasm",
    ]) {
      expect(
        [...index.keys()].some((url) => url.endsWith(`/models/mediapipe/wasm/${name}`)),
        name,
      ).toBe(true);
    }

    expect(ocrCoreUrl().endsWith(".js"), "a `.js` corePath is loaded verbatim").toBe(
      true,
    );
    expect(index.has(ocrCoreUrl()), "the pinned core is a disclosed file").toBe(true);
    expect(ocrCoreUrl().split("/").pop()).toBe(
      simd ? "tesseract-core-simd-lstm.wasm.js" : "tesseract-core-lstm.wasm.js",
    );
  });

  it("declares a shared runtime byte once, so two languages bill the core once", () => {
    const both = disclosureFiles(["ocr-eng", "ocr-ind"]);
    expect(both.filter((file) => file.label === "OCR runtime")).toHaveLength(1);
    expect(both.reduce((sum, file) => sum + file.bytes, 0)).toBe(
      111_307 + 3_899_472 + 2_952_873 + 1_194_182,
    );
    expect(
      disclosureFiles(["face-detection", "background-removal"]).filter(
        (file) => file.label === "MediaPipe WASM runtime",
      ),
    ).toHaveLength(1);
  });

  it("maps every declared URL back to the capability that owns it", () => {
    const index = buildModelFileIndex();
    for (const capability of Object.values(MODEL_CAPABILITIES)) {
      for (const file of capability.files) {
        expect(index.get(file.url)?.label, file.url).toBe(file.label);
        expect(capabilityForUrl(file.url), file.url).toBe(capability.id);
      }
    }
  });

  it("refuses a URL it does not measure, naming the file to fix", () => {
    expect(() => capabilityForUrl("https://cdn.jsdelivr.net/npm/@upscalerjs/unknown@1/model.json")).toThrow(
      /modelAssets\.ts/,
    );
    expect(() => resolveCapabilities(["not-a-capability"])).toThrow(
      /Unknown model capability "not-a-capability"/,
    );
  });

  it("gates exactly the model prefixes, and nothing else", () => {
    const prefixes = buildModelUrlPrefixes();
    expect(prefixes).toHaveLength(2);
    for (const prefix of prefixes) {
      expect(isModelUrl(`${prefix}x/y`), prefix).toBe(true);
    }
    expect(isModelUrl("https://example.com/models/a.wasm")).toBe(false);
    expect(isModelUrl("/api/things")).toBe(false);
  });
});

describe("the manifest is the one owner of a model URL", () => {
  it("is what the upscaler registry loads, per model and scale", () => {
    for (const entry of UPSCALER_MODELS) {
      const slug = entry.id.replace(/^esrgan-/, "");
      for (const scale of entry.scaleOptions) {
        expect(
          entry.remoteModelPaths?.[scale],
          `${entry.id} ${scale}x comes from the manifest`,
        ).toBe(upscalerModelJson(slug, scale));
        expect(() => capabilityForUrl(upscalerModelJson(slug, scale))).not.toThrow();
      }
    }
    expect(() => upscalerModelJson("slim", 8)).toThrow(/not in the download manifest/);
  });

  it("spells the OCR language path from the measured traineddata URL", () => {
    expect(ocrLangPath("eng")).toBe(
      fileFor("ocr-eng", "English language data").url.replace(/\/eng\.traineddata\.gz$/, ""),
    );
    expect(ocrLangPath("ind")).toBe(
      fileFor("ocr-ind", "Indonesian language data").url.replace(/\/ind\.traineddata\.gz$/, ""),
    );
    expect(ocrLangPath("fra"), "unmeasured: the library default, and the gate refuses").toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// QL-2: a call site asks before a byte moves
// ---------------------------------------------------------------------------

describe("requireModels", () => {
  it("is silent for nothing to do", async () => {
    await requireModels([]);
    expect(getGateSnapshot().request).toBeNull();
  });

  it("asks with the measured bytes of exactly what is missing", async () => {
    const pending = requireModels(["upscale-slim-x2"]);
    await waitForDialog();

    const snapshot = getGateSnapshot();
    expect(snapshot.phase).toBe("asking");
    expect(snapshot.request?.totalBytes).toBe(900_636);
    expect(snapshot.request?.files.map((file) => file.label)).toEqual([
      "ESRGAN Slim 2x weights",
      "group1-shard1of1.bin",
    ]);
    expect(snapshot.request?.files.every((file) => file.host === "cdn.jsdelivr.net")).toBe(
      true,
    );
    expect(wire, "asking is not fetching").toEqual([]);

    cancelModels();
    await expect(pending).rejects.toBeInstanceOf(ModelDownloadDeclinedError);
    expect(getGateSnapshot().request).toBeNull();
  });

  it("reads the declined shape at the far end of a serialized error", async () => {
    const pending = requireModels(["upscale-slim-x4"]);
    await waitForDialog();
    cancelModels();
    const error = await pending.then(
      () => null,
      (caught: unknown) => caught,
    );
    expect(isModelDownloadDeclined(error)).toBe(true);
    expect(isModelDownloadDeclined(new Error("unrelated"))).toBe(false);
  });

  it("loads without a dialog once its weights are on the device", async () => {
    const files = weightsFiles(["upscale-medium-x4"]);
    expect(files).toHaveLength(2);
    for (const file of files) {
      await storeModel(file.url, okResponse(file.url));
    }

    await expect(missingModelBytes(["upscale-medium-x4"])).resolves.toBe(0);
    await expect(requireModels(["upscale-medium-x4"])).resolves.toBeUndefined();
    expect(getGateSnapshot().request).toBeNull();
    expect(wire, "a vaulted capability costs no request").toEqual([]);
  });

  it("still counts a remote weight as missing when the vault holds the rest", async () => {
    // tesseract's traineddata is fetched in the worker's own scope, so the vault
    // cannot hold it and the capability asks once per session (QL-5 honesty).
    await storeModel(
      fileFor("ocr-ind", "OCR worker").url,
      okResponse("worker"),
    );
    const missing = await missingModelFiles(["ocr-ind"]);
    expect(missing.map((file) => file.label)).toContain("Indonesian language data");
    expect(totalOf(["ocr-ind"])).toBe(
      missing.reduce((sum, file) => sum + file.bytes, 0),
    );
  });

  it("downloads what it disclosed, into the vault, and reports progress", async () => {
    const pending = requireModels(["upscale-legacy-x2"]);
    await waitForDialog();
    const disclosed = getGateSnapshot().request?.files ?? [];
    expect(disclosed).toHaveLength(2);

    approveModels();
    expect(getGateSnapshot().phase).toBe("downloading");
    await pending;

    expect(wire.sort()).toEqual(
      disclosed.map((file) => file.url).sort(),
    );
    // The tool is released the moment the bytes land; the ready frame then
    // closes on its own a beat later.
    await waitForClosed();
    expect(getGateSnapshot().request, "the ready beat closes by itself").toBeNull();
    for (const file of disclosed) {
      expect(await matchModel(file.url), file.label).not.toBeNull();
    }

    // A second call is silent: consent was earned by the download, not re-asked.
    wire = [];
    await requireModels(["upscale-legacy-x2"]);
    expect(wire).toEqual([]);
    expect(getGateSnapshot().request).toBeNull();
  });

  it("surfaces a failed byte as an error, not a hung promise", async () => {
    const pending = requireModels(["upscale-legacy-x4"]);
    await waitForDialog();
    failNext = true;
    approveModels();

    await expect(pending).rejects.toThrow(/Could not download .* \(HTTP 503\)/);
    expect(getGateSnapshot().request).toBeNull();
  });

  it("explains a request that never completed, and re-asks after it", async () => {
    // The offline arm. `TypeError: Failed to fetch` is true about the browser and
    // useless to the user, so the gate keeps the file it was on about and adds the
    // remedy — without inventing a status code (QL-5: no integrity lies).
    const pending = requireModels(["background-removal"]);
    await waitForDialog();
    dropNext = true;
    approveModels();

    const message = await pending.then(
      () => "",
      (error: unknown) => (error as Error).message,
    );
    const labels = disclosureFiles(["background-removal"]).map((file) => file.label);
    expect(message, message).toContain("Could not download ");
    expect(
      labels.some((label) => message.includes(label)),
      `the error names the file it was on about: ${message}`,
    ).toBe(true);
    expect(message).toMatch(/network request did not complete/);
    expect(
      message,
      "no status code is invented for a request that never got an answer",
    ).not.toMatch(/HTTP/);
    expect(getGateSnapshot().request).toBeNull();

    // And the failed attempt bought no silence: the next call is a fresh ask,
    // which this time the user can decline instead of repeating.
    wire = [];
    dropNext = false;
    const retry = requireModels(["background-removal"]);
    await waitForDialog();
    cancelModels();
    await expect(retry).rejects.toBeInstanceOf(ModelDownloadDeclinedError);
    expect(wire, "a declined retry fetches nothing").toEqual([]);
  });

  it("answers two tools with one dialog, widened to their union", async () => {
    const first = requireModels(["upscale-thick-x2"]);
    await waitForDialog();
    const second = requireModels(["face-detection"]);

    await waitForState(
      () => hasCapability("upscale-thick-x2") && hasCapability("face-detection"),
    );
    const snapshot = getGateSnapshot();
    expect(snapshot.request?.capabilities.map((c) => c.id).sort()).toEqual([
      "face-detection",
      "mediapipe-runtime",
      "upscale-thick-x2",
    ]);
    expect(snapshot.request?.totalBytes).toBe(
      totalOf(["upscale-thick-x2"]) + totalOf(["face-detection"]),
    );

    approveModels();
    await Promise.all([first, second]);
    // Both tools are released when the union lands; the ready frame closes after.
    await waitForClosed();
    expect(getGateSnapshot().request).toBeNull();
  });

  it("cancels the wide dialog for both callers at once", async () => {
    const first = requireModels(["ocr-eng"]);
    await waitForDialog();
    const second = requireModels(["ocr-ind"]);
    await waitForState(
      () => hasCapability("ocr-eng") && hasCapability("ocr-ind"),
    );

    cancelModels();
    await expect(first).rejects.toBeInstanceOf(ModelDownloadDeclinedError);
    await expect(second).rejects.toBeInstanceOf(ModelDownloadDeclinedError);
    expect(wire, "neither OCR byte was fetched").toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// QL-2: the interceptor enforces it for paths nobody primed
// ---------------------------------------------------------------------------

describe("the patched fetch", () => {
  it("leaves anything that is not a model byte alone", async () => {
    await globalThis.fetch("/api/whatever");
    await globalThis.fetch("https://example.com/models/not-ours.wasm");
    expect(wire).toHaveLength(2);
    expect(getGateSnapshot().request).toBeNull();
  });

  it("serves a vaulted model without asking and without a request", async () => {
    const file = fileFor("upscale-slim-x2", "ESRGAN Slim 2x weights");
    await storeModel(file.url, new Response("cached", { status: 200 }));

    const response = await globalThis.fetch(file.url);
    expect(await response.text()).toBe("cached");
    expect(wire, "a cache hit is not a download").toEqual([]);
    expect(getGateSnapshot().request).toBeNull();
  });

  it("raises the same dialog for a model URL no call site primed", async () => {
    const modelJson = fileFor("upscale-medium-x2", "ESRGAN Medium 2x weights");
    const shard = disclosureFiles(["upscale-medium-x2"]).find((file) =>
      file.url.endsWith("group1-shard1of1.bin"),
    );
    expect(shard, "the shard is disclosed before model.json lands").toBeDefined();

    const pending = globalThis.fetch(modelJson.url);
    await waitForDialog();
    expect(getGateSnapshot().request?.capabilities.map((c) => c.id)).toEqual([
      "upscale-medium-x2",
    ]);

    cancelModels();
    await expect(pending).rejects.toBeInstanceOf(ModelDownloadDeclinedError);
    expect(wire, "refused, so never fetched").toEqual([]);
  });

  it("passes a Range request through — the vault cannot answer a partial read", async () => {
    const file = fileFor("upscale-thick-x4", "ESRGAN Thick 4x weights");
    await globalThis.fetch(file.url, { headers: { Range: "bytes=0-1023" } });
    expect(wire).toEqual([file.url]);
    expect(getGateSnapshot().request).toBeNull();
  });

  it("passes a non-GET through and stores only what a GET earned", async () => {
    const file = fileFor("upscale-thick-x4", "ESRGAN Thick 4x weights");
    await globalThis.fetch(file.url, { method: "POST", body: "x" });
    expect(wire).toEqual([file.url]);
    expect(await matchModel(file.url), "a POST is not a model download").toBeNull();
  });

  it("does not store a failed response", async () => {
    const modelJson = fileFor("upscale-slim-x4", "ESRGAN Slim 4x weights");
    failNext = true;
    const pending = globalThis.fetch(modelJson.url);
    await waitForDialog();
    approveModels();

    // The interceptor's own consent path fails in the preload, before the byte it
    // was asked for is ever fetched — so nothing lands in the vault either way.
    await expect(pending).rejects.toThrow(/Could not download .* \(HTTP 503\)/);
    expect(await matchModel(modelJson.url)).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// QL-2: the dialog is an external store, so its contract is pinned here
// ---------------------------------------------------------------------------

describe("the gate as an external store", () => {
  it("notifies on open and close, and hands out a stable snapshot", async () => {
    const opened = getGateSnapshot();
    expect(getGateSnapshot(), "two reads without a change are one value").toBe(opened);

    let events = 0;
    const stop = subscribeGate(() => {
      events += 1;
    });

    const pending = requireModels(["upscale-thick-x4"]);
    await waitForDialog();
    expect(events, "the open fired").toBeGreaterThan(0);
    expect(getGateSnapshot()).not.toBe(opened);

    cancelModels();
    await expect(pending).rejects.toBeInstanceOf(ModelDownloadDeclinedError);
    const closed = events;
    stop();

    const before = getGateSnapshot();
    cancelModels();
    expect(getGateSnapshot(), "a closed gate has nothing to report").toBe(before);
    expect(events, "an unsubscribed listener goes quiet").toBe(closed);
  });
});

// ---------------------------------------------------------------------------
// QL-3: the vault reports what it holds, and Cancel does not poison a cache
// ---------------------------------------------------------------------------

describe("the vault ledger", () => {
  it("lists a stored file with the URL the page asked for", async () => {
    const file = fileFor("background-removal", "DeepLab v3 weights");
    await storeModel(file.url, new Response("deeplab", { status: 200 }));

    const listed = await listVaultEntries();
    const entry = listed.find((item) => item.url === absolute(file.url));
    expect(entry, `${file.url} is listed`).toBeDefined();
    expect(entry, `${file.url} is listed`).toBeDefined();
    expect(entry?.bytes, "no localStorage here, so the size column is unknown — presence is not")
      .toBeNull();
    expect(await matchModel(file.url)).not.toBeNull();
  });

  it("refuses to store a non-ok response", async () => {
    const before = vault.size;
    const stored = await storeModel(
      fileFor("face-detection", "BlazeFace short-range weights").url,
      new Response("gone", { status: 404 }),
    );
    expect(stored).toBe(false);
    expect(vault.size).toBe(before);
  });
});

describe("evictRejectedLoad", () => {
  it("drops a rejected load so the next attempt can ask again", async () => {
    const cache = new Map<string, Promise<string>>();
    const failed = Promise.reject(new ModelDownloadDeclinedError(["face-detection"]));
    cache.set("runtime", evictRejectedLoad(cache, "runtime", failed));

    await expect(failed).rejects.toBeInstanceOf(ModelDownloadDeclinedError);
    await Promise.resolve();
    expect(cache.has("runtime"), "Cancel is not a session-long answer").toBe(false);
  });

  it("leaves a cache entry it is not the promise of", async () => {
    const cache = new Map<string, Promise<string>>();
    const first = Promise.reject(new Error("stale"));
    const second = Promise.resolve("winner");
    cache.set("runtime", second);

    evictRejectedLoad(cache, "runtime", first);
    await first.catch(() => {});
    await Promise.resolve();
    expect(cache.get("runtime")).toBe(second);
  });
});

// ---------------------------------------------------------------------------
// Q5-3: the legible `ready` beat between "stored" and "gone"
// ---------------------------------------------------------------------------

describe("the ready frame", () => {
  it("passes through a stored state before the dialog closes on its own", async () => {
    // A download served from the browser's own cache can land in milliseconds.
    // The dogfooding read of that was "Download → the modal vanished → the tool
    // works", with no beat that says the bytes are on the device. The gate must
    // therefore show a `ready` frame, not jump straight from `downloading` to gone.
    const pending = requireModels(["upscale-thick-x4"]);
    await waitForDialog();
    approveModels();

    await waitForState(() => getGateSnapshot().phase === "ready");
    const ready = getGateSnapshot();
    expect(ready.request, "the dialog is still open through the ready beat").not.toBeNull();
    expect(ready.currentLabel, "no file is mid-download once it is ready").toBeNull();

    // The tool is released the moment the bytes land: the ready frame is a
    // cosmetic confirmation the user reads, not a lock the tool waits behind.
    await pending;
    // The confirmation then closes on its own, a beat after the tool moved on.
    await waitForClosed();
    expect(getGateSnapshot().request, "the ready beat closes by itself").toBeNull();
  });

  it("is not a second chance to decline — a stored download stands", async () => {
    // The finding's honesty rule runs both ways: if the bytes are on the device,
    // pressing Cancel / X / Escape on the confirmation must not make the calling
    // tool believe they are absent. `ready` is a fact, not an opt-out.
    const pending = requireModels(["upscale-medium-x2"]);
    await waitForDialog();
    approveModels();
    await waitForState(() => getGateSnapshot().phase === "ready");

    cancelModels();
    expect(getGateSnapshot().phase, "Cancel is inert during the ready beat").toBe("ready");
    await expect(pending).resolves.toBeUndefined();
  });
});
