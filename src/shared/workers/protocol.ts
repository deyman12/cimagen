/**
 * Worker protocol contracts — evidence: the two live workers' actual envelopes.
 *
 * - background-remover: request `{ id, task, payload }`
 *   (src/utils/background-remover/workerClient.js:26), response
 *   `{ id, result }` | `{ id, error }` (workerClient.js:10 destructures all three).
 *   Tasks handled: "segment-heuristic" | "refine-mask"
 *   (src/workers/backgroundRemovalWorker.js:278-283).
 * - palette: request `{ id, pixels, colorCount }`, response
 *   `{ id, palette, average, sampleCount }` | `{ id, error }`
 *   (src/workers/paletteWorker.js:172-192). The client is the shared
 *   createRequestWorker; its `classify` turns the flattened success arm into the
 *   common envelope (color-palette-extractor/lib/paletteWorkerClient.ts).
 *
 * Both clients now run on the shared createRequestWorker, which wires
 * `worker.onerror` and rebuilds the worker after a crash (CQ-103/SEC-010/B4);
 * per-request timeouts stay opt-in. These types freeze the wire format only.
 */

export type WorkerRequestId = number;

/** Error arm shared by both workers: `{ id, error: string }`. */
export type WorkerErrorEnvelope = {
  id: WorkerRequestId;
  error: string;
};

/* ---------------- background-remover ---------------- */

export type BackgroundRemovalTask = "segment-heuristic" | "refine-mask";

export type BackgroundRemovalRequest = {
  id: WorkerRequestId;
  task: BackgroundRemovalTask;
  /** Opaque per-task payload; typed by the calling feature, not the wire layer. */
  payload: unknown;
};

export type BackgroundRemovalResponse =
  | { id: WorkerRequestId; result: unknown }
  | WorkerErrorEnvelope;

/* ---------------- palette ---------------- */

/** Pixel arm sent to the worker (extractPixels output in paletteExtraction.js). */
export type PaletteInputPixel = { r: number; g: number; b: number };

export type PaletteWorkerRequest = {
  id: WorkerRequestId;
  pixels: PaletteInputPixel[];
  /** Worker default: 8 (paletteWorker.js:173). */
  colorCount?: number;
};

export type Rgb = { r: number; g: number; b: number };
export type Hsl = { h: number; s: number; l: number };

/** Palette entry (paletteWorker.js:124-133) and average color (150-168) share rgb/hex/hsl. */
export type PaletteColor = {
  rgb: Rgb;
  hex: string;
  hsl: Hsl;
};

export type PaletteSwatch = PaletteColor & {
  /** Share of sampled pixels, 0..100. */
  percentage: number;
};

export type PaletteWorkerResponse =
  | {
      id: WorkerRequestId;
      palette: PaletteSwatch[];
      average: PaletteColor;
      sampleCount: number;
    }
  | WorkerErrorEnvelope;
