/**
 * HEIC/HEIF decoding: turn an iPhone-style HEIC photo into an image the
 * browser can show and export, entirely on this device.
 *
 * Browsers do not decode HEIC natively, so the decode runs through
 * `heic2any`, imported lazily inside this module — its decoder only ever
 * reaches the browser when this route is opened. The recognition and
 * naming half is pure and is what the unit layer pins.
 */

import { stripExtension } from "../../../shared/lib/exportImage.js";
import type { ImageFormat } from "../../../shared/lib/exportTypes.js";

/** File-picker accept value for HEIC/HEIF photos. */
export const HEIC_ACCEPT = ".heic,.heif,image/heic,image/heif";

/** True for a file that looks like a HEIC/HEIF photo. */
export function isHeicFile(file: File | null | undefined): boolean {
  if (!file) return false;
  if (file.type === "image/heic" || file.type === "image/heif") return true;
  const name = file.name.toLowerCase();
  return name.endsWith(".heic") || name.endsWith(".heif");
}

/** The download name for a converted photo: same base, new extension. */
export function convertedFilename(name: string, format: ImageFormat): string {
  return `${stripExtension(name) || "photo"}.${format}`;
}

/**
 * Pick the image a decode produced. A HEIC file can hold several images
 * (a burst, or a photo with its thumbnail); the converter surfaces the
 * first and reports how many the file held.
 */
export function firstDecodedImage(result: Blob | Blob[]): {
  blob: Blob;
  imageCount: number;
} {
  if (Array.isArray(result)) {
    const first = result[0];
    if (!first) throw new Error("The HEIC file held no decodable image.");
    return { blob: first, imageCount: result.length };
  }
  return { blob: result, imageCount: 1 };
}

/**
 * Decode a HEIC/HEIF file to a PNG blob (the lossless intermediate the
 * preview and every export render from). Throws when the decoder cannot
 * read the file; the caller turns that into the honest error state.
 */
export async function decodeHeicFile(
  file: File,
): Promise<{ blob: Blob; imageCount: number }> {
  const heic2any = (await import("heic2any")).default;
  const result = await heic2any({ blob: file, toType: "image/png" });
  return firstDecodedImage(result);
}
