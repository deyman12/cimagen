/**
 * The model-byte manifest (QL-1/QL-2/QL-3).
 *
 * Every byte this app can pull for a model or its runtime is named here with a
 * measured size, so the consent dialog can state an identity and an approximate
 * size before any request goes out (DEC-Q4-1) and `/storage-model` can report
 * per-model bytes (DEC-Q4-2).
 *
 * The sizes are measurements, not estimates: each remote file was fetched and
 * its `Content-Length`/body read (`reports/128`), each bundled asset was stat'd
 * from `public/models`. A `shards` list is the `weightsManifest[].paths` of the
 * matching `model.json`, resolved against its directory — enumerated up front so
 * the heaviest tier discloses its full 27.88 MB before the first request rather
 * than asking a second time after `model.json` lands.
 *
 * Two kinds:
 * - `weights`  the model itself. A capability is silent (no dialog) only when
 *              every one of its weights is already in the vault.
 * - `runtime`  the code that runs a model (MediaPipe WASM, tesseract core).
 *              Always disclosed when a dialog is open, never the reason one opens.
 *
 * Two storages:
 * - `vault`    the app can serve and store it itself (Cache Storage), so its
 *              presence is checkable and a downloaded capability stops asking.
 * - `remote`   fetched by code the app does not own (a `<script src>` in the
 *              MediaPipe fileset loader, or the tesseract worker's own scope),
 *              so presence is not checkable and consent is per session.
 */

const BASE_URL = import.meta.env.BASE_URL || "/";

/** Same as `getMediaPipeModelPath`, without importing the tasks-vision chunk. */
function appAsset(path: string): string {
  return `${BASE_URL}${path.replace(/^\//, "")}`.replace(/([^:]\/)\/+/, "$1");
}

const CDN = "https://cdn.jsdelivr.net/npm/";

/**
 * Which WASM SIMD fileset this device can run (QL-2).
 *
 * Both model runtimes name one of their own variants at runtime instead of
 * asking the app, so the manifest has to answer the same question they do —
 * otherwise the consent dialog quotes bytes this device will never fetch.
 *
 * MediaPipe: `FilesetResolver.forVisionTasks(root)` builds
 * `` `${root}/vision_wasm${"_module"}${simd ? "" : "_nosimd"}_internal` `` in
 * `vision_bundle.mjs` and decides `simd` by instantiating the 30-byte module
 * below, whose one function returns a `simd128` value. Called with one argument
 * (as `loadVisionTasks` does) the `_module` branch is unreachable, so exactly
 * two names are ever requested: `vision_wasm_internal.{js,wasm}` and
 * `vision_wasm_nosimd_internal.{js,wasm}`.
 *
 * Declaring only the SIMD pair would make a no-SIMD device consent to 11.51 MB
 * it can never load while its loader quietly script-fetched the 323 KB file it
 * does load — and a consent dialog for bytes that are not the bytes being
 * fetched is worse than no dialog (DEC-Q4-1). So the primary variant here is
 * whichever one this device can run, and the other is a `fallback`.
 *
 * `WebAssembly.validate` is the synchronous form of that `instantiate` of the
 * same bytes: both answer "does this engine accept SIMD instructions", and
 * neither runs the module. tesseract reaches the same answer through
 * `wasm-feature-detect`, and we pin the file from it (`ocrCoreUrl`).
 */
const WASM_SIMD_PROBE = new Uint8Array([
  0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8,
  0, 65, 0, 253, 15, 253, 98, 11,
]);

export function wasmSimdSupported(): boolean {
  try {
    return WebAssembly.validate(WASM_SIMD_PROBE);
  } catch {
    // An engine without `WebAssembly` cannot run either runtime at all, which is
    // the no-SIMD branch's problem to report, not a reason to name the pair it
    // would also fail to load.
    return false;
  }
}

export interface ModelShard {
  /** Relative to the directory of the `model.json` that lists it. */
  path: string;
  bytes: number;
}

