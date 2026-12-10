// Unit layer for the photo filters' pure transforms: each preset's
// known output on a measured pixel, the intensity blend, and the
// buffer pass. Canvas work is covered by the browser suite.
import { describe, expect, it } from "vitest";

import {
  PHOTO_FILTER_PRESETS,
  applyPhotoFilter,
  filterPixel,
  getPhotoFilterPreset,
  presetPixel,
} from "../../src/features/photo-filters/lib/photoFilters.js";

describe("PHOTO_FILTER_PRESETS", () => {
  it("ships the six curated looks and resolves unknown ids to the first", () => {
    expect(PHOTO_FILTER_PRESETS.map((preset) => preset.id)).toEqual([
      "sepia",
      "noir",
      "vintage",
      "fade",
      "warm",
      "cool",
    ]);
    expect(getPhotoFilterPreset("nope").id).toBe("sepia");
    expect(getPhotoFilterPreset("warm").label).toBe("Warm");
  });
});

describe("presetPixel", () => {
  it("sepia applies the standard matrix", () => {
    // 0.393*220+0.769*38+0.189*38 = 122.8 -> 123, etc.
    expect(presetPixel("sepia", 220, 38, 38)).toEqual([123, 109, 85]);
  });

  it("noir is a contrast-curved grey: all channels equal", () => {
    const [r, g, b] = presetPixel("noir", 220, 38, 38);
    expect(r).toBe(g);
    expect(g).toBe(b);
    // Luminance 92 through 128 + (92 - 128) * 1.25 = 83.
    expect(r).toBe(83);
    expect(presetPixel("noir", 37, 99, 235)).toEqual([88, 88, 88]);
  });

  it("warm raises red and lowers blue; cool does the opposite", () => {
    const [wr, , wb] = presetPixel("warm", 100, 100, 100);
    expect(wr).toBeGreaterThan(100);
    expect(wb).toBeLessThan(100);
    const [cr, , cb] = presetPixel("cool", 100, 100, 100);
    expect(cr).toBeLessThan(100);
    expect(cb).toBeGreaterThan(100);
  });

  it("fade lifts blacks and pulls whites inside the range", () => {
    const [br] = presetPixel("fade", 0, 0, 0);
    expect(br).toBe(26);
    const [wr] = presetPixel("fade", 255, 255, 255);
    expect(wr).toBeLessThan(255);
    expect(wr).toBe(230);
  });
});

describe("filterPixel intensity", () => {
  it("is the identity at 0 and the full preset at 100", () => {
    expect(filterPixel("sepia", 220, 38, 38, 0)).toEqual([220, 38, 38]);
    expect(filterPixel("sepia", 220, 38, 38, 100)).toEqual(
      presetPixel("sepia", 220, 38, 38),
    );
  });

  it("lands halfway at 50", () => {
    const [r] = filterPixel("noir", 220, 38, 38, 50);
    // (220 + 83) / 2 = 151.5 -> 152.
    expect(r).toBe(152);
  });
});

describe("applyPhotoFilter", () => {
  it("transforms a buffer in place and leaves alpha alone", () => {
    const data = new Uint8ClampedArray([220, 38, 38, 255]);
    applyPhotoFilter(data, { presetId: "noir", intensity: 100 });
    expect(Array.from(data)).toEqual([83, 83, 83, 255]);
  });
});
