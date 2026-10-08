/**
 * unit-layer — no browser, no network: `globalThis.caches` is stubbed and
 * `globalThis.fetch` is a tripwire. The `/storage-model` surface itself is
 * driven against the built app in `tests/tools/storage-model.spec.ts`.
 *
 * QL-4 (DEC-Q4-2): `/storage-model` answers "which model, how big, is it here,
 * take it away" from two sources that disagree by nature — the manifest measures
 * bytes that *may* be fetched, the vault reports bytes that *are* on the device.
 * The report module is what folds them, so this guard checks the fold and the
 * table it reads from:
 *
 * 1. `CAPABILITY_TOOLS` is the page's "which tool asked for this" column. It is
 *    hand-written, so it is checked against three things that are not: the
 *    manifest's own id list, the route registry, and the `requireModels(` call
 *    sites in `src/features/` — the last one is the shape a rename breaks.
 * 2. The four states must be derived from the files CimaGen can actually see.
 *    A `remote` file (the MediaPipe loader's `<script src>`, everything
 *    tesseract pulls inside its worker) is not evidence of absence, so it can
 *    never make a row "not downloaded" and can never be deleted here.
 * 3. Building the report must not touch the network. That is DEC-Q4-1 applied to
 *    a page the owner asked for: a storage report that downloads the thing it is
 *    reporting on would be the exact bug this phase exists to prevent.
 */

import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

import { appRoutes, nonCatalogueRoutes } from "../../src/app/routes.js";
import { tools } from "../../src/content/tools.js";
import {
  CAPABILITY_TOOLS,
  MODEL_CAPABILITIES,
  capabilityForUrl,
  disclosureFiles,
  expandFiles,
  getModelCapabilityIds,
} from "../../src/shared/model/modelAssets.js";
import { absoluteModelUrl, missingModelFiles } from "../../src/shared/model/modelGate.js";
import {
  buildModelInventory,
  capabilityStateText,
  CAPABILITY_STATE_TEXT,
  type CapabilityReport,
  type ModelInventory,
} from "../../src/shared/model/modelInventory.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const FEATURES = join(ROOT, "src", "features");

const read = (rel: string): string => readFileSync(join(ROOT, rel), "utf8");

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...sourceFiles(full));
    else if (/\.(ts|tsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}

// ---------------------------------------------------------------------------
// The vault stub
// ---------------------------------------------------------------------------

/** url -> bytes, the only two fields `listVaultEntries` reads. */
const vaultEntries = new Map<string, number>();

const fakeCache = {
  async keys(): Promise<{ url: string; headers: { get(name: string): string | null } }[]> {
    return [...vaultEntries].map(([url, bytes]) => ({
      url,
      headers: { get: (name: string) => (name.toLowerCase() === "content-length" ? String(bytes) : null) },
    }));
  },
  // `missingModelFiles` (the gate's own answer to "what would this fetch")
  // probes with `Cache.match`, so the stub has to answer it too — otherwise the
  // agreement arm below compares the report against an empty list.
  async match(input: string): Promise<Response | null> {
    return vaultEntries.has(absoluteModelUrl(String(input)))
      ? ({} as Response)
      : null;
  },
};

let fetchCalls: string[] = [];

beforeAll(() => {
  (globalThis as { caches?: unknown }).caches = {
    open: async () => fakeCache,
  } as unknown as CacheStorage;
  const original = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    fetchCalls.push(String(input));
    return original(input);
  }) as typeof fetch;
});

afterAll(() => {
  delete (globalThis as { caches?: unknown }).caches;
});

afterEach(() => {
  vaultEntries.clear();
  fetchCalls = [];
});

const report = (inventory: ModelInventory, id: string): CapabilityReport => {
  const found = inventory.capabilities.find((capability) => capability.id === id);
  if (!found) throw new Error(`${id} is not in the report`);
  return found;
};

/** The vault key the manifest's own normalisation gives a file. */
const vaultKey = (capabilityId: string, label: string): string => {
  const file = expandFiles(
    MODEL_CAPABILITIES[capabilityId]!.files.filter((entry) => !entry.fallback),
  ).find((entry) => entry.label === label);
  if (!file) throw new Error(`no ${capabilityId} file labelled ${label}`);
  return absoluteModelUrl(file.url);
};

