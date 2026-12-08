/**
 * QR code studio core: render a QR code with the `qrcode` package and
 * decode one from image pixels with `jsQR`. Both run entirely in the
 * browser — the text a user encodes and the images they scan never
 * leave the device.
 */

import QRCode from "qrcode";
import jsQR from "jsqr";

/** Error-correction level: higher survives more damage, stores less. */
export type QrErrorLevel = "L" | "M" | "Q" | "H";

/** One selectable error-correction level, in display order. */
export interface QrErrorLevelOption {
  id: QrErrorLevel;
  label: string;
  hint: string;
}

export const QR_ERROR_LEVELS: QrErrorLevelOption[] = [
  { id: "L", label: "L", hint: "Recovers ~7% damage — most capacity" },
  { id: "M", label: "M", hint: "Recovers ~15% damage" },
  { id: "Q", label: "Q", hint: "Recovers ~25% damage" },
  { id: "H", label: "H", hint: "Recovers ~30% damage — least capacity" },
];

export interface QrRenderOptions {
  /** Output edge length in pixels (the code is square). */
  size: number;
  errorLevel: QrErrorLevel;
  dark: string;
  light: string;
  /** Quiet-zone width in modules. */
  margin: number;
}

/** Render `text` as a QR code onto `canvas`. Rejects when the text is too long. */
export async function renderQrCode(
  canvas: HTMLCanvasElement,
  text: string,
  options: QrRenderOptions,
): Promise<void> {
  await QRCode.toCanvas(canvas, text, {
    width: options.size,
    margin: options.margin,
    errorCorrectionLevel: options.errorLevel,
    color: { dark: options.dark, light: options.light },
  });
}

/** Decode the first QR code found in `imageData`, or null when there is none. */
export function decodeQrCode(imageData: ImageData): string | null {
  const result = jsQR(imageData.data, imageData.width, imageData.height);
  return result?.data ? result.data : null;
}

/**
 * A filesystem-friendly download name from the encoded text:
 * `qr_https-example-com-path`. Non-alphanumerics collapse to single
 * dashes and the slug is capped so long texts stay valid filenames.
 */
export function qrFilename(text: string): string {
  const slug = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "");
  return slug ? `qr_${slug}` : "qr_code";
}

/** True when the decoded text looks like a web link worth offering to open. */
export function isProbablyUrl(text: string): boolean {
  return /^https?:\/\/\S+$/i.test(text.trim());
}
