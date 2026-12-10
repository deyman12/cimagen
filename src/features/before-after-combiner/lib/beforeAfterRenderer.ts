/**
 * Before/after combiner renderer: two images in one frame.
 *
 * Both images are cover-cropped to one shared cell whose shape comes from
 * the before image (capped at 1600px wide), so the pair always lines up.
 * Side-by-side and stacked place the two cells with a gap over a
 * background colour; split view overlays the after image on the before
 * image up to a divider position that is baked into the export. Labels
 * are drawn as pills in the top corner of each side. Planning math is
 * pure; only `renderCombine` touches the canvas.
 */

import { loadImageElement } from "../../../shared/lib/canvasUtils.js";

/** How the two images share the frame. */
export type CombineMode = "side-by-side" | "stacked" | "split";

/** One available layout, in display order. */
export interface CombineModeOption {
  id: CombineMode;
  label: string;
}

export const COMBINE_MODES: CombineModeOption[] = [
  { id: "side-by-side", label: "Side by Side" },
  { id: "stacked", label: "Stacked" },
  { id: "split", label: "Split View" },
];

/** The widest cell the combiner plans; larger sources are scaled to it. */
export const MAX_CELL_WIDTH = 1600;

export interface CombineOptions {
  mode: CombineMode;
  /** Gap around and between the cells, in output pixels (not split view). */
  gap: number;
  /** Background colour showing through the gap. */
  background: string;
  /** Divider position in split view, as a percentage of the cell width. */
  divider: number;
  showLabels: boolean;
  beforeLabel: string;
  afterLabel: string;
}

/** The shared cell both images are cropped to, from the before image's shape. */
export function combineCell(
  beforeWidth: number,
  beforeHeight: number,
): { width: number; height: number } {
  const width = Math.min(beforeWidth, MAX_CELL_WIDTH);
  return {
    width,
    height: Math.max(1, Math.round((width * beforeHeight) / beforeWidth)),
  };
}

/** The output size for a pair whose before image is `beforeWidth` × `beforeHeight`. */
export function combineSize(
  beforeWidth: number,
  beforeHeight: number,
  options: Pick<CombineOptions, "mode" | "gap">,
): { width: number; height: number } {
  const cell = combineCell(beforeWidth, beforeHeight);
  if (options.mode === "split") return { width: cell.width, height: cell.height };
  if (options.mode === "stacked") {
    return {
      width: cell.width + options.gap * 2,
      height: cell.height * 2 + options.gap * 3,
    };
  }
  return {
    width: cell.width * 2 + options.gap * 3,
    height: cell.height + options.gap * 2,
  };
}

/** Source rectangle that center-crops `srcW` × `srcH` to fill `targetW` × `targetH`. */
export function coverCrop(
  srcW: number,
  srcH: number,
  targetW: number,
  targetH: number,
): { sx: number; sy: number; sw: number; sh: number } {
  const scale = Math.max(targetW / srcW, targetH / srcH);
  const sw = targetW / scale;
  const sh = targetH / scale;
  return { sx: (srcW - sw) / 2, sy: (srcH - sh) / 2, sw, sh };
}

/** The x coordinate of the split divider inside a cell of `cellWidth`. */
export function dividerX(cellWidth: number, divider: number): number {
  const percent = Math.min(100, Math.max(0, divider));
  return Math.round((cellWidth * percent) / 100);
}

function drawCover(
  context: CanvasRenderingContext2D,
  image: HTMLImageElement,
  dx: number,
  dy: number,
  width: number,
  height: number,
): void {
  const crop = coverCrop(image.naturalWidth, image.naturalHeight, width, height);
  context.drawImage(
    image,
    crop.sx,
    crop.sy,
    crop.sw,
    crop.sh,
    dx,
    dy,
    width,
    height,
  );
}

function drawLabel(
  context: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  align: "left" | "right",
  cellHeight: number,
): void {
  if (!text) return;
  const fontSize = Math.round(Math.min(44, Math.max(18, cellHeight * 0.05)));
  context.font = `600 ${fontSize}px Inter, system-ui, sans-serif`;
  const textWidth = context.measureText(text).width;
  const chipWidth = textWidth + fontSize * 1.2;
  const chipHeight = fontSize * 1.7;
  const chipX = align === "left" ? x : x - chipWidth;
  context.beginPath();
  context.roundRect(chipX, y, chipWidth, chipHeight, chipHeight / 2);
  context.fillStyle = "rgba(15, 23, 42, 0.62)";
  context.fill();
  context.fillStyle = "#ffffff";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(text, chipX + chipWidth / 2, y + chipHeight / 2 + 1);
}

/** Draw the combined pair onto `canvas`, sized exactly to the plan. */
export async function renderCombine(
  canvas: HTMLCanvasElement,
  beforeSrc: string,
  afterSrc: string,
  options: CombineOptions,
): Promise<void> {
  const [before, after] = await Promise.all([
    loadImageElement(beforeSrc),
    loadImageElement(afterSrc),
  ]);
  const cell = combineCell(before.naturalWidth, before.naturalHeight);
  const size = combineSize(before.naturalWidth, before.naturalHeight, options);
  canvas.width = size.width;
  canvas.height = size.height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Unable to acquire 2D canvas context.");

  const margin = Math.round(Math.min(44, Math.max(16, cell.height * 0.045)));

  if (options.mode === "split") {
    drawCover(context, before, 0, 0, cell.width, cell.height);
    const splitX = dividerX(cell.width, options.divider);
    context.save();
    context.beginPath();
    context.rect(splitX, 0, cell.width - splitX, cell.height);
    context.clip();
    drawCover(context, after, 0, 0, cell.width, cell.height);
    context.restore();
    context.fillStyle = "#ffffff";
    context.fillRect(splitX - 2, 0, 4, cell.height);
    if (options.showLabels) {
      drawLabel(context, options.beforeLabel, margin, margin, "left", cell.height);
      drawLabel(
        context,
        options.afterLabel,
        cell.width - margin,
        margin,
        "right",
        cell.height,
      );
    }
    return;
  }

  context.fillStyle = options.background;
  context.fillRect(0, 0, size.width, size.height);
  const gap = options.gap;
  if (options.mode === "stacked") {
    drawCover(context, before, gap, gap, cell.width, cell.height);
    drawCover(context, after, gap, gap * 2 + cell.height, cell.width, cell.height);
    if (options.showLabels) {
      drawLabel(context, options.beforeLabel, gap + margin, gap + margin, "left", cell.height);
      drawLabel(
        context,
        options.afterLabel,
        gap + margin,
        gap * 2 + cell.height + margin,
        "left",
        cell.height,
      );
    }
    return;
  }

  drawCover(context, before, gap, gap, cell.width, cell.height);
  drawCover(context, after, gap * 2 + cell.width, gap, cell.width, cell.height);
  if (options.showLabels) {
    drawLabel(context, options.beforeLabel, gap + margin, gap + margin, "left", cell.height);
    drawLabel(
      context,
      options.afterLabel,
      gap * 2 + cell.width + margin,
      gap + margin,
      "left",
      cell.height,
    );
  }
}
