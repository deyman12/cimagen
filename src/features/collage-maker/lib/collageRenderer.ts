/**
 * Collage renderer: arrange images in a grid of equal cells.
 *
 * Every image is center-cropped to its cell (cover fit), so mixed aspect
 * ratios still produce a clean grid. Layout planning and the crop math
 * are pure functions; only `renderCollage` touches the canvas.
 */

import { loadImageElement } from "../../../shared/lib/canvasUtils.js";

/** How the images are arranged. */
export type CollageLayoutId = "grid" | "row" | "column";

/** One available layout, in display order. */
export interface CollageLayoutOption {
  id: CollageLayoutId;
  label: string;
}

export const COLLAGE_LAYOUTS: CollageLayoutOption[] = [
  { id: "grid", label: "Grid" },
  { id: "row", label: "Single Row" },
  { id: "column", label: "Single Column" },
];

/** The most images one collage accepts. */
export const MAX_COLLAGE_IMAGES = 9;

export interface CollagePlan {
  rows: number;
  cols: number;
}

/**
 * Plan the grid for `count` images. The grid layout is as square as
 * possible: `ceil(sqrt(n))` columns, then as many rows as the count
 * needs (the last row may be short).
 */
export function planCollage(count: number, layout: CollageLayoutId): CollagePlan {
  if (count <= 0) return { rows: 0, cols: 0 };
  if (layout === "row") return { rows: 1, cols: count };
  if (layout === "column") return { rows: count, cols: 1 };
  const cols = Math.ceil(Math.sqrt(count));
  return { rows: Math.ceil(count / cols), cols };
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

export interface RenderCollageOptions {
  layout: CollageLayoutId;
  /** Gap between and around cells, in output pixels. */
  gap: number;
  /** Background color showing through the gaps. */
  background: string;
  /** Edge length of one (square) cell, in output pixels. */
  cellSize: number;
}

/** The output size a collage of `count` images will have. */
export function collageSize(
  count: number,
  options: RenderCollageOptions,
): { width: number; height: number } {
  const plan = planCollage(count, options.layout);
  return {
    width: plan.cols * options.cellSize + options.gap * (plan.cols + 1),
    height: plan.rows * options.cellSize + options.gap * (plan.rows + 1),
  };
}

/** Draw the collage onto `canvas`, sized exactly to the plan. */
export async function renderCollage(
  canvas: HTMLCanvasElement,
  imageSrcs: string[],
  options: RenderCollageOptions,
): Promise<void> {
  const plan = planCollage(imageSrcs.length, options.layout);
  const size = collageSize(imageSrcs.length, options);
  canvas.width = size.width;
  canvas.height = size.height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas is not available in this browser.");
  context.fillStyle = options.background;
  context.fillRect(0, 0, size.width, size.height);

  const images = await Promise.all(imageSrcs.map((src) => loadImageElement(src)));
  images.forEach((image, index) => {
    const row = Math.floor(index / plan.cols);
    const col = index % plan.cols;
    const dx = options.gap + col * (options.cellSize + options.gap);
    const dy = options.gap + row * (options.cellSize + options.gap);
    const crop = coverCrop(
      image.naturalWidth,
      image.naturalHeight,
      options.cellSize,
      options.cellSize,
    );
    context.drawImage(
      image,
      crop.sx,
      crop.sy,
      crop.sw,
      crop.sh,
      dx,
      dy,
      options.cellSize,
      options.cellSize,
    );
  });
}