export interface ModelFileAsset {
  /** Absolute URL — also the vault key. */
  url: string;
  bytes: number;
  label: string;
  kind: "weights" | "runtime";
  storage: "vault" | "remote";
  /** Present only for TensorFlow.js `layers-model` files (`url` is its `model.json`). */
  shards?: ModelShard[];
  /** Only fetched when the primary variant cannot run here; excluded from the default disclosure. */
  fallback?: boolean;
}

export interface ModelCapability {
  id: string;
  /** What the dialog names as the thing being downloaded. */
  label: string;
  files: ModelFileAsset[];
  /** Capabilities whose files this one also needs (MediaPipe WASM set). */
  requires?: string[];
}

/** Measured with `stat` against `public/models/mediapipe/wasm`. */
const MEDIAPIPE_WASM_VARIANTS = {
  simd: {
    name: "vision_wasm_internal",
    word: "SIMD",
    js: 323_581,
    wasm: 11_510_753,
  },
  nosimd: {
    name: "vision_wasm_nosimd_internal",
    word: "no-SIMD",
    js: 323_384,
    wasm: 10_706_889,
  },
} as const;

function mediapipeRuntime(): ModelFileAsset[] {
  const primary = wasmSimdSupported()
    ? MEDIAPIPE_WASM_VARIANTS.simd
    : MEDIAPIPE_WASM_VARIANTS.nosimd;
  const other =
    primary === MEDIAPIPE_WASM_VARIANTS.simd
      ? MEDIAPIPE_WASM_VARIANTS.nosimd
      : MEDIAPIPE_WASM_VARIANTS.simd;

  return [
    {
      // Loaded by the fileset resolver through `<script src>`, not fetch: stored
      // here for disclosure only, the vault can never serve it.
      url: appAsset(`models/mediapipe/wasm/${primary.name}.js`),
      bytes: primary.js,
      label: "MediaPipe WASM loader",
      kind: "runtime",
      storage: "remote",
    },
    {
      url: appAsset(`models/mediapipe/wasm/${primary.name}.wasm`),
      bytes: primary.wasm,
      label: "MediaPipe WASM runtime",
      kind: "runtime",
      storage: "vault",
    },
    {
      url: appAsset(`models/mediapipe/wasm/${other.name}.js`),
      bytes: other.js,
      label: `MediaPipe WASM loader (${other.word})`,
      kind: "runtime",
      storage: "remote",
      fallback: true,
    },
    {
      url: appAsset(`models/mediapipe/wasm/${other.name}.wasm`),
      bytes: other.wasm,
      label: `MediaPipe WASM runtime (${other.word})`,
      kind: "runtime",
      storage: "vault",
      fallback: true,
    },
  ];
}

const MEDIAPIPE_RUNTIME: ModelFileAsset[] = mediapipeRuntime();

function esrgan(
  packagePath: string,
  modelJsonBytes: number,
  shards: ModelShard[],
  label: string,
): ModelFileAsset {
  return {
    url: `${CDN}${packagePath}/model.json`,
    bytes: modelJsonBytes,
    label,
    kind: "weights",
    storage: "vault",
    shards: [{ path: "model.json", bytes: modelJsonBytes }, ...shards],
  };
}

const SLIM_X2_SHARDS: ModelShard[] = [
  { path: "group1-shard1of1.bin", bytes: 888_300 },
];
const SLIM_X4_SHARDS: ModelShard[] = [
  { path: "group1-shard1of1.bin", bytes: 933_804 },
];
const MEDIUM_X2_SHARDS: ModelShard[] = [
  { path: "group1-shard1of1.bin", bytes: 2_772_940 },
];
const MEDIUM_X4_SHARDS: ModelShard[] = [
  { path: "group1-shard1of1.bin", bytes: 2_818_444 },
];
const LEGACY_X2_SHARDS: ModelShard[] = [
  { path: "group1-shard1of1.bin", bytes: 2_619_635 },
];
const LEGACY_X4_SHARDS: ModelShard[] = [
  { path: "group1-shard1of1.bin", bytes: 2_631_011 },
];

