import { describe, expect, it } from "vitest";
import {
  clamp,
  clampOffsets,
  clampZoom,
  getOffsetLimits,
  getOutputAspectRatio,
  getPinchZoomDelta,
  getPreviewDimensions,
  getRotatedBounds,
  getTouchDistance,
  getViewportImageMetrics,
  isNearlyEqual,
  normalizeOffsetDelta,
} from "../../src/features/advanced-cropper/lib/cropMath.js";
import {
  PINCH_ZOOM_MAX_DELTA,
  PREVIEW_MAX_HEIGHT,
  PREVIEW_MAX_WIDTH,
  ZOOM_MAX,
  ZOOM_MIN,
} from "../../src/features/advanced-cropper/lib/cropConstants.js";

// C2: cropMath is pure geometry — no canvas, no DOM. These assert the
// mathematical invariants the cropper relies on, not rendering.
describe("crop math (pure)", () => {
  it("clamps to the inclusive range", () => {
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(-3, 0, 10)).toBe(0);
    expect(clamp(11, 0, 10)).toBe(10);
  });

  it("clamps zoom within configured bounds", () => {
    expect(clampZoom(0)).toBe(ZOOM_MIN);
    expect(clampZoom(999)).toBe(ZOOM_MAX);
    expect(clampZoom(1)).toBe(1);
  });

  it("treats floats within epsilon as equal", () => {
    expect(isNearlyEqual(1, 1.0000001)).toBe(true);
    expect(isNearlyEqual(1, 1.5)).toBe(false);
  });

  it("falls back to a 1:1 output aspect ratio", () => {
    expect(getOutputAspectRatio(null)).toBe(1);
    expect(getOutputAspectRatio(undefined)).toBe(1);
    expect(getOutputAspectRatio(0)).toBe(1); // 0 is falsy -> 1
    expect(getOutputAspectRatio(1.5)).toBe(1.5);
  });

  it("fits preview dimensions inside the max box preserving aspect ratio", () => {
    const wide = getPreviewDimensions(2, { width: PREVIEW_MAX_WIDTH, height: PREVIEW_MAX_HEIGHT });
    expect(wide.width).toBeLessThanOrEqual(PREVIEW_MAX_WIDTH);
    expect(wide.height).toBeLessThanOrEqual(PREVIEW_MAX_HEIGHT);
    expect(wide.width / wide.height).toBeCloseTo(2, 1);
  });

  it("never returns non-positive preview dimensions", () => {
    const tiny = getPreviewDimensions(null, { width: 1, height: 1 });
    expect(tiny.width).toBeGreaterThanOrEqual(120);
    expect(tiny.height).toBeGreaterThanOrEqual(120);
  });

  it("normalizes a drag delta against the viewport rect", () => {
    expect(normalizeOffsetDelta(100, 50, { x: 0, y: 0, width: 200, height: 100 })).toEqual({
      offsetX: 0.5,
      offsetY: 0.5,
    });
    // Degenerate rect guards to zero.
    expect(normalizeOffsetDelta(100, 50, null)).toEqual({ offsetX: 0, offsetY: 0 });
    expect(normalizeOffsetDelta(100, 50, { x: 0, y: 0, width: 0, height: 0 })).toEqual({
      offsetX: 0,
      offsetY: 0,
    });
  });

  it("grows bounds by 90-degree rotation (swap) and preserves them at 0/180", () => {
    const straight = getRotatedBounds(200, 100, 0);
    expect(straight.width).toBeCloseTo(200);
    expect(straight.height).toBeCloseTo(100);

    const quarter = getRotatedBounds(200, 100, 90);
    expect(quarter.width).toBeCloseTo(100);
    expect(quarter.height).toBeCloseTo(200);
  });

  it("scales draw size linearly with zoom", () => {
    const viewport = { x: 0, y: 0, width: 100, height: 100 };
    const base = getViewportImageMetrics(200, 200, viewport, { zoom: 1 });
    const doubled = getViewportImageMetrics(200, 200, viewport, { zoom: 2 });
    expect(doubled.drawWidth).toBeCloseTo(base.drawWidth * 2);
    expect(doubled.drawHeight).toBeCloseTo(base.drawHeight * 2);
  });

  it("keeps the whole image visible in 'full' shape and fills in others", () => {
    const viewport = { x: 0, y: 0, width: 100, height: 100 };
    const full = getViewportImageMetrics(200, 100, viewport, { shape: "full" });
    const cover = getViewportImageMetrics(200, 100, viewport, { shape: "circle" });
    // "full" uses min-scale (letterbox), other shapes use max-scale (cover).
    expect(full.drawWidth).toBeLessThanOrEqual(cover.drawWidth);
  });

  it("offset limits are zero when the image already covers the viewport", () => {
    const viewport = { x: 0, y: 0, width: 100, height: 100 };
    const metrics = getViewportImageMetrics(100, 100, viewport, { zoom: 1 });
    const limits = getOffsetLimits(metrics, viewport);
    expect(limits.offsetX).toBe(0);
    expect(limits.offsetY).toBe(0);
  });

  it("clamps offsets inside the computed limits and echoes them back", () => {
    const viewport = { x: 0, y: 0, width: 100, height: 100 };
    const metrics = getViewportImageMetrics(400, 400, viewport, { zoom: 1 });
    const result = clampOffsets(999, -999, metrics, viewport);
    expect(result.offsetX).toBe(result.offsetLimits.offsetX);
    expect(result.offsetY).toBe(-result.offsetLimits.offsetY);
    expect(result.offsetX).toBeGreaterThanOrEqual(0);
  });

  it("returns zero touch distance for fewer than two touches", () => {
    expect(getTouchDistance(null)).toBe(0);
    expect(getTouchDistance({ length: 1, 0: { clientX: 0, clientY: 0 } })).toBe(0);
  });

  it("computes Euclidean touch distance", () => {
    const touches = {
      length: 2,
      0: { clientX: 0, clientY: 0 },
      1: { clientX: 3, clientY: 4 },
    };
    expect(getTouchDistance(touches)).toBe(5);
  });

  it("clamps pinch zoom delta to the configured maximum", () => {
    expect(getPinchZoomDelta(0)).toBe(0);
    expect(getPinchZoomDelta(1_000_000)).toBe(PINCH_ZOOM_MAX_DELTA);
    expect(getPinchZoomDelta(-1_000_000)).toBe(-PINCH_ZOOM_MAX_DELTA);
  });
});
