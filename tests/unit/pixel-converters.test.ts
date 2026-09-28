// C2 unit layer: pure color/palette/dithering logic for image-to-pixel.
// The canvas resize/render pipeline is browser-bound and stays with the
// Playwright suite (audits/testing/05 eligibility matrix).
import { describe, expect, it } from "vitest";

import {
  clamp,
  colorDistance,
  hexToRgb,
  rgbToHex,
  resolveBackgroundValue,
} from "../../src/features/image-to-pixel/lib/pixelHelpers.js";
import { parsePaletteInput } from "../../src/features/image-to-pixel/lib/pixelPalettes.js";
import {
  ditherPixels,
  getNearestPaletteColor,
} from "../../src/features/image-to-pixel/lib/pixelDithering.js";
import type {
  PixelColor,
  Rgb,
} from "../../src/features/image-to-pixel/lib/pixelHelpers.js";

const BLACK: Rgb = { r: 0, g: 0, b: 0 };
const WHITE: Rgb = { r: 255, g: 255, b: 255 };

function isInPalette(pixel: PixelColor, palette: Rgb[]): boolean {
  return palette.some(
    (color) => color.r === pixel.r && color.g === pixel.g && color.b === pixel.b,
  );
}

describe("pixelHelpers color math", () => {
  it("clamps to the given bounds", () => {
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(-3, 0, 10)).toBe(0);
    expect(clamp(11, 0, 10)).toBe(10);
  });

  it("expands 3-digit hex and parses 6-digit hex", () => {
    expect(hexToRgb("#f00")).toEqual({ r: 255, g: 0, b: 0 });
    expect(hexToRgb("1a2b3c")).toEqual({ r: 26, g: 43, b: 60 });
  });

  it("rounds, clamps and zero-pads hex channels", () => {
    expect(rgbToHex(12.4, 127.6, 1)).toBe("#0c8001");
    expect(rgbToHex(300, -10, 0)).toBe("#ff0000");
  });

  it("measures euclidean rgb distance", () => {
    expect(colorDistance({ r: 0, g: 0, b: 0 }, { r: 3, g: 4, b: 0 })).toBe(5);
  });

  it("only uses customBackground for the custom background", () => {
    expect(resolveBackgroundValue("custom", "#abcdef")).toBe("#abcdef");
    expect(resolveBackgroundValue("transparent", "#abcdef")).toBe("transparent");
  });
});

describe("parsePaletteInput", () => {
  it("trims, drops blank entries and hex-parses the rest", () => {
    expect(parsePaletteInput([" #f00 ", "", "   ", "#00f"])).toEqual([
      { r: 255, g: 0, b: 0 },
      { r: 0, g: 0, b: 255 },
    ]);
  });

  it("returns an empty list for empty input", () => {
    expect(parsePaletteInput()).toEqual([]);
    expect(parsePaletteInput([])).toEqual([]);
  });
});

describe("getNearestPaletteColor", () => {
  it("picks the closest palette entry", () => {
    expect(getNearestPaletteColor({ r: 250, g: 250, b: 250 }, [BLACK, WHITE])).toEqual({
      ...WHITE,
      a: 255,
    });
    expect(getNearestPaletteColor({ r: 5, g: 5, b: 30 }, [BLACK, WHITE])).toEqual({
      ...BLACK,
      a: 255,
    });
  });

  it("preserves alpha and defaults missing alpha to opaque", () => {
    expect(getNearestPaletteColor({ r: 10, g: 10, b: 10, a: 120 }, [BLACK, WHITE])).toEqual({
      ...BLACK,
      a: 120,
    });
    expect(getNearestPaletteColor({ r: 10, g: 10, b: 10 }, [BLACK, WHITE])).toEqual({
      ...BLACK,
      a: 255,
    });
  });
});

describe("ditherPixels", () => {
  const grays = (count: number): PixelColor[] =>
    Array.from({ length: count }, () => ({ r: 128, g: 128, b: 128, a: 255 }));
  const bw = [BLACK, WHITE];

  for (const mode of ["none", "bayer", "floyd-steinberg", "atkinson"]) {
    it(`only ever emits palette colors (${mode})`, () => {
      const out = ditherPixels(grays(4), 2, 2, bw, mode);
      expect(out).toHaveLength(4);
      out.forEach((pixel) => expect(isInPalette(pixel, bw)).toBe(true));
    });
  }

  it("maps a single dark pixel to the same nearest color in every mode", () => {
    const single: PixelColor[] = [{ r: 10, g: 10, b: 10, a: 255 }];
    for (const mode of ["none", "bayer", "floyd-steinberg", "atkinson"]) {
      expect(ditherPixels(single, 1, 1, bw, mode).map((p) => p.r)).toEqual([0]);
    }
  });

  it("produces the exact error-diffusion pattern for 2x2 mid-gray floyd-steinberg", () => {
    // All arithmetic is on dyadic rationals, so the pattern is exact.
    // 128 sits one step closer to white than black, so (0,0) seeds white and
    // its negative error pulls the two adjacent cells to black; the combined
    // positive error pushes (1,1) back to white.
    const out = ditherPixels(grays(4), 2, 2, bw, "floyd-steinberg");
    expect(out.map((p) => p.r)).toEqual([255, 0, 0, 255]);
  });

  it("is deterministic across repeated runs", () => {
    const first = ditherPixels(grays(9), 3, 3, bw, "bayer");
    const second = ditherPixels(grays(9), 3, 3, bw, "bayer");
    expect(second).toEqual(first);
  });
});