/** Six full 4 MiB shards plus the remainder — the shape of both thick weights. */
function thickShards(lastShardBytes: number): ModelShard[] {
  return [
    ...Array.from({ length: 6 }, (_unused, index) => ({
      path: `group1-shard${index + 1}of7.bin`,
      bytes: 4_194_304,
    })),
    { path: "group1-shard7of7.bin", bytes: lastShardBytes },
  ];
}

/**
 * The tesseract runtime — one set of bytes for every language, declared once and
 * `require`d by each, exactly like the MediaPipe WASM set. Naming it per language
 * would give one byte two owners and let a two-language run disclose it twice.
 *
 * The core file is *pinned* rather than chosen by the library. Left alone,
 * `worker-script/browser/getCore.js` probes relaxed-SIMD, then SIMD, then
 * neither, and hands back one of four file names — so a current Chromium would
 * fetch `tesseract-core-relaxedsimd-lstm.wasm.js`, a file this manifest does not
 * measure, on a path the page-side interceptor cannot see (it runs inside the
 * worker). `ocrCoreUrl()` is passed as `corePath`, which makes tesseract load
 * exactly the disclosed bytes on every device, and the two entries below are the
 * only names it can be given. Relaxed SIMD is a few percent of one tool's speed;
 * an undisclosable file is not something DEC-Q4-1 can tolerate.
 */
const OCR_CORE_VARIANTS = {
  simd: {
    name: "tesseract-core-simd-lstm.wasm.js",
    word: "SIMD",
    bytes: 3_899_472,
  },
  nosimd: {
    name: "tesseract-core-lstm.wasm.js",
    word: "no-SIMD",
    bytes: 3_896_484,
  },
} as const;

function ocrCorePair(): {
  primary: (typeof OCR_CORE_VARIANTS)[keyof typeof OCR_CORE_VARIANTS];
  other: (typeof OCR_CORE_VARIANTS)[keyof typeof OCR_CORE_VARIANTS];
} {
  const primary = wasmSimdSupported()
    ? OCR_CORE_VARIANTS.simd
    : OCR_CORE_VARIANTS.nosimd;
  return {
    primary,
    other:
      primary === OCR_CORE_VARIANTS.simd
        ? OCR_CORE_VARIANTS.nosimd
        : OCR_CORE_VARIANTS.simd,
  };
}

const { primary: OCR_CORE, other: OCR_CORE_FALLBACK } = ocrCorePair();

/**
 * The shipped core files, spelled in full: the build versions public assets
 * by rewriting literal path references, so a core URL composed from parts
 * would point at a file the artifact does not contain under that name.
 */
const OCR_CORE_URLS: Record<string, string> = {
  "tesseract-core-simd-lstm.wasm.js": appAsset(
    "models/tesseract/tesseract-core-simd-lstm.wasm.js",
  ),
  "tesseract-core-lstm.wasm.js": appAsset(
    "models/tesseract/tesseract-core-lstm.wasm.js",
  ),
};

function ocrCoreFileUrl(
  variant: (typeof OCR_CORE_VARIANTS)[keyof typeof OCR_CORE_VARIANTS],
): string {
  return OCR_CORE_URLS[variant.name]!;
}

/**
 * The one core file tesseract is allowed to load. Ends in `js`, which is how
 * `getCore.js` decides to use the path verbatim instead of naming a variant.
 * The file ships with the site under `public/models/tesseract/` — the same
 * measured bytes the manifest discloses, served same-origin instead of from
 * the tesseract.js CDN default.
 */
export function ocrCoreUrl(): string {
  return ocrCoreFileUrl(OCR_CORE);
}

/**
 * The worker script tesseract is allowed to boot. Left to its default,
 * tesseract.js loads `worker.min.js` from its own CDN; the shipped copy under
 * `public/models/tesseract/` is the measured file this manifest discloses.
 */
export function ocrWorkerUrl(): string {
  return appAsset("models/tesseract/worker.min.js");
}

