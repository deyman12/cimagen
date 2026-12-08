/**
 * Redact renderer: draw privacy regions over an image.
 *
 * Regions are stored normalized (fractions of the image's width and
 * height), so the same region list renders identically on the preview
 * canvas and the full-resolution export canvas. Three styles:
 *
 * - `pixelate` — the region is downscaled to one cell per `pixelSize`
 *   source pixels and drawn back with smoothing off.
 * - `blur` — the region is downscaled and drawn back with smoothing on,
 *   twice; the two smooth resamples approximate a gaussian blur without
 *   relying on `CanvasRenderingContext2D.filter`, which some browsers
 *   still do not implement.
 * - `solid` — the region is filled with one flat color.
 */

import {
  createCanvas,
  loadImageElement,
} from "../../../shared/lib/canvasUtils.js";

/** How a region hides what is under it. */
export type RedactStyle = "pixelate" | "blur" | "solid";

/** One available redaction style, in display order. */
export interface RedactStyleOption {
  id: RedactStyle;
  label: string;
}

export const REDACT_STYLES: RedactStyleOption[] = [
  { id: "pixelate", label: "Pixelate" },
  { id: "blur", label: "Blur" },
  { id: "solid", label: "Solid" },
];

/** One region, as fractions of the image size (0..1 on each axis). */
export interface RedactRegion {
  id: number;
  x: number;
  y: number;
  width: number;
  height: number;
  style: RedactStyle;
}

export interface RenderRedactOptions {
  /** Pixelate cell size / blur divisor, in the slider's 2..24 range. */
  strength: number;
  /** Fill color for `solid` regions. */
  solidColor: string;
}

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

/**
 * Build the normalized rectangle spanned by two drag points, whatever
 * direction the drag went. Points are already normalized; the result is
 * clamped to the image.
 */
export function regionFromPoints(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): { x: number; y: number; width: number; height: number } {
  const left = clamp01(Math.min(x0, x1));
  const right = clamp01(Math.max(x0, x1));
  const top = clamp01(Math.min(y0, y1));
  const bottom = clamp01(Math.max(y0, y1));
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/** A drag smaller than this on either axis is a click, not a region. */
export function isUsableRegion(region: {
  width: number;
  height: number;
}): boolean {
  return region.width >= 0.01 && region.height >= 0.01;
}

function applyRegion(
  context: CanvasRenderingContext2D,
  image: HTMLImageElement,
  region: RedactRegion,
  options: RenderRedactOptions,
): void {
  const px = Math.round(region.x * image.naturalWidth);
  const py = Math.round(region.y * image.naturalHeight);
  const pw = Math.max(1, Math.round(region.width * image.naturalWidth));
  const ph = Math.max(1, Math.round(region.height * image.naturalHeight));

  if (region.style === "solid") {
    context.fillStyle = options.solidColor;
    context.fillRect(px, py, pw, ph);
    return;
  }

  if (region.style === "pixelate") {
    const cell = Math.max(2, options.strength);
    const smallW = Math.max(1, Math.round(pw / cell));
    const smallH = Math.max(1, Math.round(ph / cell));
    const small = createCanvas(smallW, smallH);
    const smallContext = small.getContext("2d");
    if (!smallContext) return;
    smallContext.drawImage(image, px, py, pw, ph, 0, 0, smallW, smallH);
    context.save();
    context.imageSmoothingEnabled = false;
    context.drawImage(small, 0, 0, smallW, smallH, px, py, pw, ph);
    context.restore();
    return;
  }

  // blur: two smooth resamples through a small intermediate canvas.
  const divisor = Math.max(2, options.strength);
  const smallW = Math.max(1, Math.round(pw / divisor));
  const smallH = Math.max(1, Math.round(ph / divisor));
  const small = createCanvas(smallW, smallH);
  const smallContext = small.getContext("2d");
  if (!smallContext) return;
  smallContext.imageSmoothingEnabled = true;
  smallContext.drawImage(image, px, py, pw, ph, 0, 0, smallW, smallH);
  context.save();
  context.imageSmoothingEnabled = true;
  context.drawImage(small, 0, 0, smallW, smallH, px, py, pw, ph);
  context.drawImage(small, 0, 0, smallW, smallH, px, py, pw, ph);
  context.restore();
}

/**
 * Draw the image with every region applied. When `withOutlines` is set
 * (the preview), each region also gets a numbered outline so the user can
 * see what will be hidden before exporting.
 */
export async function renderRedacted(
  canvas: HTMLCanvasElement,
  imageSrc: string,
  regions: RedactRegion[],
  options: RenderRedactOptions,
  withOutlines = false,
): Promise<void> {
  const image = await loadImageElement(imageSrc);
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas is not available in this browser.");
  context.drawImage(image, 0, 0);
  for (const region of regions) {
    applyRegion(context, image, region, options);
  }
  if (withOutlines) {
    drawRegionOutlines(context, regions, null);
  }
}

/** Numbered dashed outlines for the preview; `draft` is the in-progress drag. */
export function drawRegionOutlines(
  context: CanvasRenderingContext2D,
  regions: RedactRegion[],
  draft: { x: number; y: number; width: number; height: number } | null,
): void {
  const { width, height } = context.canvas;
  const lineWidth = Math.max(2, Math.round(width / 320));
  context.save();
  context.lineWidth = lineWidth;
  context.font = `${Math.max(12, Math.round(width / 42))}px sans-serif`;
  const paint = (
    rect: { x: number; y: number; width: number; height: number },
    label: string | null,
  ) => {
    const px = rect.x * width;
    const py = rect.y * height;
    const pw = rect.width * width;
    const ph = rect.height * height;
    context.setLineDash([lineWidth * 3, lineWidth * 2]);
    context.strokeStyle = "#ffffff";
    context.strokeRect(px, py, pw, ph);
    context.setLineDash([]);
    context.strokeStyle = "rgba(15, 23, 42, 0.7)";
    context.strokeRect(px + lineWidth, py + lineWidth, pw, ph);
    if (label) {
      context.fillStyle = "rgba(15, 23, 42, 0.75)";
      const labelWidth = context.measureText(label).width + lineWidth * 4;
      context.fillRect(px, Math.max(0, py - lineWidth * 7), labelWidth, lineWidth * 6);
      context.fillStyle = "#ffffff";
      context.fillText(label, px + lineWidth * 2, py - lineWidth * 2.5);
    }
  };
  regions.forEach((region, i) => paint(region, String(i + 1)));
  if (draft) paint(draft, null);
  context.restore();
}
