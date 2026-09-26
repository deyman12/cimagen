import {
  downloadBlob,
  downloadCanvas,
} from "../../../shared/lib/exportImage.js";
import { getTimestamp } from "./ansiHelpers.js";
import {
  renderAnsiArtCanvas,
  type AnsiArtResult,
  type AnsiPreviewRenderOptions,
} from "./ansiRenderer.js";

/** Which text variant the copy buttons request from the export card. */
export type AnsiClipboardMode = "raw" | "formatted";

export function getAnsiClipboardText(
  result: AnsiArtResult,
  mode: AnsiClipboardMode,
): string {
  return mode === "formatted" ? result.formattedText : result.ansiText;
}

export function downloadAnsiText(
  result: AnsiArtResult,
  extension: string,
): void {
  downloadBlob(
    new Blob([result.formattedText], { type: "text/plain;charset=utf-8" }),
    `ansi_art_${getTimestamp()}.${extension}`,
  );
}

export async function downloadAnsiPreviewImage(
  result: AnsiArtResult,
  options: AnsiPreviewRenderOptions,
): Promise<void> {
  const canvas = renderAnsiArtCanvas(result, options);
  await downloadCanvas(canvas, `ansi_art_${getTimestamp()}`, "png", 0.92);
}
