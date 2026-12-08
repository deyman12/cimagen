// Unit layer for the redact brush's pure geometry: drag points become a
// normalized, clamped rectangle in any drag direction, and sub-click
// drags are rejected. Pixel work itself is covered by the browser suite.
import { describe, expect, it } from "vitest";

import {
  isUsableRegion,
  regionFromPoints,
} from "../../src/features/redact-brush/lib/redactRenderer.js";

describe("regionFromPoints", () => {
  it("builds the rectangle spanned by a down-right drag", () => {
    expect(regionFromPoints(0.125, 0.25, 0.5, 0.75)).toEqual({
      x: 0.125,
      y: 0.25,
      width: 0.375,
      height: 0.5,
    });
  });

  it("normalizes an up-left drag to the same rectangle", () => {
    expect(regionFromPoints(0.5, 0.75, 0.125, 0.25)).toEqual(
      regionFromPoints(0.125, 0.25, 0.5, 0.75),
    );
  });

  it("clamps points outside the image to its edges", () => {
    const rect = regionFromPoints(-0.25, 0.5, 1.4, 0.75);
    expect(rect.x).toBe(0);
    expect(rect.x + rect.width).toBe(1);
    expect(rect.y).toBe(0.5);
    expect(rect.height).toBe(0.25);
  });
});

describe("isUsableRegion", () => {
  it("accepts a real drag and rejects a click", () => {
    expect(isUsableRegion({ width: 0.2, height: 0.2 })).toBe(true);
    expect(isUsableRegion({ width: 0.002, height: 0.2 })).toBe(false);
    expect(isUsableRegion({ width: 0.2, height: 0 })).toBe(false);
  });
});
