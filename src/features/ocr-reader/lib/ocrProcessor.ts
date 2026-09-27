import {
  cloneCanvas,
  sourceToCanvas,
  type ImageSource,
} from "../../../shared/lib/canvasUtils.js";

// Minimal local view of the tesseract.js surface this slice actually calls
// (createWorker -> recognize/terminate + the logger progress shape). Keeping it
// local avoids coupling to the library's full typings and any API redesign.
interface OcrLoggerMessage {
  progress: number;
  status: string;
}

interface OcrWorkerLike {
  recognize(source: HTMLCanvasElement): Promise<{ data: { text?: string } }>;
  terminate(): Promise<unknown>;
}

type CreateOcrWorker = (
  langs: string,
  oem: undefined,
  options: {
    logger: (message: OcrLoggerMessage) => void;
    langPath?: string;
  },
) => Promise<OcrWorkerLike>;

// The library's default language-data URL floats the npm package version
// (`@tesseract.js-data/<lang>/4.0.0_best_int`, mutable 7-day cache). These
// @1.0.0-pinned paths were verified to serve byte-identical content with an
// immutable cache header. Unknown languages fall through to the library
// default (value stays `undefined`).
const PINNED_OCR_LANG_PATHS: Record<string, string> = {
  eng: "https://cdn.jsdelivr.net/npm/@tesseract.js-data/eng@1.0.0/4.0.0_best_int",
  ind: "https://cdn.jsdelivr.net/npm/@tesseract.js-data/ind@1.0.0/4.0.0_best_int",
};

// tesseract.js v7 swallows `createWorker` chain rejections (`.catch(() => {})`
// without terminating the worker): a core/traineddata fetch failure leaves the
// returned promise pending forever, freezing the UI with no error and no retry
// path. Bound the wait so the hang surfaces as a classified, retryable error.
// Sizing: measured full cold load was 3.5 s with a CDN-edge-warm cache; 120 s
// covers the ~6.8 MB core+traineddata payload down to ~0.5 Mbps links.
const OCR_WORKER_LOAD_TIMEOUT_MS = 120_000;

export type OcrProgressCallback = (update: {
  progress: number;
  status: string;
}) => void;

function normalizeProgress(progress: number): number {
  if (!Number.isFinite(progress)) {
    return 0;
  }

  return Math.max(0, Math.min(100, Math.round(progress * 100)));
}

export async function preprocessOcrImage(
  imageSource: ImageSource,
): Promise<HTMLCanvasElement> {
  const sourceCanvas = await sourceToCanvas(imageSource);
  const canvas = cloneCanvas(sourceCanvas);
  const context = canvas.getContext("2d");

  if (!context) {
    throw new Error("Failed to prepare image for OCR.");
  }

  const imageData = context.getImageData(0, 0, canvas.width, canvas.height);
  const { data } = imageData;

  for (let index = 0; index < data.length; index += 4) {
    // NOTE: noUncheckedIndexedAccess types pixel reads as `number | undefined`;
    // `index`/`index + 2` stay within [0, length) so the `?? 0` never fires.
    const gray =
      (data[index] ?? 0) * 0.299 +
      (data[index + 1] ?? 0) * 0.587 +
      (data[index + 2] ?? 0) * 0.114;
    data[index] = gray;
    data[index + 1] = gray;
    data[index + 2] = gray;
  }

  const threshold = 128;

  for (let index = 0; index < data.length; index += 4) {
    // NOTE: same indexed-read rationale as above; `data[index]` is always defined.
    const value = (data[index] ?? 0) > threshold ? 255 : 0;
    data[index] = value;
    data[index + 1] = value;
    data[index + 2] = value;
  }

  context.putImageData(imageData, 0, 0);
  return canvas;
}

export async function recognizeImageText({
  imageSource,
  language,
  onProgress,
}: {
  imageSource: ImageSource;
  language: string;
  onProgress?: OcrProgressCallback;
}): Promise<string> {
  // NOTE: cast to the minimal local CreateOcrWorker surface rather than the
  // library's declared types (which are broader and not needed here).
  const { createWorker } = (await import("tesseract.js")) as unknown as {
    createWorker: CreateOcrWorker;
  };
  const workerPromise = createWorker(language, undefined, {
    logger: (message) => {
      onProgress?.({
        progress: normalizeProgress(message.progress),
        status: message.status,
      });
    },
    langPath: PINNED_OCR_LANG_PATHS[language],
  });

  // If the guarded load loses the race, terminate the worker if the pending
  // createWorker ever resolves, so a timed-out load cannot leak it.
  let loadTimedOut = false;
  workerPromise.then(
    (worker) => {
      if (loadTimedOut) {
        void worker.terminate().catch(() => {});
      }
    },
    () => {},
  );

  let worker: OcrWorkerLike;
  {
    let loadTimerId: ReturnType<typeof setTimeout> | undefined;
    try {
      worker = await Promise.race([
        workerPromise,
        new Promise<never>((_, reject) => {
          loadTimerId = setTimeout(() => {
            loadTimedOut = true;
            reject(
              new Error(
                `Failed to load the OCR language data for "${language}". ` +
                  "The network request did not complete. Check your connection and try again.",
              ),
            );
          }, OCR_WORKER_LOAD_TIMEOUT_MS);
        }),
      ]);
    } finally {
      if (loadTimerId !== undefined) {
        clearTimeout(loadTimerId);
      }
    }
  }

  try {
    const canvas = await preprocessOcrImage(imageSource);
    const result = await worker.recognize(canvas);
    return result.data.text || "";
  } finally {
    await worker.terminate();
  }
}
