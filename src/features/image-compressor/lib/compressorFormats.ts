import { ACCEPTED_IMAGE_FORMATS, isValidImage } from "../../../shared/lib/fileValidation.js";

/**
 * EX-01: the compressor's input is wider than the shared allow-list by exactly
 * one type — AVIF. The roadmap approves it on the browser's own capability
 * ("browsers decode it"), and `tests/unit/format-claim-sites.test.ts` allows a
 * wider sentence only where the same file pairs it with a local `accept` and
 * the route is driven through the per-format matrix. `metadata-viewer`'s TIFF
 * is the sanctioned precedent; the shared validator itself stays six.
 */

/** The formats this picker claims, in `accept` order, AVIF appended. */
export const COMPRESSOR_IMAGE_FORMATS: readonly string[] = [
  ...ACCEPTED_IMAGE_FORMATS,
  "AVIF",
];

/** accept attribute for the compressor's hidden input. */
export const COMPRESSOR_IMAGE_ACCEPT_ATTRIBUTE =
  "image/jpeg,image/jpg,image/png,image/webp,image/gif,image/bmp,image/svg+xml,image/avif";

/** The shared validator's contract plus the AVIF leg this tool measured. */
export function isCompressorImageFile(file: File | null | undefined): boolean {
  if (!file) return false;
  if (isValidImage(file)) return true;
  return file.type === "image/avif" && file.name.toLowerCase().endsWith(".avif");
}
