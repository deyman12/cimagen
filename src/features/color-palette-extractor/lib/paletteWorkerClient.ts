/**
 * Palette worker client (B4): the shared createRequestWorker owns the lifecycle
 * that this feature used to hand-roll in useColorPaletteExtractor (CQ-103/SEC-010).
 *
 * The wire format is unchanged — the worker still answers
 * `{ id, palette, average, sampleCount }` | `{ id, error }` — so `classify` is the
 * only place the flattened success arm becomes the common `{ id, error, result }`
 * envelope.
 */
import { createRequestWorker } from "../../../shared/workers/createRequestWorker.js";
import type { ClassifiedResponse } from "../../../shared/workers/createRequestWorker.js";
import type {
  PaletteColor,
  PaletteSwatch,
  PaletteWorkerRequest,
  PaletteWorkerResponse,
} from "../../../shared/workers/protocol.js";
import { createPaletteWorker } from "./paletteExtraction.js";

/** Success arm without the request id — what the hook keeps in `rawResult`. */
export type PaletteExtractionResult = {
  palette: PaletteSwatch[];
  average: PaletteColor;
  sampleCount: number;
};

type PaletteSuccess = Extract<PaletteWorkerResponse, { palette: PaletteSwatch[] }>;

type CrashListener = (message: string) => void;

const crashListeners = new Set<CrashListener>();

const client = createRequestWorker<PaletteWorkerRequest>({
  label: "palette",
  createWorker: createPaletteWorker,
  onCrash: (message) => {
    for (const listener of crashListeners) {
      listener(message);
    }
  },
  classify: (data): ClassifiedResponse | null => {
    if (typeof data !== "object" || data === null) {
      return null;
    }
    const message = data as Partial<PaletteSuccess> & {
      id?: unknown;
      error?: string;
    };
    if (typeof message.id !== "number") {
      return null;
    }
    if ("error" in message) {
      return { id: message.id, error: message.error ?? "Palette extraction failed", result: null };
    }
    if (
      message.palette === undefined ||
      message.average === undefined ||
      message.sampleCount === undefined
    ) {
      return null;
    }
    return {
      id: message.id,
      error: null,
      result: {
        palette: message.palette,
        average: message.average,
        sampleCount: message.sampleCount,
      } satisfies PaletteExtractionResult,
    };
  },
});

export function runPaletteExtraction(request: {
  pixels: PaletteWorkerRequest["pixels"];
  colorCount: number;
}): Promise<PaletteExtractionResult> {
  return client.request<PaletteExtractionResult>((id) => ({
    id,
    pixels: request.pixels,
    colorCount: request.colorCount,
  }));
}

/**
 * SEC-010: the UI must learn about a crash even when the worker dies after it
 * answered (no request left to reject). Returns the unsubscribe function.
 */
export function subscribePaletteWorkerCrash(listener: CrashListener): () => void {
  crashListeners.add(listener);
  return () => {
    crashListeners.delete(listener);
  };
}

/** Releases the worker when the feature unmounts; the next request rebuilds it. */
export function terminatePaletteWorker(): void {
  client.terminate();
}
