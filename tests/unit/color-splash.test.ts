// Unit layer for the colour splash's pure transform: hex parsing, hue
// geometry, the keep/grey decision and the buffer pass. Canvas work is
// covered by the browser suite.
import { describe, expect, it } from "vitest";

import {
  DEFAULT_COLOR_SPLASH_SETTINGS,
  applyColorSplash,
  averagePatchColor,
  hexToRgb,
  hueDistance,
  keepsColor,
  luminance,
  rgbToHex,
  rgbToHsv,
} from "../../src/features/color-splash/lib/colorSplash.js";

describe("hexToRgb / rgbToHex", () => {
  it("parses long and short hex and round-trips", () => {
    expect(hexToRgb("#dc2626")).toEqual({ r: 220, g: 38, b: 38 });
    expect(hexToRgb("#fff")).toEqual({ r: 255, g: 255, b: 255 });
    expect(rgbToHex({ r: 220, g: 38, b: 38 })).toBe("#dc2626");
  });

  it("rejects non-hex input", () => {
    expect(hexToRgb("red")).toBeNull();
    expect(hexToRgb("#12345")).toBeNull();
  });
});

describe("rgbToHsv / hueDistance", () => {
  it("places the primaries on the wheel", () => {
    expect(rgbToHsv({ r: 255, g: 0, b: 0 }).h).toBe(0);
    expect(rgbToHsv({ r: 0, g: 255, b: 0 }).h).toBe(120);
    expect(rgbToHsv({ r: 0, g: 0, b: 255 }).h).toBe(240);
  });

  it("wraps distance across 0 degrees", () => {
    expect(hueDistance(350, 10)).toBe(20);
    expect(hueDistance(0, 180)).toBe(180);
  });
});

describe("keepsColor", () => {
  const target = rgbToHsv({ r: 220, g: 38, b: 38 });

  it("keeps a saturated red under the defaults", () => {
    expect(
      keepsColor({ r: 220, g: 38, b: 38 }, target, DEFAULT_COLOR_SPLASH_SETTINGS),
    ).toBe(true);
  });

  it("rejects a saturated blue", () => {
    expect(
      keepsColor({ r: 37, g: 99, b: 235 }, target, DEFAULT_COLOR_SPLASH_SETTINGS),
    ).toBe(false);
  });

  it("rejects a pale red below the saturation floor", () => {
    // (240, 220, 220): hue 0 but saturation ~0.08, under the 15% floor.
    expect(
      keepsColor({ r: 240, g: 220, b: 220 }, target, DEFAULT_COLOR_SPLASH_SETTINGS),
    ).toBe(false);
  });
});

describe("applyColorSplash", () => {
  it("keeps the target and greys the rest at Rec. 601 luminance", () => {
    const data = new Uint8ClampedArray([
      220, 38, 38, 255, // red: kept
      37, 99, 235, 255, // blue: greyed
    ]);
    applyColorSplash(data, DEFAULT_COLOR_SPLASH_SETTINGS);
    expect(Array.from(data.slice(0, 4))).toEqual([220, 38, 38, 255]);
    const grey = luminance({ r: 37, g: 99, b: 235 });
    expect(Array.from(data.slice(4, 8))).toEqual([grey, grey, grey, 255]);
  });
});

describe("averagePatchColor", () => {
  it("averages the patch into one hex colour", () => {
    const data = new Uint8ClampedArray([
      200, 0, 0, 255,
      220, 0, 0, 255,
    ]);
    expect(averagePatchColor(data)).toBe("#d20000");
  });
});
