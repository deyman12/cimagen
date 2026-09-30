/**
 * Canvas export pipeline (formerly src/utils/exportImage.js — behavior unchanged).
 */
import type { ImageFormat } from "./exportTypes.js";
import { IMAGE_FORMAT_MIME } from "./exportTypes.js";
import { announce } from "./liveAnnouncer.js";

/**
 * Converts a canvas to a Blob in the specified format.
 * PNG is lossless; JPG/WEBP honor `quality`. Unknown format values (possible from
 * untyped callers) fall back to PNG, matching the pre-migration lookup.
 */
export function exportCanvasToBlob(
  canvas: HTMLCanvasElement,
  format: ImageFormat = "png",
  quality = 0.92,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    if (!canvas) {
      reject(new Error("Canvas element is required"));
      return;
    }

    const mimeType =
      IMAGE_FORMAT_MIME[format as keyof typeof IMAGE_FORMAT_MIME] ??
      "image/png";

    const q = format === "png" ? undefined : quality;

    try {
      canvas.toBlob(
        (blob) => {
          if (blob) {
            resolve(blob);
          } else {
            reject(
              new Error(
                `Failed to export as ${format.toUpperCase()}. The format may not be supported by your browser.`,
              ),
            );
          }
        },
        mimeType,
        q,
      );
    } catch (err) {
      reject(
        new Error(
          `Export failed: ${err instanceof Error ? err.message : String(err)}`,
        ),
      );
    }
  });
}

/**
 * Triggers a browser download for a Blob with the given filename.
 */
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  // Delay revocation slightly to ensure download starts
  setTimeout(() => URL.revokeObjectURL(url), 100);
  announce(`Download started: ${filename}`);
}

/**
 * Exports a canvas as a downloadable file.
 * Combines exportCanvasToBlob + downloadBlob.
 */
export async function downloadCanvas(
  canvas: HTMLCanvasElement,
  filename: string,
  format: ImageFormat = "png",
  quality = 0.92,
): Promise<Blob> {
  const blob = await exportCanvasToBlob(canvas, format, quality);
  const ext = format === "jpg" ? "jpg" : format;
  const name = filename.replace(/\.[^.]+$/, "") + "." + ext;
  downloadBlob(blob, name);
  return blob;
}
