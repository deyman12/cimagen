import type { PaletteResult } from "./paletteHelpers.js";

export function buildPaletteHexList(result: PaletteResult | null): string {
  return result ? result.palette.map((color) => color.hex).join("\n") : "";
}

export function buildPaletteCssVariables(
  result: PaletteResult | null,
): string {
  if (!result) {
    return "";
  }

  return result.palette
    .map((color, index) => `--palette-${index + 1}: ${color.hex};`)
    .join("\n");
}

export function buildPaletteJson(
  result: PaletteResult | null,
  imageMeta: { width: number; height: number },
  imageFilename: string,
): string {
  if (!result) {
    return "";
  }

  return JSON.stringify(
    {
      image: {
        filename: imageFilename,
        width: imageMeta.width,
        height: imageMeta.height,
      },
      average: result.average,
      sampleCount: result.sampleCount,
      colors: result.palette,
    },
    null,
    2,
  );
}
