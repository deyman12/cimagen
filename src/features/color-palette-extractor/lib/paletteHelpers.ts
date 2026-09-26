import type {
  PaletteColor,
  PaletteSwatch,
  Rgb,
} from "../../../shared/workers/protocol.js";
import type { PaletteSortMode } from "./paletteConstants.js";

/** Worker palette entry after the client assigns a stable id in the result memo. */
export type PaletteSwatchWithId = PaletteSwatch & { id: string };

/** The shaped extraction result consumed by formatters, overlay and UI cards. */
export type PaletteResult = {
  palette: PaletteSwatchWithId[];
  average: PaletteColor;
  sampleCount: number;
};

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function getTimestamp(): number {
  return Math.floor(Date.now() / 1000);
}

export function colorDistance(left: Rgb, right: Rgb): number {
  return Math.sqrt(
    (left.r - right.r) ** 2 + (left.g - right.g) ** 2 + (left.b - right.b) ** 2,
  );
}

export function sortPaletteColors(
  palette: PaletteSwatch[],
  sortMode: PaletteSortMode,
): PaletteSwatch[] {
  const nextPalette = [...palette];

  if (sortMode === "hue") {
    nextPalette.sort(
      (left, right) =>
        left.hsl.h - right.hsl.h || right.percentage - left.percentage,
    );
    return nextPalette;
  }

  if (sortMode === "lightness") {
    nextPalette.sort(
      (left, right) =>
        left.hsl.l - right.hsl.l || right.percentage - left.percentage,
    );
    return nextPalette;
  }

  nextPalette.sort((left, right) => right.percentage - left.percentage);
  return nextPalette;
}

export function createColorId(color: PaletteSwatch, index: number): string {
  return `${color.hex}-${index}`;
}