const OCR_RUNTIME: ModelFileAsset[] = [
  {
    // tesseract.js fetches the worker script, the core and the traineddata
    // inside its own worker scope; a page-side interceptor cannot see those
    // requests, so the OCR call site is the gate for this channel.
    url: ocrWorkerUrl(),
    bytes: 111_307,
    label: "OCR worker",
    kind: "runtime",
    storage: "remote",
  },
  {
    url: ocrCoreUrl(),
    bytes: OCR_CORE.bytes,
    label: "OCR runtime",
    kind: "runtime",
    storage: "remote",
  },
  {
    url: ocrCoreFileUrl(OCR_CORE_FALLBACK),
    bytes: OCR_CORE_FALLBACK.bytes,
    label: `OCR runtime (${OCR_CORE_FALLBACK.word})`,
    kind: "runtime",
    storage: "remote",
    fallback: true,
  },
];

function ocrCapability(
  language: string,
  label: string,
  traineddataBytes: number,
): ModelCapability {
  return {
    id: `ocr-${language}`,
    label,
    files: [
      {
        url: appAsset(`models/tesseract/lang/${language}.traineddata.gz`),
        bytes: traineddataBytes,
        label: `${label} language data`,
        kind: "weights",
        storage: "remote",
      },
    ],
    requires: ["ocr-runtime"],
  };
}

export const MODEL_CAPABILITIES: Record<string, ModelCapability> = {
  "mediapipe-runtime": {
    id: "mediapipe-runtime",
    label: "MediaPipe vision runtime",
    files: MEDIAPIPE_RUNTIME,
  },
  "face-detection": {
    id: "face-detection",
    label: "Face detection model (MediaPipe BlazeFace)",
    files: [
      {
        url: appAsset("models/mediapipe/face/blaze_face_short_range.tflite"),
        bytes: 229_746,
        label: "BlazeFace short-range weights",
        kind: "weights",
        storage: "vault",
      },
    ],
    requires: ["mediapipe-runtime"],
  },
  "background-removal": {
    id: "background-removal",
    label: "Background removal model (MediaPipe DeepLab v3)",
    files: [
      {
        url: appAsset("models/mediapipe/segmenter/deeplab_v3.tflite"),
        bytes: 2_780_176,
        label: "DeepLab v3 weights",
        kind: "weights",
        storage: "vault",
      },
    ],
    requires: ["mediapipe-runtime"],
  },
  "upscale-slim-x2": {
    id: "upscale-slim-x2",
    label: "ESRGAN Slim 2x upscaler",
    files: [
      esrgan(
        "@upscalerjs/esrgan-slim@1.0.0-beta.12/models/x2",
        12_336,
        SLIM_X2_SHARDS,
        "ESRGAN Slim 2x weights",
      ),
    ],
  },
  "upscale-slim-x4": {
    id: "upscale-slim-x4",
    label: "ESRGAN Slim 4x upscaler",
    files: [
      esrgan(
        "@upscalerjs/esrgan-slim@1.0.0-beta.12/models/x4",
        12_336,
        SLIM_X4_SHARDS,
        "ESRGAN Slim 4x weights",
      ),
    ],
  },
  "upscale-medium-x2": {
    id: "upscale-medium-x2",
    label: "ESRGAN Medium 2x upscaler",
    files: [
      esrgan(
        "@upscalerjs/esrgan-medium@1.0.0-beta.13/models/x2",
        30_051,
        MEDIUM_X2_SHARDS,
        "ESRGAN Medium 2x weights",
      ),
    ],
  },
  "upscale-medium-x4": {
    id: "upscale-medium-x4",
    label: "ESRGAN Medium 4x upscaler",
    files: [
      esrgan(
        "@upscalerjs/esrgan-medium@1.0.0-beta.13/models/x4",
        30_051,
        MEDIUM_X4_SHARDS,
        "ESRGAN Medium 4x weights",
      ),
    ],
  },
  "upscale-legacy-x2": {
    id: "upscale-legacy-x2",
    label: "ESRGAN Legacy 2x upscaler",
    files: [
      esrgan(
        "@upscalerjs/esrgan-legacy@1.0.0-beta.14/models/div2k/x2",
        65_572,
        LEGACY_X2_SHARDS,
        "ESRGAN Legacy 2x weights",
      ),
    ],
  },
  "upscale-legacy-x4": {
    id: "upscale-legacy-x4",
    label: "ESRGAN Legacy 4x upscaler",
    files: [
      esrgan(
        "@upscalerjs/esrgan-legacy@1.0.0-beta.14/models/div2k/x4",
        65_534,
        LEGACY_X4_SHARDS,
        "ESRGAN Legacy 4x weights",
      ),
    ],
  },
  "upscale-thick-x2": {
    id: "upscale-thick-x2",
    label: "ESRGAN Thick 2x upscaler",
    files: [
      esrgan(
        "@upscalerjs/esrgan-thick@1.0.0-beta.16/models/x2",
        193_998,
        thickShards(3_794_048),
        "ESRGAN Thick 2x weights",
      ),
    ],
  },
  "upscale-thick-x4": {
    id: "upscale-thick-x4",
    label: "ESRGAN Thick 4x upscaler",
    files: [
      esrgan(
        "@upscalerjs/esrgan-thick@1.0.0-beta.16/models/x4",
        193_998,
        thickShards(3_877_136),
        "ESRGAN Thick 4x weights",
      ),
    ],
  },
  "ocr-runtime": {
    id: "ocr-runtime",
    label: "OCR runtime (tesseract)",
    files: OCR_RUNTIME,
  },
  "ocr-eng": ocrCapability("eng", "English", 2_952_873),
  "ocr-ind": ocrCapability("ind", "Indonesian", 1_194_182),
};

