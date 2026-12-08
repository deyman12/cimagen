import {
  sourceToCanvas,
  cloneCanvas,
  type ImageSource,
} from "../../../shared/lib/canvasUtils.js";
import { requireModels } from "../../../shared/model/modelGate.js";
import {
  ocrCoreUrl,
  ocrLangPath,
  ocrWorkerUrl,
} from "../../../shared/model/modelAssets.js";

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
    corePath?: string;
    workerPath?: string;
  },
) => Promise<OcrWorkerLike>;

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
  // DEC-Q4-1 / QL-2: every OCR byte — worker script, WASM core, traineddata —
  // is fetched inside the tesseract worker, a scope the page-side interceptor
  // cannot see. That makes this call site the gate for the channel. A language
  // the manifest does not measure refuses here rather than letting the library
  // pull its own (version-floating, unmeasured) default.
  await requireModels([`ocr-${language}`]);

  const workerPromise = createWorker(language, undefined, {
    logger: (message) => {
      onProgress?.({
        progress: normalizeProgress(message.progress),
        status: message.status,
      });
    },
    // The library's own default fetches the language pack from its CDN at a
    // floating version; the copy that ships with the site is byte-identical
    // to the size the manifest discloses.
    langPath: ocrLangPath(language),
    // The library's own default likewise boots its worker script from a CDN;
    // the shipped copy is the measured file in the manifest, so no
    // third-party script executes in the OCR path.
    workerPath: ocrWorkerUrl(),
    // A `.js` path is loaded verbatim, which is the only way the disclosed core
    // and the fetched core are the same file on every device — left to choose,
    // tesseract would name a variant this manifest does not measure (see
    // `ocrCoreUrl`).
    corePath: ocrCoreUrl(),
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
