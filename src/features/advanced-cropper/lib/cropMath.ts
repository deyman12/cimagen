import {
  OFFSET_SYNC_EPSILON,
  PINCH_ZOOM_DIVISOR,
  PINCH_ZOOM_MAX_DELTA,
  PREVIEW_MAX_HEIGHT,
  PREVIEW_MAX_WIDTH,
  ZOOM_MAX,
  ZOOM_MIN,
} from "./cropConstants.js";
import type { CropShape } from "./cropConstants.js";

/** Plain 2D point (canvas-space, in pixels). */
export interface Point {
  x: number;
  y: number;
}

/** Axis-aligned rectangle used for viewports / crop bounds. */
export interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Normalised drag delta expressed as a fraction of the viewport. */
export interface OffsetDelta {
  offsetX: number;
  offsetY: number;
}

/** Maximum allowed offset per axis (fraction of the viewport). */
export interface OffsetLimits {
  offsetX: number;
  offsetY: number;
}

/** Image metrics after scaling/rotation for a given viewport. */
export interface ViewportImageMetrics {
  drawWidth: number;
  drawHeight: number;
  boundWidth: number;
  boundHeight: number;
}

/** Result of clamping an offset delta against the metrics. */
export interface ClampedOffsets extends OffsetDelta {
  offsetLimits: OffsetLimits;
}

export interface PreviewDimensions {
  width: number;
  height: number;
}

/** Transform + mask options shared by the renderer and geometry helpers. */
export interface CropTransformOptions {
  shape?: CropShape;
  zoom?: number;
  rotation?: number;
  offsetX?: number;
  offsetY?: number;
  flipX?: boolean;
  flipY?: boolean;
  polygonSides?: number;
  showGrid?: boolean;
  showSafeArea?: boolean;
  aspectRatio?: number | null;
}

/** Minimal structural shape satisfied by both DOM TouchList and React.TouchList. */
export interface DistanceTouch {
  clientX: number;
  clientY: number;
}
export interface TouchListLike {
  length: number;
  [index: number]: DistanceTouch;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function clampZoom(value: number): number {
  return clamp(value, ZOOM_MIN, ZOOM_MAX);
}

export function isNearlyEqual(
  a: number,
  b: number,
  epsilon = OFFSET_SYNC_EPSILON,
): boolean {
  return Math.abs(a - b) <= epsilon;
}

export function getOutputAspectRatio(ratio: number | null | undefined): number {
  return ratio || 1;
}

export function getPreviewDimensions(
  aspectRatio: number | null | undefined,
  bounds: { width?: number; height?: number } = {},
): PreviewDimensions {
  const maxWidth = Math.max(320, Math.floor(bounds.width || PREVIEW_MAX_WIDTH));
  const maxHeight = Math.max(
    260,
    Math.floor(bounds.height || PREVIEW_MAX_HEIGHT),
  );
  const safeRatio = getOutputAspectRatio(aspectRatio);

  let width = maxWidth;
  let height = width / safeRatio;

  if (height > maxHeight) {
    height = maxHeight;
    width = height * safeRatio;
  }

  return {
    width: Math.max(120, Math.round(width)),
    height: Math.max(120, Math.round(height)),
  };
}

export function normalizeOffsetDelta(
  deltaX: number,
  deltaY: number,
  rect: CropRect | DOMRect | null | undefined,
): OffsetDelta {
  if (!rect?.width || !rect?.height) {
    return { offsetX: 0, offsetY: 0 };
  }

  return {
    offsetX: deltaX / rect.width,
    offsetY: deltaY / rect.height,
  };
}

export function getRotatedBounds(
  width: number,
  height: number,
  rotation = 0,
): { width: number; height: number } {
  const radians = (rotation * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);

  return {
    width: Math.abs(width * cos) + Math.abs(height * sin),
    height: Math.abs(width * sin) + Math.abs(height * cos),
  };
}

export function getViewportImageMetrics(
  sourceWidth: number,
  sourceHeight: number,
  viewportRect: CropRect,
  options: CropTransformOptions = {},
): ViewportImageMetrics {
  const scaleMode = options.shape === "full" ? Math.min : Math.max;
  const aspectScale = scaleMode(
    viewportRect.width / sourceWidth,
    viewportRect.height / sourceHeight,
  );
  const drawWidth = sourceWidth * aspectScale * (options.zoom || 1);
  const drawHeight = sourceHeight * aspectScale * (options.zoom || 1);
  const rotated = getRotatedBounds(
    drawWidth,
    drawHeight,
    options.rotation || 0,
  );

  return {
    drawWidth,
    drawHeight,
    boundWidth: rotated.width,
    boundHeight: rotated.height,
  };
}

export function getOffsetLimits(
  metrics: ViewportImageMetrics,
  viewportRect: CropRect,
): OffsetLimits {
  return {
    offsetX: Math.max(
      0,
      (metrics.boundWidth - viewportRect.width) / (2 * viewportRect.width),
    ),
    offsetY: Math.max(
      0,
      (metrics.boundHeight - viewportRect.height) / (2 * viewportRect.height),
    ),
  };
}

export function clampOffsets(
  offsetX: number,
  offsetY: number,
  metrics: ViewportImageMetrics,
  viewportRect: CropRect,
): ClampedOffsets {
  const limits = getOffsetLimits(metrics, viewportRect);

  return {
    offsetX: clamp(offsetX, -limits.offsetX, limits.offsetX),
    offsetY: clamp(offsetY, -limits.offsetY, limits.offsetY),
    offsetLimits: limits,
  };
}

export function getTouchDistance(
  touches: TouchListLike | null | undefined,
): number {
  if (!touches || touches.length < 2) {
    return 0;
  }

  // NOTE: indices 0/1 always exist once length >= 2; guard keeps the reads
  // noUncheckedIndexedAccess-safe without changing behavior.
  const first = touches[0];
  const second = touches[1];
  if (!first || !second) {
    return 0;
  }

  const deltaX = first.clientX - second.clientX;
  const deltaY = first.clientY - second.clientY;
  return Math.hypot(deltaX, deltaY);
}

export function getPinchZoomDelta(distanceDelta: number): number {
  return clamp(
    distanceDelta / PINCH_ZOOM_DIVISOR,
    -PINCH_ZOOM_MAX_DELTA,
    PINCH_ZOOM_MAX_DELTA,
  );
}
