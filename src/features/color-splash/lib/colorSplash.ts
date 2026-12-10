/**
 * Colour splash: keep one colour, greyscale the rest.
 *
 * A pixel keeps its colour when its hue sits within the tolerance of
 * the target colour's hue AND its saturation clears the floor (the
 * floor is what stops near-grey pixels — whose hue is numerically
 * unstable — from leaking colour back in). Everything else collapses
 * to its Rec. 601 luminance. The transform runs per pixel over an
 * ImageData buffer, so the preview and the export share one engine;
 * only the buffer size differs.
 *
 * The target colour can be picked with the colour field or sampled
 * from the image itself; the sampler averages a small patch so one
 * noisy pixel never sets the target.
 */

import {
  createCanvas,
  loadImageElement,
} from "../../../shared/lib/canvasUtils.js";

export interface ColorSplashSettings {
  /** Target colour as `#rrggbb`. */
  targetColor: string;
  /** Hue tolerance in degrees, 0..90 either side of the target hue. */
  hueTolerance: number;
  /** Minimum saturation (0..100 percent) a pixel needs to keep colour. */
  saturationFloor: number;
}

export const DEFAULT_COLOR_SPLASH_SETTINGS: ColorSplashSettings = {
  targetColor: "#dc2626",
  hueTolerance: 24,
  saturationFloor: 15,
};

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export interface HsvColor {
  /** Hue in degrees, 0..360. */
  h: number;
  /** Saturation, 0..1. */
  s: number;
  /** Value, 0..1. */
  v: number;
}

/** Parse `#rgb` / `#rrggbb` into channels; null when not a hex colour. */
export function hexToRgb(hex: string): RgbColor | null {
  const match = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.exec(hex.trim());
  const captured = match?.[1];
  if (!captured) return null;
  const body =
    captured.length === 3
      ? captured
          .split("")
          .map((ch) => ch + ch)
          .join("")
      : captured;
  const value = parseInt(body, 16);
  return { r: (value >> 16) & 255, g: (value >> 8) & 255, b: value & 255 };
}

export function rgbToHex({ r, g, b }: RgbColor): string {
  const channel = (value: number): string =>
    Math.max(0, Math.min(255, Math.round(value)))
      .toString(16)
      .padStart(2, "0");
  return `#${channel(r)}${channel(g)}${channel(b)}`;
}

export function rgbToHsv({ r, g, b }: RgbColor): HsvColor {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const delta = max - min;
  let h = 0;
  if (delta > 0) {
    if (max === rn) h = 60 * (((gn - bn) / delta) % 6);
    else if (max === gn) h = 60 * ((bn - rn) / delta + 2);
    else h = 60 * ((rn - gn) / delta + 4);
  }
  if (h < 0) h += 360;
  return { h, s: max === 0 ? 0 : delta / max, v: max };
}

/** Shortest distance between two hues on the colour wheel, 0..180. */
export function hueDistance(a: number, b: number): number {
  const diff = Math.abs(a - b) % 360;
  return diff > 180 ? 360 - diff : diff;
}

/** Rec. 601 luminance, rounded — the greyscale a rejected pixel becomes. */
export function luminance({ r, g, b }: RgbColor): number {
  return Math.round(0.299 * r + 0.587 * g + 0.114 * b);
}

/** Whether one pixel survives the splash under the current settings. */
export function keepsColor(
  pixel: RgbColor,
  target: HsvColor,
  settings: ColorSplashSettings,
): boolean {
  const hsv = rgbToHsv(pixel);
  return (
    hsv.s * 100 >= settings.saturationFloor &&
    hueDistance(hsv.h, target.h) <= settings.hueTolerance
  );
}

/**
 * Apply the splash to a pixel buffer in place. The buffer is any
 * RGBA quad array, which keeps the function testable without a canvas.
 */
export function applyColorSplash(
  data: Uint8ClampedArray,
  settings: ColorSplashSettings,
): void {
  const targetRgb = hexToRgb(settings.targetColor) ?? { r: 0, g: 0, b: 0 };
  const target = rgbToHsv(targetRgb);
  for (let i = 0; i < data.length; i += 4) {
    const pixel = {
      r: data[i] ?? 0,
      g: data[i + 1] ?? 0,
      b: data[i + 2] ?? 0,
    };
    if (!keepsColor(pixel, target, settings)) {
      const grey = luminance(pixel);
      data[i] = grey;
      data[i + 1] = grey;
      data[i + 2] = grey;
    }
  }
}

/** Average an RGBA patch into one hex colour (the click sampler). */
export function averagePatchColor(data: Uint8ClampedArray): string {
  let r = 0;
  let g = 0;
  let b = 0;
  const count = data.length / 4;
  for (let i = 0; i < data.length; i += 4) {
    r += data[i] ?? 0;
    g += data[i + 1] ?? 0;
    b += data[i + 2] ?? 0;
  }
  if (count === 0) return "#000000";
  return rgbToHex({ r: r / count, g: g / count, b: b / count });
}

/**
 * Sample the source image around a fractional point (0..1 on each
 * axis): a small patch is drawn into a scratch canvas and averaged.
 */
export function sampleImageColor(
  image: HTMLImageElement,
  fractionX: number,
  fractionY: number,
): string {
  const patch = 5;
  const cx = Math.min(
    image.naturalWidth - 1,
    Math.max(0, Math.round(fractionX * image.naturalWidth)),
  );
  const cy = Math.min(
    image.naturalHeight - 1,
    Math.max(0, Math.round(fractionY * image.naturalHeight)),
  );
  const sx = Math.max(0, Math.min(image.naturalWidth - patch, cx - 2));
  const sy = Math.max(0, Math.min(image.naturalHeight - patch, cy - 2));
  const scratch = createCanvas(patch, patch);
  const context = scratch.getContext("2d", { willReadFrequently: true });
  if (!context) return "#000000";
  context.drawImage(image, sx, sy, patch, patch, 0, 0, patch, patch);
  return averagePatchColor(
    context.getImageData(0, 0, patch, patch).data,
  );
}

/**
 * Render the splash into `canvas` at the image's natural size (or the
 * given max width, for the preview). Returns the size rendered.
 */
export async function renderColorSplash(
  canvas: HTMLCanvasElement,
  imageSrc: string,
  settings: ColorSplashSettings,
  maxWidth = Infinity,
): Promise<{ width: number; height: number }> {
  const image = await loadImageElement(imageSrc);
  const scale = Math.min(1, maxWidth / image.naturalWidth);
  const width = Math.max(1, Math.round(image.naturalWidth * scale));
  const height = Math.max(1, Math.round(image.naturalHeight * scale));
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("Unable to acquire 2D canvas context.");
  context.drawImage(image, 0, 0, width, height);
  const imageData = context.getImageData(0, 0, width, height);
  applyColorSplash(imageData.data, settings);
  context.putImageData(imageData, 0, 0);
  return { width, height };
}