/**
 * The `model.json` a registry entry should load, read back out of this manifest.
 * Feature registries ask for it instead of spelling the URL themselves, so a
 * model byte has one identity, one size and one host in the whole app.
 */
export function upscalerModelJson(modelSlug: string, scale: number): string {
  const capability = MODEL_CAPABILITIES[`upscale-${modelSlug}-x${scale}`];
  const file = capability?.files[0];
  if (!file) {
    throw new Error(`ESRGAN ${modelSlug} ${scale}x is not in the download manifest.`);
  }
  return file.url;
}

/**
 * The directory tesseract should fetch `<language>.traineddata.gz` from, derived
 * from the measured URL so the pinned version cannot drift from the disclosed
 * one. `undefined` for a language the manifest does not measure, which is what
 * makes the library fall back to its own version-floating default.
 */
export function ocrLangPath(language: string): string | undefined {
  const weights = MODEL_CAPABILITIES[`ocr-${language}`]?.files.find(
    (file) => file.kind === "weights",
  );
  return weights ? weights.url.slice(0, weights.url.lastIndexOf("/")) : undefined;
}

/** Every capability id the manifest declares, for exhaustiveness checks. */
export function getModelCapabilityIds(): string[] {
  return Object.keys(MODEL_CAPABILITIES);
}

/** A capability plus everything it requires, in declaration order, de-duped. */
export function resolveCapabilities(ids: string[]): ModelCapability[] {
  const seen = new Set<string>();
  const resolved: ModelCapability[] = [];

  const visit = (id: string): void => {
    if (seen.has(id)) return;
    const capability = MODEL_CAPABILITIES[id];
    if (!capability) {
      throw new Error(`Unknown model capability "${id}".`);
    }
    seen.add(id);
    for (const required of capability.requires || []) {
      visit(required);
    }
    resolved.push(capability);
  };

  ids.forEach(visit);
  return resolved;
}

/** Flattened file list, with each `model.json` carrying its own shard entries. */
export function expandFiles(files: ModelFileAsset[]): ModelFileAsset[] {
  const expanded: ModelFileAsset[] = [];
  for (const file of files) {
    expanded.push(file);
    for (const shard of file.shards || []) {
      if (shard.path === "model.json") continue;
      expanded.push({
        url: `${file.url.slice(0, file.url.lastIndexOf("/") + 1)}${shard.path}`,
        bytes: shard.bytes,
        label: shard.path,
        kind: file.kind,
        storage: file.storage,
      });
    }
  }
  return expanded;
}

