// Unit layer for the before/after combiner's pure planning: the shared
// cell derived from the before image, the canvas size per layout, the
// cover-crop rectangle and the split divider position. Pixel work is
// covered by the browser suite.
import { describe, expect, it } from "vitest";

import {
  combineCell,
  combineSize,
  coverCrop,
  dividerX,
} from "../../src/features/before-after-combiner/lib/beforeAfterRenderer.js";

describe("combineCell", () => {
  it("keeps the before image's shape under the cap", () => {
    expect(combineCell(128, 128)).toEqual({ width: 128, height: 128 });
    expect(combineCell(800, 600)).toEqual({ width: 800, height: 600 });
  });

  it("caps a wide source at 1600px and scales the height with it", () => {
    expect(combineCell(3200, 1600)).toEqual({ width: 1600, height: 800 });
  });
});

describe("combineSize", () => {
  it("places two cells side by side with the gap around and between", () => {
    // Cell 128 x 128, gap 16: 2 cells + 3 gaps wide, 1 cell + 2 gaps tall.
    expect(combineSize(128, 128, { mode: "side-by-side", gap: 16 })).toEqual({
      width: 304,
      height: 160,
    });
  });

  it("stacks the cells the other way", () => {
    expect(combineSize(128, 128, { mode: "stacked", gap: 16 })).toEqual({
      width: 160,
      height: 304,
    });
  });

  it("is exactly one cell in split view, whatever the gap", () => {
    expect(combineSize(128, 128, { mode: "split", gap: 16 })).toEqual({
      width: 128,
      height: 128,
    });
    expect(combineSize(128, 128, { mode: "split", gap: 0 })).toEqual({
      width: 128,
      height: 128,
    });
  });
});

describe("coverCrop", () => {
  it("crops a landscape source on the x axis for a square cell", () => {
    expect(coverCrop(200, 100, 50, 50)).toEqual({ sx: 50, sy: 0, sw: 100, sh: 100 });
  });

  it("keeps the whole frame when the aspects already match", () => {
    expect(coverCrop(100, 100, 40, 40)).toEqual({ sx: 0, sy: 0, sw: 100, sh: 100 });
  });
});

describe("dividerX", () => {
  it("maps the percentage onto the cell width", () => {
    expect(dividerX(200, 50)).toBe(100);
    expect(dividerX(200, 25)).toBe(50);
    expect(dividerX(200, 0)).toBe(0);
    expect(dividerX(200, 100)).toBe(200);
  });

  it("clamps percentages outside the slider range", () => {
    expect(dividerX(200, 130)).toBe(200);
    expect(dividerX(200, -10)).toBe(0);
  });
});
