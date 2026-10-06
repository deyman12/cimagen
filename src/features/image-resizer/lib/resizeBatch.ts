import JSZip from "jszip";
import { resampleToSize, sourceToCanvas } from "../../../shared/lib/canvasUtils.js";
import { exportCanvasToBlob } from "../../../shared/lib/exportImage.js";
import { IMAGE_FORMAT_MIME, type ImageFormat } from "../../../shared/lib/exportTypes.js";
import {
  resolveTargetSize,
  type ResizeSettings,
  type SourceSize,
} from "./resizeMath.js";

/**
 * EX-02's batch path: one settings object, N files, one ZIP.
 *
 * The pipeline is deliberately sequential and the canvas is created per file, so
 * the peak memory is one output image rather than the whole queue — the reason
 * `MAX_DIMENSION` is a per-side bound and not a total-pixel budget. Decoding and
 * encoding are injectable for the same reason the compressor's encoder is: the
 * arithmetic below is the part worth proving in node, and a real browser is the
 * only place `sourceToCanvas` and `toBlob` exist.
 */

export type ResizeQueueItem = {
  id: string;
  file: File;
  name: string;
  /** The natural size, measured on the way in. `null` until it decodes. */
  source: SourceSize | null;
};

export type ItemOutcome = {
  id: string;
  status: "done" | "failed";
  /** The ZIP entry name, or `null` when this file produced nothing. */
  filename: string | null;
  bytes: number | null;
  /** Why this row did not produce a file, in the sentence the row shows. */
  message: string | null;
};

/** Thrown when a newer export claims the surface; the caller treats it as a no-op. */
export class ResizeCancelledError extends Error {
  constructor() {
    super("Resize cancelled");
    this.name = "ResizeCancelledError";
  }
}

export type ResizeBatchProgress = {
  done: number;
  planned: number;
  stage: string;
};

export type ResizeBatchOptions = {
  format: ImageFormat;
  settings: ResizeSettings;
  /** Called after each file is attempted, whether or not it produced a file. */
  onProgress?: (progress: ResizeBatchProgress) => void;
  /** Checked before each file, so a superseded job can stop without a throw. */
  shouldCancel?: () => boolean;
  decode?: (file: File) => Promise<HTMLCanvasElement>;
  encode?: (
    canvas: HTMLCanvasElement,
    format: ImageFormat,
    quality: number,
  ) => Promise<Blob>;
  /** The archive builder; the default is JSZip's browser Blob output. */
  seal?: (archive: JSZip) => Promise<Blob>;
};

export type ResizeBatchResult = {
  blob: Blob;
  outcomes: ItemOutcome[];
};

/** Encoder quality for the lossy formats; PNG ignores it (`exportImage.ts:28`). */
const BATCH_QUALITY = 0.92;

/**
 * The one byte spelling this feature prints. It is deliberately not a shared
 * utility: three other surfaces already spell a size their own way
 * (`image-compressor`, `watermark-tool`, `metadata-viewer`) and folding them
 * changes visible text, which `reports/104` opens as its own row rather than
 * settling inside a new tool.
 */
export function bytesLabel(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function baseName(name: string): string {
  return name.replace(/\.[^/.]+$/, "") || "image";
}

/** The name inside the ZIP: what it was, and what it became. */
export function outputName(
  name: string,
  size: SourceSize,
  format: ImageFormat,
): string {
  return `${baseName(name)}_${size.width}x${size.height}.${format}`;
}

export async function resizeItemsToZip(
  items: ResizeQueueItem[],
  options: ResizeBatchOptions,
): Promise<ResizeBatchResult> {
  const format = options.format;
  const decode = options.decode ?? ((file: File) => sourceToCanvas(file));
  const encode =
    options.encode ??
    ((canvas, fmt, quality) => exportCanvasToBlob(canvas, fmt, quality));

  const zip = new JSZip();
  const outcomes: ItemOutcome[] = [];
  const planned = items.length;

  options.onProgress?.({
    done: 0,
    planned,
    stage: `Resizing ${planned} ${planned === 1 ? "image" : "images"}`,
  });

  for (const [index, item] of items.entries()) {
    if (options.shouldCancel?.()) {
      throw new ResizeCancelledError();
    }

    try {
      const canvas = await decode(item.file);
      const target = resolveTargetSize(
        { width: canvas.width, height: canvas.height },
        options.settings,
      );
      if (target.refusal) {
        throw new Error(target.refusal);
      }

      const resized = resampleToSize(canvas, target.width, target.height);
      const blob = await encode(resized, format, BATCH_QUALITY);
      const written = outputName(item.name, target, format);
      zip.file(written, blob);
      outcomes.push({
        id: item.id,
        status: "done",
        filename: written,
        bytes: blob.size,
        message:
          blob.type && blob.type !== IMAGE_FORMAT_MIME[format]
            ? `Encoded as ${blob.type}.`
            : null,
      });
    } catch (error) {
      outcomes.push({
        id: item.id,
        status: "failed",
        filename: null,
        bytes: null,
        message:
          error instanceof Error ? error.message : "Resize failed for this file.",
      });
    }

    options.onProgress?.({
      done: index + 1,
      planned,
      stage: `Resizing ${index + 1} of ${planned}`,
    });
  }

  const blob = await (options.seal ?? sealArchive)(zip);
  return { blob, outcomes };
}

/**
 * Building the archive is the browser's job: JSZip reads a Blob member through
 * `FileReader`, which node does not have, so the seal sits behind the same kind of
 * seam as `decode`/`encode` — the default is what the product runs, and a unit
 * test can read the entry names off the archive instead of shipping one.
 */
function sealArchive(archive: JSZip): Promise<Blob> {
  return archive.generateAsync({ type: "blob" });
}
