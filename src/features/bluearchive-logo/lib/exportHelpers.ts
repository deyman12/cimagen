/**
 * Export/copy helpers for the Blue Archive logo (formerly
 * src/utils/bluearchive-logo/exportHelpers.js; behavior unchanged).
 */
import { exportCanvasToBlob } from "../../../shared/lib/exportImage.js";
import type { ImageFormat } from "../../../shared/lib/exportTypes.js";

function createCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

export function buildBlueArchiveFilename(format: ImageFormat): string {
  return `bluea-archive-logo_${Date.now()}.${format === "jpg" ? "jpg" : format}`;
}

export function prepareBlueArchiveExportCanvas(
  canvas: HTMLCanvasElement,
  format: ImageFormat,
  transparentMode: boolean,
): HTMLCanvasElement {
  if (!transparentMode || format === "png") {
    return canvas;
  }

  const exportCanvas = createCanvas(canvas.width, canvas.height);
  // NOTE (behavior freeze): JS never checked the 2d context for null; `!`
  // preserves the same TypeError-on-null runtime behavior.
  const context = exportCanvas.getContext("2d")!;
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, exportCanvas.width, exportCanvas.height);
  context.drawImage(canvas, 0, 0);
  return exportCanvas;
}

/**
 * The PNG this tool puts on the clipboard. Handing it to the clipboard is
 * `shared/lib/clipboard.ts`'s job (PG-22); this owns only the canvas→blob step,
 * whose failure is an encode failure and gets a Blue-Archive-worded message.
 */
export async function buildBlueArchiveClipboardBlob(
  canvas: HTMLCanvasElement,
): Promise<Blob> {
  return exportCanvasToBlob(canvas, "png", 0.92);
}
