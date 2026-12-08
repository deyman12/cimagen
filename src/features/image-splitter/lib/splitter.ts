/**
 * Image splitter geometry and rendering.
 *
 * Tiles are cut on cumulative rounded boundaries: column i spans
 * [round(i * w / cols), round((i + 1) * w / cols)), so the tiles of a row
 * always add up to the image width exactly — no lost or doubled edge
 * column, whatever the source size. The same holds for rows.
 */

import JSZip from "jszip";
import {
  createCanvas,
  loadImageElement,
} from "../../../shared/lib/canvasUtils.js";
import {
  exportCanvasToBlob,
} from "../../../shared/lib/exportImage.js";
import type { ImageFormat } from "../../../shared/lib/exportTypes.js";

/** One selectable split layout. */
export interface SplitPreset {
  id: string;
  label: string;
  rows: number;
  cols: number;
}

/** The layouts the tool offers, in display order. */
export const SPLIT_PRESETS: SplitPreset[] = [
  { id: "1x3", label: "1 × 3 Carousel", rows: 1, cols: 3 },
  { id: "3x1", label: "3 × 1 Story Strip", rows: 3, cols: 1 },
  { id: "2x2", label: "2 × 2 Grid", rows: 2, cols: 2 },
  { id: "2x3", label: "2 × 3 Grid", rows: 2, cols: 3 },
  { id: "3x3", label: "3 × 3 Grid", rows: 3, cols: 3 },
];

/** One tile's rectangle in source-image pixels, in reading order. */
export interface TileRect {
  index: number;
  row: number;
  col: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Cut a `width` × `height` image into `rows` × `cols` tiles that cover it
 * exactly. Tiles come back in reading order (row-major), which is the
 * order a carousel or grid post consumes them.
 */
export function computeTiles(
  width: number,
  height: number,
  rows: number,
  cols: number,
): TileRect[] {
  const tiles: TileRect[] = [];
  for (let row = 0; row < rows; row += 1) {
    const y = Math.round((row * height) / rows);
    const yEnd = Math.round(((row + 1) * height) / rows);
    for (let col = 0; col < cols; col += 1) {
      const x = Math.round((col * width) / cols);
      const xEnd = Math.round(((col + 1) * width) / cols);
      tiles.push({
        index: row * cols + col,
        row,
        col,
        x,
        y,
        width: xEnd - x,
        height: yEnd - y,
      });
    }
  }
  return tiles;
}

/** `photo_1x3_02` — preset and 1-based reading position keep tiles sortable. */
export function tileFilename(
  base: string,
  presetId: string,
  tile: TileRect,
): string {
  return `${base}_${presetId}_${String(tile.index + 1).padStart(2, "0")}`;
}

/**
 * Draw the source image with the split grid over it. Returns the tiles in
 * source pixels so the caller can report and export the same geometry the
 * preview shows.
 */
export async function drawSplitPreview(
  canvas: HTMLCanvasElement,
  imageSrc: string,
  preset: SplitPreset,
): Promise<{ width: number; height: number; tiles: TileRect[] }> {
  const image = await loadImageElement(imageSrc);
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas is not available in this browser.");
  context.drawImage(image, 0, 0);

  const tiles = computeTiles(
    image.naturalWidth,
    image.naturalHeight,
    preset.rows,
    preset.cols,
  );
  const lineWidth = Math.max(2, Math.round(image.naturalWidth / 240));
  context.strokeStyle = "#ffffff";
  context.lineWidth = lineWidth * 2;
  context.beginPath();
  for (let col = 1; col < preset.cols; col += 1) {
    const x = Math.round((col * image.naturalWidth) / preset.cols);
    context.moveTo(x, 0);
    context.lineTo(x, image.naturalHeight);
  }
  for (let row = 1; row < preset.rows; row += 1) {
    const y = Math.round((row * image.naturalHeight) / preset.rows);
    context.moveTo(0, y);
    context.lineTo(image.naturalWidth, y);
  }
  context.stroke();
  context.strokeStyle = "rgba(15, 23, 42, 0.55)";
  context.lineWidth = lineWidth;
  context.stroke();
  return { width: image.naturalWidth, height: image.naturalHeight, tiles };
}

/** Render one tile at full resolution onto its own canvas. */
export async function renderTileCanvas(
  imageSrc: string,
  tile: TileRect,
): Promise<HTMLCanvasElement> {
  const image = await loadImageElement(imageSrc);
  const canvas = createCanvas(tile.width, tile.height);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas is not available in this browser.");
  context.drawImage(
    image,
    tile.x,
    tile.y,
    tile.width,
    tile.height,
    0,
    0,
    tile.width,
    tile.height,
  );
  return canvas;
}

/** A small JPEG preview of one tile for the tile strip. */
export async function renderTilePreviewUrl(
  imageSrc: string,
  tile: TileRect,
  maxEdge = 320,
): Promise<string> {
  const full = await renderTileCanvas(imageSrc, tile);
  const scale = Math.min(1, maxEdge / Math.max(tile.width, tile.height));
  if (scale >= 1) return full.toDataURL("image/webp", 0.7);
  const small = createCanvas(
    Math.max(1, Math.round(tile.width * scale)),
    Math.max(1, Math.round(tile.height * scale)),
  );
  const context = small.getContext("2d");
  if (!context) throw new Error("Canvas is not available in this browser.");
  context.drawImage(full, 0, 0, small.width, small.height);
  return small.toDataURL("image/webp", 0.7);
}

/** Pack every tile, in reading order, into one ZIP archive. */
export async function buildTilesZip(
  imageSrc: string,
  tiles: TileRect[],
  base: string,
  presetId: string,
  format: ImageFormat,
): Promise<Blob> {
  const zip = new JSZip();
  for (const tile of tiles) {
    const canvas = await renderTileCanvas(imageSrc, tile);
    const blob = await exportCanvasToBlob(
      canvas,
      format,
      format === "webp" ? 0.9 : 0.92,
    );
    zip.file(`${tileFilename(base, presetId, tile)}.${format}`, blob);
  }
  return zip.generateAsync({ type: "blob" });
}
