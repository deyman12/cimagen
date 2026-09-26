import html2canvas from "html2canvas";
import type { HtmlRenderOptions } from "./htmlConstants.js";

/**
 * html-to-image raster capture. Behavior frozen from the former
 * src/utils/html-to-image/htmlToCanvas.js; only types added.
 */

export type HtmlCanvasCapture = {
  canvas: HTMLCanvasElement;
  captureWidth: number;
  captureHeight: number;
};

function drawRoundedRect(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  context.beginPath();
  context.moveTo(x + radius, y);
  context.arcTo(x + width, y, x + width, y + height, radius);
  context.arcTo(x + width, y + height, x, y + height, radius);
  context.arcTo(x, y + height, x, y, radius);
  context.arcTo(x, y, x + width, y, radius);
  context.closePath();
}

function wrapPresentation(
  canvas: HTMLCanvasElement,
  options: HtmlRenderOptions,
): HTMLCanvasElement {
  if (options.fullPage) {
    return canvas;
  }

  const padding = options.padding || 0;
  const shadow = options.shadow ? 32 : 0;
  const frame = options.deviceFrame ? 18 : 0;
  const totalWidth = canvas.width + padding * 2 + shadow * 2 + frame * 2;
  const totalHeight = canvas.height + padding * 2 + shadow * 2 + frame * 2;
  const output = document.createElement("canvas");
  output.width = totalWidth;
  output.height = totalHeight;
  // NOTE (latent bug, behavior freeze): the original threw a TypeError when
  // the 2d context was unavailable (null `context!` preserves that outcome).
  const context = output.getContext("2d")!;

  if (options.backgroundColor && options.backgroundColor !== "transparent") {
    context.fillStyle = options.backgroundColor;
    context.fillRect(0, 0, output.width, output.height);
  }

  const offsetX = shadow + padding + frame;
  const offsetY = shadow + padding + frame;

  if (options.shadow) {
    context.save();
    context.shadowColor = "rgba(15, 23, 42, 0.22)";
    context.shadowBlur = 32;
    context.shadowOffsetY = 18;
    context.fillStyle = "rgba(255,255,255,0.001)";
    context.fillRect(offsetX, offsetY, canvas.width, canvas.height);
    context.restore();
  }

  if (options.deviceFrame) {
    context.save();
    context.fillStyle = options.theme === "dark" ? "#0f172a" : "#111827";
    drawRoundedRect(
      context,
      shadow + padding,
      shadow + padding,
      canvas.width + frame * 2,
      canvas.height + frame * 2,
      24,
    );
    context.fill();
    context.restore();
  }

  context.drawImage(canvas, offsetX, offsetY);
  return output;
}

function getCaptureTarget(doc: Document, fullPage: boolean): HTMLElement {
  if (fullPage) {
    return doc.documentElement;
  }

  // NOTE (behavior freeze): doc.body is non-null for mounted sandbox
  // documents; the original passed it through unchecked.
  return doc.body!;
}

export async function captureSandboxDocument(
  doc: Document,
  options: HtmlRenderOptions,
): Promise<HtmlCanvasCapture> {
  const target = getCaptureTarget(doc, options.fullPage);
  const width = options.width;
  const height = options.fullPage
    ? Math.min(
        target.scrollHeight || doc.body!.scrollHeight || options.height,
        6000,
      )
    : options.height;

  const canvas = await html2canvas(target, {
    backgroundColor: null,
    width,
    height,
    useCORS: true,
    allowTaint: false,
    logging: false,
    scale: options.scaleFactor || 1,
    windowWidth: width,
    windowHeight: height,
    foreignObjectRendering: true,
  });

  const output = wrapPresentation(canvas, options);

  return {
    canvas: output,
    captureWidth: canvas.width,
    captureHeight: canvas.height,
  };
}
