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

export async function copyBlueArchiveCanvas(
  canvas: HTMLCanvasElement,
): Promise<void> {
  const blob = await exportCanvasToBlob(canvas, "png", 0.92);

  if (!navigator.clipboard?.write || typeof ClipboardItem === "undefined") {
    throw new Error(
      "Clipboard image export is not available in this browser.",
    );
  }

  await navigator.clipboard.write([
    new ClipboardItem({
      "image/png": blob,
    }),
  ]);
}
