// Unit layer for the screenshot beautifier's pure layout: the output size
// formula (padding on every side, then the export scale) and the shadow
// metrics a strength slider maps to. Pixel work is covered by the browser
// suite.
import { describe, expect, it } from "vitest";

import {
  BACKDROP_GRADIENTS,
  beautifiedSize,
  getBackdropGradient,
  shadowMetrics,
} from "../../src/features/screenshot-beautifier/lib/screenshotRenderer.js";

describe("beautifiedSize", () => {
  it("adds the padding on every side at 1x", () => {
    expect(
      beautifiedSize(128, 128, { padding: 80, scale: 1 }),
    ).toEqual({ width: 288, height: 288 });
    expect(
      beautifiedSize(800, 600, { padding: 0, scale: 1 }),
    ).toEqual({ width: 800, height: 600 });
  });

  it("multiplies the padded size at 2x", () => {
    expect(
      beautifiedSize(128, 128, { padding: 80, scale: 2 }),
    ).toEqual({ width: 576, height: 576 });
  });

  it("fits the preview with a fractional scale", () => {
    expect(
      beautifiedSize(1000, 500, { padding: 100, scale: 0.5 }),
    ).toEqual({ width: 600, height: 350 });
  });
});

describe("shadowMetrics", () => {
  it("is softest at zero and strongest at 100", () => {
    expect(shadowMetrics(0)).toEqual({ blur: 0, offsetY: 0, alpha: 0.1 });
    expect(shadowMetrics(100)).toEqual({ blur: 80, offsetY: 30, alpha: 0.4 });
  });

  it("clamps strengths outside the slider range", () => {
    expect(shadowMetrics(140)).toEqual(shadowMetrics(100));
    expect(shadowMetrics(-5)).toEqual(shadowMetrics(0));
  });
});

describe("getBackdropGradient", () => {
  it("resolves every preset by id", () => {
    for (const preset of BACKDROP_GRADIENTS) {
      expect(getBackdropGradient(preset.id)).toBe(preset);
    }
  });

  it("falls back to the first preset for an unknown id", () => {
    expect(getBackdropGradient("nope")).toBe(BACKDROP_GRADIENTS[0]);
  });
});
