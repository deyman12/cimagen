// Unit layer for the passport photo maker's pure planning: centimetres
// at 300 DPI, the positioned crop rectangle, and how many copies of each
// preset tile onto a 4R sheet. Segmentation and pixels are covered by the
// browser suite.
import { describe, expect, it } from "vitest";

import {
  PASSPORT_SIZES,
  cmToPx,
  cropRectForAspect,
  getPassportSize,
  passportPixels,
  planPrintSheet,
} from "../../src/features/passport-photo-maker/lib/passportPhoto.js";

describe("cmToPx", () => {
  it("converts the pas foto and sheet sizes at 300 DPI", () => {
    expect(cmToPx(2)).toBe(236);
    expect(cmToPx(3)).toBe(354);
    expect(cmToPx(4)).toBe(472);
    expect(cmToPx(6)).toBe(709);
    expect(cmToPx(10)).toBe(1181);
    expect(cmToPx(15)).toBe(1772);
  });
});

describe("passportPixels", () => {
  it("sizes every preset", () => {
    expect(passportPixels(getPassportSize("2x3"))).toEqual({
      width: 236,
      height: 354,
    });
    expect(passportPixels(getPassportSize("3x4"))).toEqual({
      width: 354,
      height: 472,
    });
    expect(passportPixels(getPassportSize("4x6"))).toEqual({
      width: 472,
      height: 709,
    });
    expect(PASSPORT_SIZES.map((size) => size.id)).toEqual(["2x3", "3x4", "4x6"]);
  });
});

describe("cropRectForAspect", () => {
  it("fits the whole height of a square source for a 3:4 crop, centred", () => {
    expect(cropRectForAspect(1000, 1000, 3, 4, 0.5, 0.5)).toEqual({
      x: 125,
      y: 0,
      width: 750,
      height: 1000,
    });
  });

  it("slides across the slack with the offsets", () => {
    expect(cropRectForAspect(1200, 800, 3, 4, 0, 0.5)).toEqual({
      x: 0,
      y: 0,
      width: 600,
      height: 800,
    });
    expect(cropRectForAspect(1200, 800, 3, 4, 1, 0.5)).toEqual({
      x: 600,
      y: 0,
      width: 600,
      height: 800,
    });
  });

  it("clamps offsets outside 0..1", () => {
    expect(cropRectForAspect(1200, 800, 3, 4, 2, 0.5).x).toBe(600);
    expect(cropRectForAspect(1200, 800, 3, 4, -1, 0.5).x).toBe(0);
  });
});

describe("planPrintSheet", () => {
  it("tiles nine 3x4 copies on a 4R sheet", () => {
    const plan = planPrintSheet(354, 472);
    expect(plan.sheetWidth).toBe(1181);
    expect(plan.sheetHeight).toBe(1772);
    expect(plan.cols).toBe(3);
    expect(plan.rows).toBe(3);
    expect(plan.copies).toBe(9);
    expect(plan.originX).toBe(36);
    expect(plan.originY).toBe(154);
  });

  it("tiles sixteen 2x3 copies and four 4x6 copies", () => {
    expect(planPrintSheet(236, 354).copies).toBe(16);
    expect(planPrintSheet(472, 709).copies).toBe(4);
  });
});
