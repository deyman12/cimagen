/**
 * Single-point colour sampling: format conversions, neighbourhood
 * averaging, and the palette-strip export painting.
 *
 * This is the deliberate counterpart to the palette extractor's mass
 * sampling: where that tool reduces a whole image to its dominant colours
 * in a worker, this one answers "what colour is *this* pixel" — so the
 * sampling reads the image at full resolution and the average, when the
 * user asks for one, is over the exact square around the point.
 */
import { createCanvas } from "../../../shared/lib/canvasUtils.js";

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export interface HslColor {
  h: number;
  s: number;
  l: number;
}

export interface SampledColor extends RgbColor {
  hex: string;
  x: number;
  y: number;
}

export interface SampleSizeOption {
  id: string;
  label: string;
  /** Pixels either side of the sampled point that join the average. */
  radius: number;
}

export const SAMPLE_SIZE_OPTIONS: SampleSizeOption[] = [
  { id: "1", label: "1 × 1", radius: 0 },
  { id: "3", label: "3 × 3", radius: 1 },
  { id: "5", label: "5 × 5", radius: 2 },
];

const channelHex = (value: number): string =>
  Math.max(0, Math.min(255, Math.round(value)))
    .toString(16)
    .padStart(2, "0")
    .toUpperCase();

export function rgbToHex({ r, g, b }: RgbColor): string {
  return `#${channelHex(r)}${channelHex(g)}${channelHex(b)}`;
}

export function rgbToHsl({ r, g, b }: RgbColor): HslColor {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const lightness = (max + min) / 2;
  if (max === min) {
    return { h: 0, s: 0, l: Math.round(lightness * 100) };
  }
  const delta = max - min;
  const saturation =
    lightness > 0.5 ? delta / (2 - max - min) : delta / (max + min);
  let hue: number;
  if (max === rn) hue = (gn - bn) / delta + (gn < bn ? 6 : 0);
  else if (max === gn) hue = (bn - rn) / delta + 2;
  else hue = (rn - gn) / delta + 4;
  return {
    h: Math.round(hue * 60),
    s: Math.round(saturation * 100),
    l: Math.round(lightness * 100),
  };
}

export function formatRgb({ r, g, b }: RgbColor): string {
  return `rgb(${r}, ${g}, ${b})`;
}

export function formatHsl(color: RgbColor): string {
  const { h, s, l } = rgbToHsl(color);
  return `hsl(${h}, ${s}%, ${l}%)`;
}

/**
 * The colour at (x, y), averaged over the square of side `2 * radius + 1`
 * centred on the point and clamped to the image's edges, so a sample at a
 * corner averages fewer pixels instead of reading outside the buffer.
 */
export function sampleArea(
  imageData: ImageData,
  x: number,
  y: number,
  radius: number,
): RgbColor {
  const { width, height, data } = imageData;
  const x0 = Math.max(0, x - radius);
  const x1 = Math.min(width - 1, x + radius);
  const y0 = Math.max(0, y - radius);
  const y1 = Math.min(height - 1, y + radius);
  let r = 0;
  let g = 0;
  let b = 0;
  let count = 0;
  for (let py = y0; py <= y1; py += 1) {
    for (let px = x0; px <= x1; px += 1) {
      const index = (py * width + px) * 4;
      r += data[index] ?? 0;
      g += data[index + 1] ?? 0;
      b += data[index + 2] ?? 0;
      count += 1;
    }
  }
  if (count === 0) return { r: 0, g: 0, b: 0 };
  return {
    r: Math.round(r / count),
    g: Math.round(g / count),
    b: Math.round(b / count),
  };
}

/** One swatch's footprint on the exported strip. */
export const SWATCH_WIDTH = 160;
export const SWATCH_COLOR_HEIGHT = 120;
export const SWATCH_LABEL_HEIGHT = 36;
export const SWATCH_STRIP_HEIGHT = SWATCH_COLOR_HEIGHT + SWATCH_LABEL_HEIGHT;

/**
 * Paint the picked colours as one horizontal strip: a colour block per
 * sample with its HEX value labelled underneath on white, in sampling
 * order. The strip is the export artifact, drawn here so the handler only
 * has to hand it over.
 */
export function renderSwatchStrip(
  colors: readonly RgbColor[],
): HTMLCanvasElement {
  const canvas = createCanvas(
    Math.max(1, colors.length) * SWATCH_WIDTH,
    SWATCH_STRIP_HEIGHT,
  );
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Unable to acquire 2D canvas context.");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.textAlign = "center";
  context.textBaseline = "middle";
  colors.forEach((color, index) => {
    const x = index * SWATCH_WIDTH;
    context.fillStyle = rgbToHex(color);
    context.fillRect(x, 0, SWATCH_WIDTH, SWATCH_COLOR_HEIGHT);
    context.fillStyle = "#1e293b";
    context.font = "600 20px system-ui, sans-serif";
    context.fillText(
      rgbToHex(color),
      x + SWATCH_WIDTH / 2,
      SWATCH_COLOR_HEIGHT + SWATCH_LABEL_HEIGHT / 2,
    );
  });
  return canvas;
}