// ---------------------------------------------------------------------------

describe("CAPABILITY_TOOLS (the page's tool column)", () => {
  it("names every capability the manifest declares, and no capability it does not have", () => {
    expect(Object.keys(CAPABILITY_TOOLS).sort()).toEqual(
      getModelCapabilityIds().sort(),
    );
  });

  it("names at least one tool per capability — an orphan row has no way in", () => {
    for (const [id, routes] of Object.entries(CAPABILITY_TOOLS)) {
      expect(routes.length, `${id} lists no tool`).toBeGreaterThan(0);
      for (const route of routes) {
        expect(appRoutes.some((r) => r.path === route), `${route} is a route`).toBe(
          true,
        );
        expect(nonCatalogueRoutes, `${route} is a surface, not a tool`).not.toContain(
          route,
        );
        expect(tools.some((tool) => tool.href === route), `${route} is a card`).toBe(
          true,
        );
      }
    }
  });

  it("lists exactly the tools whose own source asks for a model", () => {
    // The table is hand-written; the call sites are not. A tool that stopped
    // gating (or started) must move here, or the page names a tool that never
    // consents to a download.
    const callers = readdirSync(FEATURES, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => ({
        route: `/${entry.name}`,
        asks: sourceFiles(join(FEATURES, entry.name)).some((file) =>
          readFileSync(file, "utf8").includes("requireModels("),
        ),
      }))
      .filter((entry) => entry.asks)
      .map((entry) => entry.route)
      .sort();

    const listed = [...new Set(Object.values(CAPABILITY_TOOLS).flat())].sort();
    expect(listed, "tools the page names vs tools that call the gate").toEqual(callers);
  });

  it("agrees with face-blur's loader about which capability that loader asks for", () => {
    // The one pairing the table cannot derive for itself: the call site passes
    // `capabilityForUrl(<path literal>)`, so re-read the literal and resolve it
    // through the shipped function rather than trusting the prose.
    const loader = read("src/features/face-blur/lib/modelLoader.ts");
    const literal = loader.match(
      /const FACE_MODEL_ASSET_PATH = "([^"]+)"/,
    )?.[1];
    expect(literal, "the face model path literal is still a literal").toBeTruthy();
    const id = capabilityForUrl(literal!);
    expect(CAPABILITY_TOOLS[id], `${id} belongs to face-blur`).toContain("/face-blur");
  });

  it("splits a shared runtime across every tool that needs it", () => {
    // `mediapipe-runtime` is required by both MediaPipe tools; a table that
    // listed one would make the page blame the wrong tool for 11 MB.
    const requiredBy = getModelCapabilityIds().filter((id) =>
      (MODEL_CAPABILITIES[id]!.requires || []).includes("mediapipe-runtime"),
    );
    expect([...CAPABILITY_TOOLS["mediapipe-runtime"]!].sort()).toEqual(
      requiredBy.map((id) => CAPABILITY_TOOLS[id]![0]).sort(),
    );
  });
});

