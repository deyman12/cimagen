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
 * The name with its final extension segment removed.
 *
 * The pattern is `[^/.]` rather than the looser `[^.]` five of the thirteen
 * hand-written copies used: the two spellings compute the same string for every
 * bare filename (`a.b.png` → `a.b`, `.png` → `""`, `photo` → `photo`, `""` →
 * `""`), and diverge only once a `/` sits in the final segment — `photo.pn/g`
 * loses `.pn/g` to the loose form and nothing to this one. No caller on the tree
 * can produce that input, because every site is handed a `File.name` (which is
 * a bare name) or a filename this app built itself. The strict form is the one
 * kept because it is the one that cannot reach into a path, so the fold holds if
 * a name ever does grow a separator.
 *
 * The fallback when the result is empty is deliberately NOT this function's
 * business. **9** of the 13 pre-fold strip sites carried one: five words the
 * roadmap names (`compressed-image`, `image`, `lowres-image`, `metadata`,
 * `ocr-result`), two ternaries that fire on an empty filename (`duotone`,
 * `statistic-frame`) and two that fall back *before* stripping (`image` ×2) —
 * and each is product copy on that feature's own screen (HD-07's scope). Folding
 * them here would move nine visible names behind one shared default. The
 * two-artifact features (`metadata-viewer`, `ocr-reader`) repeat their word now
 * that no helper hides it, so the tree stands at 11 fallback expressions over 14
 * call sites; the count, the words and the owner's fallback-free body are all
 * pinned by `tests/unit/filename-single-source.test.ts`.
 */
export function stripExtension(name: string): string {
  return name.replace(/\.[^/.]+$/, "");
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
  const name = `${stripExtension(filename)}.${ext}`;
  downloadBlob(blob, name);
  return blob;
}
