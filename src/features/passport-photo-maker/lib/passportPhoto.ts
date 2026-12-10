/**
 * Passport photo (pas foto) planning: print sizes, crop geometry and the
 * 4R print sheet.
 *
 * Sizes are physical: a preset is centimetres at 300 DPI, the standard
 * print resolution, so the exported file drops straight into a print
 * order. The crop is the largest rectangle of the preset's aspect inside
 * the source, positioned by two offsets across the slack. The sheet
 * tiles the finished photo on a 4R (10 × 15 cm) canvas. All of this math
 * is pure; only the two render helpers touch a canvas.
 */

import { createCanvas } from "../../../shared/lib/canvasUtils.js";

/** Print resolution every size in this module is computed at. */
export const PRINT_DPI = 300;

/** Centimetres to pixels at `dpi`, rounded to the nearest pixel. */
export function cmToPx(cm: number, dpi: number = PRINT_DPI): number {
  return Math.round((cm / 2.54) * dpi);
}

/** One pas foto size preset, in display order. */
export interface PassportSize {
  id: string;
  label: string;
  widthCm: number;
  heightCm: number;
}

export const PASSPORT_SIZES: PassportSize[] = [
  { id: "2x3", label: "2 × 3 cm", widthCm: 2, heightCm: 3 },
  { id: "3x4", label: "3 × 4 cm", widthCm: 3, heightCm: 4 },
  { id: "4x6", label: "4 × 6 cm", widthCm: 4, heightCm: 6 },
];

export function getPassportSize(id: string): PassportSize {
  // NOTE: `!` — the fallback is a static preset, which always exists.
  return PASSPORT_SIZES.find((size) => size.id === id) || PASSPORT_SIZES[1]!;
}

/** The pixel size a preset exports at 300 DPI. */
export function passportPixels(size: PassportSize): {
  width: number;
  height: number;
} {
  return { width: cmToPx(size.widthCm), height: cmToPx(size.heightCm) };
}

/** One official-style background colour, in display order. */
export interface PassportBackground {
  id: string;
  label: string;
  value: string;
}

export const PASSPORT_BACKGROUNDS: PassportBackground[] = [
  { id: "red", label: "Red", value: "#e02020" },
  { id: "blue", label: "Blue", value: "#0b5fa5" },
  { id: "white", label: "White", value: "#ffffff" },
];

export function getPassportBackground(id: string): PassportBackground {
  // NOTE: `!` — the fallback is a static entry, which always exists.
  return (
    PASSPORT_BACKGROUNDS.find((background) => background.id === id) ||
    PASSPORT_BACKGROUNDS[0]!
  );
}

/** The panel's own settings, restored by the shared reset primitive. */
export interface PassportSettings {
  sizeId: string;
  backgroundId: string;
  positionX: number;
  positionY: number;
}

export const DEFAULT_PASSPORT_SETTINGS: PassportSettings = {
  sizeId: "3x4",
  backgroundId: "red",
  positionX: 50,
  positionY: 50,
};

/** The 4R print sheet the copies are tiled on. */
export const SHEET_SIZE = { widthCm: 10, heightCm: 15, label: "4R (10 × 15 cm)" };

/** White border left between copies on the sheet, in pixels (~2 mm). */
export const SHEET_GAP_PX = 24;

export interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * The largest rectangle of aspect `aspectWidth` : `aspectHeight` inside a
 * `srcWidth` × `srcHeight` source. `offsetX` / `offsetY` are 0..1 across
 * the slack on each axis (0.5 centres the crop).
 */
export function cropRectForAspect(
  srcWidth: number,
  srcHeight: number,
  aspectWidth: number,
  aspectHeight: number,
  offsetX: number,
  offsetY: number,
): CropRect {
  const scale = Math.min(srcWidth / aspectWidth, srcHeight / aspectHeight);
  const width = Math.max(1, Math.floor(aspectWidth * scale));
  const height = Math.max(1, Math.floor(aspectHeight * scale));
  const clamp = (value: number): number => Math.min(1, Math.max(0, value));
  return {
    x: Math.round((srcWidth - width) * clamp(offsetX)),
    y: Math.round((srcHeight - height) * clamp(offsetY)),
    width,
    height,
  };
}

/** Draw the cropped region of `image` onto a fresh canvas at native size. */
export function cropImageToAspect(
  image: HTMLImageElement,
  size: PassportSize,
  offsetX: number,
  offsetY: number,
): HTMLCanvasElement {
  const rect = cropRectForAspect(
    image.naturalWidth,
    image.naturalHeight,
    size.widthCm,
    size.heightCm,
    offsetX,
    offsetY,
  );
  const canvas = createCanvas(rect.width, rect.height);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Unable to acquire 2D canvas context.");
  context.drawImage(
    image,
    rect.x,
    rect.y,
    rect.width,
    rect.height,
    0,
    0,
    rect.width,
    rect.height,
  );
  return canvas;
}

export interface SheetPlan {
  cols: number;
  rows: number;
  copies: number;
  originX: number;
  originY: number;
  sheetWidth: number;
  sheetHeight: number;
  gap: number;
}

/** How many `photoWidth` × `photoHeight` copies fit the 4R sheet, centred. */
export function planPrintSheet(
  photoWidth: number,
  photoHeight: number,
  gap: number = SHEET_GAP_PX,
): SheetPlan {
  const sheetWidth = cmToPx(SHEET_SIZE.widthCm);
  const sheetHeight = cmToPx(SHEET_SIZE.heightCm);
  const cols = Math.max(
    0,
    Math.floor((sheetWidth + gap) / (photoWidth + gap)),
  );
  const rows = Math.max(
    0,
    Math.floor((sheetHeight + gap) / (photoHeight + gap)),
  );
  return {
    cols,
    rows,
    copies: cols * rows,
    originX: Math.round(
      (sheetWidth - (cols * photoWidth + (cols - 1) * gap)) / 2,
    ),
    originY: Math.round(
      (sheetHeight - (rows * photoHeight + (rows - 1) * gap)) / 2,
    ),
    sheetWidth,
    sheetHeight,
    gap,
  };
}

/** Tile `photoCanvas` over a white 4R sheet and return the sheet canvas. */
export function renderPrintSheet(
  photoCanvas: HTMLCanvasElement,
): HTMLCanvasElement {
  const plan = planPrintSheet(photoCanvas.width, photoCanvas.height);
  const sheet = createCanvas(plan.sheetWidth, plan.sheetHeight);
  const context = sheet.getContext("2d");
  if (!context) throw new Error("Unable to acquire 2D canvas context.");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, plan.sheetWidth, plan.sheetHeight);
  for (let row = 0; row < plan.rows; row += 1) {
    for (let col = 0; col < plan.cols; col += 1) {
      context.drawImage(
        photoCanvas,
        plan.originX + col * (photoCanvas.width + plan.gap),
        plan.originY + row * (photoCanvas.height + plan.gap),
      );
    }
  }
  return sheet;
}
