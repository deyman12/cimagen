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
  options: { logger: (message: OcrLoggerMessage) => void },
) => Promise<OcrWorkerLike>;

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
  const worker = await createWorker(language, undefined, {
    logger: (message) => {
      onProgress?.({
        progress: normalizeProgress(message.progress),
        status: message.status,
      });
    },
  });

  try {
    const canvas = await preprocessOcrImage(imageSource);
    const result = await worker.recognize(canvas);
    return result.data.text || "";
  } finally {
    await worker.terminate();
  }
}