describe("buildModelInventory (manifest x vault)", () => {
  it("reports the whole manifest, once per capability", async () => {
    const inventory = await buildModelInventory();
    expect(inventory.vaultSupported).toBe(true);
    expect(inventory.capabilities.map((c) => c.id).sort()).toEqual(
      getModelCapabilityIds().sort(),
    );
  });

  it("calls the network nothing", async () => {
    await buildModelInventory();
    expect(fetchCalls, "a request made while reporting storage").toEqual([]);
  });

  it("keeps a fallback variant out of the measure", async () => {
    // The SIMD/nosimd pairs are one device-visible file each; counting both
    // would quote a size no visitor ever pays.
    const runtime = report(await buildModelInventory(), "mediapipe-runtime");
    expect(runtime.files.some((file) => /no-SIMD/.test(file.label))).toBe(false);
    expect(runtime.ownBytes).toBe(
      expandFiles(
        MODEL_CAPABILITIES["mediapipe-runtime"]!.files.filter((f) => !f.fallback),
      ).reduce((sum, file) => sum + file.bytes, 0),
    );
  });

  it("says not-downloaded only about bytes it can see missing", async () => {
    const empty = await buildModelInventory();
    expect(empty.storedBytes).toBe(0);
    expect(empty.orphans).toEqual([]);

    const face = report(empty, "face-detection");
    expect(face.state).toBe("not-stored");
    expect(face.storedBytes).toBe(0);
    expect(face.missingBytes).toBe(face.ownBytes);
    expect(face.files[0]!.presence).toBe("not-stored");

    // A weight the app cannot check is neither stored nor missing: no Download,
    // no Remove, and the row says it cannot tell.
    const ocr = report(empty, "ocr-eng");
    expect(ocr.state).toBe("unseeable");
    expect(ocr.missingBytes).toBeNull();
    expect(ocr.storedBytes).toBe(0);
    expect(ocr.files.every((file) => file.presence === "unseeable")).toBe(true);
  });

  it("reads a partly-filled device as partial, with the gap as the download", async () => {
    const shard = vaultKey("upscale-slim-x2", "group1-shard1of1.bin");
    vaultEntries.set(shard, 888_300);

    const slim = report(await buildModelInventory(), "upscale-slim-x2");
    expect(slim.state).toBe("partial");
    expect(slim.storedBytes).toBe(888_300);
    expect(slim.missingBytes).toBe(slim.ownBytes - 888_300);
    expect(slim.files.map((file) => file.presence)).toEqual(["not-stored", "stored"]);
  });

  it("reads a fully-held capability as stored, and offers no download", async () => {
    for (const file of expandFiles(
      MODEL_CAPABILITIES["upscale-slim-x2"]!.files.filter((f) => !f.fallback),
    )) {
      vaultEntries.set(absoluteModelUrl(file.url), file.bytes);
    }
    const slim = report(await buildModelInventory(), "upscale-slim-x2");
    expect(slim.state).toBe("stored");
    expect(slim.missingBytes).toBeNull();
    expect(slim.storedBytes).toBe(slim.ownBytes);
  });

  it("qualifies the stored wording when a file is outside CimaGen's reach", async () => {
    // The honest corner: the MediaPipe WASM loader arrives through a
    // `<script src>`, so a row whose every *checkable* file is present must not
    // claim the device holds the whole capability.
    for (const file of expandFiles(
      MODEL_CAPABILITIES["mediapipe-runtime"]!.files.filter(
        (f) => !f.fallback && f.storage === "vault",
      ),
    )) {
      vaultEntries.set(absoluteModelUrl(file.url), file.bytes);
    }
    const runtime = report(await buildModelInventory(), "mediapipe-runtime");
    expect(runtime.state).toBe("stored");
    expect(capabilityStateText(runtime)).not.toBe(
      CAPABILITY_STATE_TEXT.stored,
    );
    expect(capabilityStateText(runtime)).toMatch(/can see/);
  });

  it("names a vault entry the manifest no longer measures", async () => {
    // The state QL-6 left behind on real devices: a deleted model variant's
    // bytes stay in the vault until the user clears them. Hiding that would make
    // "how much is this using" false.
    const orphan = absoluteModelUrl("models/mediapipe/wasm/deleted_variant.wasm");
    vaultEntries.set(orphan, 11_510_771);

    const inventory = await buildModelInventory();
    expect(inventory.orphans.map((entry) => entry.url)).toEqual([orphan]);
    expect(inventory.orphans[0]!.bytes).toBe(11_510_771);
    // Two claims, and they are not the same claim:
    // - the bytes are on the device, so the headline total has to carry them
    //   (the summary used to report 0 B one screen above a section listing
    //   11.5 MB of the same vault, which made the page's own number false);
    // - they belong to no capability, so they cannot inflate a row's
    //   `storedBytes` or offer a download nobody asked for.
    expect(inventory.orphanBytes).toBe(11_510_771);
    expect(inventory.storedBytes).toBe(11_510_771);
    expect(
      inventory.capabilities.some((capability) =>
        capability.files.some((file) => file.url === orphan),
      ),
    ).toBe(false);
    expect(
      inventory.capabilities.every((capability) => capability.storedBytes === 0),
    ).toBe(true);
  });

  it("counts an orphan whose size it cannot read as a file, not as bytes", async () => {
    // `listVaultEntries` falls back to the ledger, and a vault written by an
    // older build has no ledger row. `null` bytes must not become `NaN` in the
    // total and then silently poison every number on the page.
    vaultEntries.set(absoluteModelUrl("models/legacy/no-ledger.wasm"), 0);
    const inventory = await buildModelInventory();
    expect(Number.isFinite(inventory.storedBytes)).toBe(true);
    expect(inventory.storedBytes).toBe(0);
    expect(inventory.orphans).toHaveLength(1);
  });

  it("adds the orphan share to the device total, not to the measured total", async () => {
    // `measuredBytes` is what this build could ever ask for. An orphan is by
    // definition outside that, so the two numbers are allowed to disagree — the
    // page says so in words rather than rounding one into the other.
    const face = vaultKey("face-detection", "BlazeFace short-range weights");
    vaultEntries.set(face, 229_746);
    vaultEntries.set(absoluteModelUrl("models/legacy/old.wasm"), 5_000);

    const inventory = await buildModelInventory();
    expect(inventory.storedBytes).toBe(229_746 + 5_000);
    expect(report(inventory, "face-detection").storedBytes).toBe(229_746);
    expect(inventory.measuredBytes).toBeGreaterThan(229_746 + 5_000);
  });

  it("sorts orphans by size, because the reason to delete one is its weight", async () => {
    vaultEntries.set(absoluteModelUrl("models/a/old.wasm"), 1_000);
    vaultEntries.set(absoluteModelUrl("models/b/old.wasm"), 9_000);
    const inventory = await buildModelInventory();
    expect(inventory.orphans.map((entry) => entry.bytes)).toEqual([9_000, 1_000]);
  });

  it("holds the wording to one owner", () => {
    expect(Object.keys(CAPABILITY_STATE_TEXT).sort()).toEqual([
      "not-stored",
      "partial",
      "stored",
      "unseeable",
    ]);
    for (const [state, text] of Object.entries(CAPABILITY_STATE_TEXT)) {
      expect(text, state).toMatch(/\S/);
    }
  });

  it("reports no vault rather than an empty one when Cache Storage is absent", async () => {
    const caches = (globalThis as { caches?: unknown }).caches;
    delete (globalThis as { caches?: unknown }).caches;
    try {
      const inventory = await buildModelInventory();
      expect(inventory.vaultSupported).toBe(false);
      expect(inventory.capabilities).toEqual([]);
      expect(inventory.storedBytes).toBe(0);
    } finally {
      (globalThis as { caches?: unknown }).caches = caches;
    }
  });

  it("sums what the device holds across every capability", async () => {
    vaultEntries.set(vaultKey("face-detection", "BlazeFace short-range weights"), 229_746);
    vaultEntries.set(vaultKey("background-removal", "DeepLab v3 weights"), 2_780_176);
    const inventory = await buildModelInventory();
    expect(inventory.storedBytes).toBe(229_746 + 2_780_176);
    expect(inventory.measuredBytes).toBe(
      inventory.capabilities.reduce((sum, capability) => sum + capability.ownBytes, 0),
    );
  });
});

