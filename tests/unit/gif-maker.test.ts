// Unit layer for the GIF maker's pure planning: output sizing against
// the long-edge cap, frame-delay clamping, and the cover-crop rectangle.
// Pixel encoding is covered by the browser suite.
import { describe, expect, it } from "vitest";

import {
  clampFrameDelay,
  coverCropRect,
  gifOutputSize,
} from "../../src/features/gif-maker/lib/gifMaker.js";

describe("gifOutputSize", () => {
  it("keeps the frame's own size when the cap is 0 or already met", () => {
    expect(gifOutputSize(128, 128, 0)).toEqual({ width: 128, height: 128 });
    expect(gifOutputSize(400, 300, 480)).toEqual({ width: 400, height: 300 });
  });

  it("scales down so the long edge fits the cap, never up", () => {
    expect(gifOutputSize(1000, 500, 480)).toEqual({ width: 480, height: 240 });
    expect(gifOutputSize(500, 1000, 320)).toEqual({ width: 160, height: 320 });
  });
});

describe("clampFrameDelay", () => {
  it("keeps in-range delays and rounds to whole milliseconds", () => {
    expect(clampFrameDelay(300)).toBe(300);
    expect(clampFrameDelay(250.6)).toBe(251);
  });

  it("clamps to the advertised range and defaults on nonsense", () => {
    expect(clampFrameDelay(1)).toBe(20);
    expect(clampFrameDelay(999_999)).toBe(5000);
    expect(clampFrameDelay(Number.NaN)).toBe(300);
  });
});

describe("coverCropRect", () => {
  it("crops a landscape source on the x axis for a square frame", () => {
    expect(coverCropRect(200, 100, 50, 50)).toEqual({ sx: 50, sy: 0, sw: 100, sh: 100 });
  });

  it("keeps the whole frame when the aspects already match", () => {
    expect(coverCropRect(100, 100, 40, 40)).toEqual({ sx: 0, sy: 0, sw: 100, sh: 100 });
  });
});
