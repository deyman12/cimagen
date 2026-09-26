import {
  downloadBlob,
  downloadCanvas,
} from "../../../shared/lib/exportImage.js";
import type { ImageFormat } from "../../../shared/lib/exportTypes.js";
import type { AsciiExportFormat } from "./asciiConstants.js";
import { getTimestamp } from "./asciiHelpers.js";
import {
  renderAsciiToCanvas,
  type AsciiCanvasOptions,
  type AsciiResult,
} from "./asciiRenderer.js";

export function downloadAsciiText(text: string): void {
  const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
  downloadBlob(blob, `ascii_${getTimestamp()}.txt`);
}

export async function downloadAsciiImage(
  result: AsciiResult,
  format: AsciiExportFormat,
  options: AsciiCanvasOptions,
): Promise<void> {
  const canvas = renderAsciiToCanvas(result, options);
  const quality = format === "webp" ? 0.85 : 0.92;
  // NOTE (behavior freeze): `txt` is not an ImageFormat, but the export card filters
  // it out before calling; downloadCanvas still falls back to PNG for unknown keys.
  await downloadCanvas(
    canvas,
    `ascii_${getTimestamp()}`,
    format as ImageFormat,
    quality,
  );
}
