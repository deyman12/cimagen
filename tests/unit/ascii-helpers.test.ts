// C2 unit layer: deterministic helper core for image-to-ascii.
// Boundary note (Phase 6 wording): pixel->charset conversion requires canvas
// rendering (createCanvas/getImageData via asciiRenderer), so `imageToAscii`,
// `getBrightnessOfChar` and `sortCharsetByBrightness` stay covered by the
// Playwright browser suite; only the pure option/charset helpers live here.
import { describe, expect, it } from "vitest";

import {
  clamp,
  getCharsetString,
  getTextColorForBackground,
  normalizeScale,
  resolveBackgroundValue,
} from "../../src/features/image-to-ascii/lib/asciiHelpers.js";
import { getCharsetFromPreset } from "../../src/features/image-to-ascii/lib/asciiCharacterSets.js";
import { DEFAULT_SORTED_CHARSET } from "../../src/features/image-to-ascii/lib/asciiConstants.js";

describe("normalizeScale", () => {
  it("expands a scalar to both axes", () => {
    expect(normalizeScale(2)).toEqual([2, 2]);
  });

  it("passes an explicit pair through", () => {
    expect(normalizeScale([3, 4])).toEqual([3, 4]);
  });

  it("falls back to 1 for zero/missing components (0 || 1 semantics)", () => {
    expect(normalizeScale([0])).toEqual([1, 1]);
    expect(normalizeScale([0, 5])).toEqual([1, 5]);
  });

  it("defaults to identity without a value", () => {
    expect(normalizeScale(null)).toEqual([1, 1]);
    expect(normalizeScale(undefined)).toEqual([1, 1]);
  });
});

describe("getTextColorForBackground", () => {
  it("uses the dark preset for transparent backgrounds", () => {
    expect(getTextColorForBackground("transparent")).toBe("#0f172a");
  });

  it("switches on the 150-luminance boundary", () => {
    // 0x97 = 151 -> luminance 151 (> 150); 0x96 = 150 is not > 150.
    expect(getTextColorForBackground("#979797")).toBe("#0f172a");
    expect(getTextColorForBackground("#969696")).toBe("#f8fafc");
    expect(getTextColorForBackground("#ffffff")).toBe("#0f172a");
    expect(getTextColorForBackground("#000000")).toBe("#f8fafc");
  });
});

describe("getCharsetString", () => {
  it("joins array charsets and passes strings through", () => {
    expect(getCharsetString(["a", "b", "c"], "F")).toBe("abc");
    expect(getCharsetString("xyz", "F")).toBe("xyz");
  });

  it("falls back for falsy charsets", () => {
    expect(getCharsetString(null, "F")).toBe("F");
    expect(getCharsetString("", "F")).toBe("F");
    expect(getCharsetString(undefined, "F")).toBe("F");
  });
});

describe("getCharsetFromPreset", () => {
  it("returns the preset charset", () => {
    expect(getCharsetFromPreset("classic")).toBe(" .:-=+*#%@");
    expect(getCharsetFromPreset("sorted")).toBe(DEFAULT_SORTED_CHARSET);
  });

  it("falls back to the default ramp for unknown presets", () => {
    expect(getCharsetFromPreset("nope")).toBe(DEFAULT_SORTED_CHARSET);
  });
});

describe("misc helpers", () => {
  it("clamps to bounds", () => {
    expect(clamp(12, 0, 10)).toBe(10);
    expect(clamp(-1, 0, 10)).toBe(0);
  });

  it("only honors customBackground for the custom choice", () => {
    expect(resolveBackgroundValue("custom", "#abcdef")).toBe("#abcdef");
    expect(resolveBackgroundValue("#111318", "#abcdef")).toBe("#111318");
  });
});