/** Files of a capability the user is being asked about: fallbacks are held back. */
export function disclosureFiles(capabilityIds: string[]): ModelFileAsset[] {
  return expandFiles(
    resolveCapabilities(capabilityIds).flatMap((capability) =>
      capability.files.filter((file) => !file.fallback),
    ),
  );
}

/**
 * The files that decide whether a capability can load silently. A `remote`
 * weight (tesseract's traineddata) is never checkable, so its capability asks
 * once per session; a `vault` weight asks only until it is on the device.
 */
export function weightsFiles(capabilityIds: string[]): ModelFileAsset[] {
  return expandFiles(
    resolveCapabilities(capabilityIds)
      .flatMap((capability) => capability.files)
      .filter((file) => file.kind === "weights" && !file.fallback),
  );
}

/** url -> file, for every manifest entry including fallbacks and shards. */
export function buildModelFileIndex(): Map<string, ModelFileAsset> {
  const index = new Map<string, ModelFileAsset>();
  for (const capability of Object.values(MODEL_CAPABILITIES)) {
    for (const file of expandFiles(capability.files)) {
      index.set(file.url, file);
    }
  }
  return index;
}

/**
 * The capability that declares a model URL — either a feature-registry asset
 * path (`models/mediapipe/segmenter/deeplab_v3.tflite`) or a full remote
 * `model.json` URL. A registry entry whose bytes are not in this manifest is a
 * build-time mistake, and refusing it here is the point: the alternative is an
 * ungated fetch.
 */
export function capabilityForUrl(url: string): string {
  const wanted = /^https?:/i.test(url) ? url : appAsset(url);
  for (const capability of Object.values(MODEL_CAPABILITIES)) {
    if (capability.files.some((file) => file.url === wanted)) {
      return capability.id;
    }
  }
  throw new Error(
    `"${url}" is not in the download manifest (src/shared/model/modelAssets.ts), ` +
      "so it cannot be fetched under the consent gate.",
  );
}

/**
 * URL prefixes whose GETs are model traffic. Same-origin `models/` is on it
 * because the bundled MediaPipe assets are 14 MB of the disclosure, not because
 * they leave the machine.
 */
export function buildModelUrlPrefixes(): string[] {
  return [appAsset("models/"), `${CDN}@upscalerjs/`];
}

/**
 * The tool routes that reach each capability (QL-4). `/storage-model` names them
 * so a downloaded model can be traced to the tool that asked for it, and the
 * reverse direction is checked too: `tests/unit/model-inventory.test.ts` refuses
 * a capability with no tool, a tool that is not a registered route, and a tool
 * whose own `requireModels(` call site no longer names what is written here.
 *
 * A shared runtime lists every tool that needs it — `mediapipe-runtime` belongs
 * to both MediaPipe tools, which is why the table is keyed by capability rather
 * than by tool.
 */
export const CAPABILITY_TOOLS: Record<string, readonly string[]> = {
  "mediapipe-runtime": ["/face-blur", "/background-remover"],
  "face-detection": ["/face-blur"],
  "background-removal": ["/background-remover"],
  "upscale-slim-x2": ["/image-upscaler"],
  "upscale-slim-x4": ["/image-upscaler"],
  "upscale-medium-x2": ["/image-upscaler"],
  "upscale-medium-x4": ["/image-upscaler"],
  "upscale-legacy-x2": ["/image-upscaler"],
  "upscale-legacy-x4": ["/image-upscaler"],
  "upscale-thick-x2": ["/image-upscaler"],
  "upscale-thick-x4": ["/image-upscaler"],
  "ocr-runtime": ["/ocr-reader"],
  "ocr-eng": ["/ocr-reader"],
  "ocr-ind": ["/ocr-reader"],
};
