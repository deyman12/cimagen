// Pixel-grid indices below are always within [0, width*height); `!` is used only
// to satisfy noUncheckedIndexedAccess and does not change the dithering math.
import type { PixelColor, Rgb } from "./pixelHelpers.js";
import { clamp, colorDistance } from "./pixelHelpers.js";

export function getNearestPaletteColor(
  pixel: PixelColor,
  palette: Rgb[],
): PixelColor {
  let nearest = palette[0]!; // NOTE: palette is non-empty for all callers
  let nearestDistance = Number.POSITIVE_INFINITY;

  palette.forEach((color) => {
    const distance = colorDistance(pixel, color);
    if (distance < nearestDistance) {
      nearest = color;
      nearestDistance = distance;
    }
  });

  return {
    ...nearest,
    a: pixel.a ?? 255,
  };
}

function createBayerMap(): number[][] {
  return [
    [0, 8, 2, 10],
    [12, 4, 14, 6],
    [3, 11, 1, 9],
    [15, 7, 13, 5],
  ];
}

export function ditherPixels(
  pixels: PixelColor[],
  width: number,
  height: number,
  palette: Rgb[],
  dithering: string,
): PixelColor[] {
  if (dithering === "none") {
    return pixels.map((pixel) => getNearestPaletteColor(pixel, palette));
  }

  const working = pixels.map((pixel) => ({ ...pixel }));
  const output = new Array<PixelColor>(pixels.length);

  if (dithering === "bayer") {
    const matrix = createBayerMap();
    const matrixSize = matrix.length;

    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const index = y * width + x;
        const threshold = (matrix[y % matrixSize]![x % matrixSize]! - 7.5) * 4;
        const source = working[index]!;
        const adjusted: PixelColor = {
          r: clamp(source.r + threshold, 0, 255),
          g: clamp(source.g + threshold, 0, 255),
          b: clamp(source.b + threshold, 0, 255),
          a: source.a,
        };
        output[index] = getNearestPaletteColor(adjusted, palette);
      }
    }

    return output;
  }

  const distribute = (
    x: number,
    y: number,
    error: Rgb,
    factor: number,
  ): void => {
    if (x < 0 || x >= width || y < 0 || y >= height) {
      return;
    }

    const index = y * width + x;
    const target = working[index]!;
    target.r = clamp(target.r + error.r * factor, 0, 255);
    target.g = clamp(target.g + error.g * factor, 0, 255);
    target.b = clamp(target.b + error.b * factor, 0, 255);
  };

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = y * width + x;
      const current = working[index]!;
      const nearest = getNearestPaletteColor(current, palette);
      output[index] = nearest;

      const error: Rgb = {
        r: current.r - nearest.r,
        g: current.g - nearest.g,
        b: current.b - nearest.b,
      };

      if (dithering === "floyd-steinberg") {
        distribute(x + 1, y, error, 7 / 16);
        distribute(x - 1, y + 1, error, 3 / 16);
        distribute(x, y + 1, error, 5 / 16);
        distribute(x + 1, y + 1, error, 1 / 16);
      }

      if (dithering === "atkinson") {
        distribute(x + 1, y, error, 1 / 8);
        distribute(x + 2, y, error, 1 / 8);
        distribute(x - 1, y + 1, error, 1 / 8);
        distribute(x, y + 1, error, 1 / 8);
        distribute(x + 1, y + 1, error, 1 / 8);
        distribute(x, y + 2, error, 1 / 8);
      }
    }
  }

  return output;
}