/**
 * DEC-Q4-1 at the button. The row's own byte count answers "how big is this
 * model"; the Download control answers "what leaves the wire if I press it", and
 * for a capability that `requires` a runtime those are not the same number.
 * face-blur is the case in point: 229,746 B of weights sitting on top of an
 * 11,510,753 B MediaPipe WASM runtime. A button quoting the first while the
 * click moves the second is the exact defect this phase was opened for, so the
 * label has to be the second number and something on the row has to explain the
 * label has to be the second number and something on the row has to explain the
 * gap.
 */
describe("downloadBytes (what the Download button promises)", () => {
  /** The gate's own answer for one capability, counted the way `prewarm` spends it. */
  const gateDownload = async (id: string): Promise<number> => {
    const files = await missingModelFiles([id]);
    return files
      .filter((file) => file.storage === "vault")
      .reduce((sum, file) => sum + file.bytes, 0);
  };

  it("agrees with the gate for every capability on an empty device", async () => {
    // The two owners of this number are the report (which renders the label) and
    // `missingModelFiles` (which the click actually runs). They compute it from
    // the same `disclosureFiles` set, so they must land on the same bytes —
    // otherwise the page quotes a size the download does not honour.
    const inventory = await buildModelInventory();
    for (const capability of inventory.capabilities) {
      expect(
        capability.downloadBytes,
        `${capability.id}: button label vs what the click fetches`,
      ).toBe(await gateDownload(capability.id));
    }
  });

  it("agrees with the gate once part of the device is filled", async () => {
    const shard = vaultKey("upscale-slim-x2", "group1-shard1of1.bin");
    vaultEntries.set(shard, 888_300);
    const inventory = await buildModelInventory();
    for (const capability of inventory.capabilities) {
      expect(
        capability.downloadBytes,
        `${capability.id} with a partly-filled vault`,
      ).toBe(await gateDownload(capability.id));
    }
    expect(report(inventory, "upscale-slim-x2").downloadBytes).toBe(12_336);
  });

  it("carries the required runtime into the button, not just the row", async () => {
    const face = report(await buildModelInventory(), "face-detection");
    const runtime = report(await buildModelInventory(), "mediapipe-runtime");

    // The row still reports the model on its own terms — 229,746 B of weights —
    // because that is what "X of Y here" is measuring.
    expect(face.ownBytes).toBe(229_746);
    expect(face.missingBytes).toBe(229_746);

    // The button carries the union, and the difference is exactly the runtime
    // row's own fetchable bytes.
    expect(face.downloadBytes).toBe(229_746 + runtime.downloadBytes);
    expect(face.downloadBytes).toBeGreaterThan(face.ownBytes);
  });

  it("does not count a file it cannot fetch itself", async () => {
    // The MediaPipe WASM loader arrives by `<script src>` and every tesseract
    // file lands in the worker's own scope: `prewarm` skips them, so a button
    // that quoted them would promise bytes this page never moves.
    const loader = disclosureFiles(["mediapipe-runtime"]).find(
      (file) => file.storage === "remote",
    );
    expect(loader, "the manifest still has a remote mediapipe file").toBeTruthy();

    const runtime = report(await buildModelInventory(), "mediapipe-runtime");
    expect(runtime.downloadBytes).toBe(
      disclosureFiles(["mediapipe-runtime"])
        .filter((file) => file.storage === "vault")
        .reduce((sum, file) => sum + file.bytes, 0),
    );

    for (const id of ["ocr-eng", "ocr-ind", "ocr-runtime"]) {
      expect(report(await buildModelInventory(), id).downloadBytes).toBe(0);
    }
  });

  it("falls to zero once the row and its runtime are both on the device", async () => {
    for (const file of disclosureFiles(["face-detection"])) {
      if (file.storage === "vault") {
        vaultEntries.set(absoluteModelUrl(file.url), file.bytes);
      }
    }
    const inventory = await buildModelInventory();
    expect(report(inventory, "face-detection").downloadBytes).toBe(0);
    expect(report(inventory, "mediapipe-runtime").downloadBytes).toBe(0);
  });

  it("still offers a download when the model is here but its runtime was removed", async () => {
    // The state a `Remove` on the runtime row creates: face-detection reads as
    // fully present, yet pressing its row is the only way to put the runtime
    // back. Gating the button on the row's own `missingBytes` would leave that
    // device state with no way out on the page that reports it.
    for (const file of disclosureFiles(["face-detection"])) {
      if (file.kind === "weights" && file.storage === "vault") {
        vaultEntries.set(absoluteModelUrl(file.url), file.bytes);
      }
    }
    const face = report(await buildModelInventory(), "face-detection");
    expect(face.state).toBe("stored");
    expect(face.missingBytes).toBeNull();
    expect(face.downloadBytes).toBeGreaterThan(0);
  });
});
