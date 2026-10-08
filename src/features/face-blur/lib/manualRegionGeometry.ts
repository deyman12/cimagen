/**
 * QR-1 manual blur regions — pure geometry.
 *
 * A region is the same normalized box the detector already produces
 * (`x`/`y`/`width`/`height` in 0..1 canvas coordinates), so every existing
 * blur method applies to a hand-drawn box unchanged: `applyFaceBlurToCanvas`
 * reads only these four fields. This module owns the arithmetic the DOM-%
 * overlay needs and that a browser-free unit test can pin: clamped move and
 * corner-resize, the default box an "Add" tap drops, and suppressing a stale
 * detector guess where the user has already placed a manual region.
 *
 * Kept pure (no canvas, no DOM) because the Vitest env is `node`: the pixel
 * work lives in the browser leg, the math lives here.
 */
import { clamp } from "./faceBlurHelpers.js";

/** A box the user placed or corrected, in the same 0..1 space as detections. */
export interface ManualRegion {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Anything with the four region fields — a detection or a manual box. */
type Rect = Pick<ManualRegion, "x" | "y" | "width" | "height">;

function rectIntersectionOverUnion(left: Rect, right: Rect): number {
  const x1 = Math.max(left.x, right.x);
  const y1 = Math.max(left.y, right.y);
  const x2 = Math.min(left.x + left.width, right.x + right.width);
  const y2 = Math.min(left.y + left.height, right.y + right.height);
  const intersection =
    Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  const union =
    left.width * left.height + right.width * right.height - intersection;

  return union > 0 ? intersection / union : 0;
}

/** Below this a region is a dot the drag handle cannot be grabbed again. */
export const MIN_REGION_EDGE = 0.02;

/** The box an "Add blur area" tap starts from: a centred portrait-ish frame. */
const DEFAULT_WIDTH = 0.22;
const DEFAULT_HEIGHT = 0.28;

/**
 * A manual region that overlaps a detection this much is treated as covering
 * it: the detector's automatic box is dropped so it does not reappear as a
 * second, misplaced guess on top of the one the user just drew.
 */
export const DETECTION_SUPPRESSION_IOU = 0.30;

let manualRegionCounter = 0;

/** Unique-per-session id for a hand-added region. */
export function nextManualRegionId(): string {
  manualRegionCounter += 1;
  return `manual-${manualRegionCounter}`;
}

export function createDefaultManualRegion(id: string, index = 0): ManualRegion {
  // Cascade so a second "Add" is not invisible underneath the first.
  const offset = Math.min(index * 0.05, 0.4);
  return {
    id,
    x: clamp((1 - DEFAULT_WIDTH) / 2 + offset, 0, 1 - DEFAULT_WIDTH),
    y: clamp((1 - DEFAULT_HEIGHT) / 2 + offset, 0, 1 - DEFAULT_HEIGHT),
    width: DEFAULT_WIDTH,
    height: DEFAULT_HEIGHT,
  };
}

/**
 * Translate a region by a normalized delta (px offset / displayed image size),
 * clamped so the whole box stays inside the frame. `x`/`y` never go negative and
 * `x + width` / `y + height` never exceed 1 — a region dragged off the photo is
 * a region whose blur is silently lost. Generic over the rect so a caller can
 * pass a full `FaceDetection` and keep its `score`/`active` through the edit.
 */
export function moveManualRegion<T extends Rect>(
  region: T,
  dx: number,
  dy: number,
): T {
  return {
    ...region,
    x: clamp(region.x + dx, 0, 1 - region.width),
    y: clamp(region.y + dy, 0, 1 - region.height),
  };
}

/**
 * Drag the bottom-right corner by a normalized delta: the origin `x`/`y` is
 * fixed, only the extent changes. Clamped to the frame on the far side and to
 * `MIN_REGION_EDGE` on the near side so a corner dragged past the origin leaves
 * a grabbable box rather than an inverted/invisible one.
 */
export function resizeManualRegion<T extends Rect>(
  region: T,
  dx: number,
  dy: number,
): T {
  const maxWidth = 1 - region.x;
  const maxHeight = 1 - region.y;
  return {
    ...region,
    width: clamp(region.width + dx, MIN_REGION_EDGE, maxWidth),
    height: clamp(region.height + dy, MIN_REGION_EDGE, maxHeight),
  };
}

/**
 * Drop detections the user has already covered with a manual region. A detected
 * box with no overlapping manual region passes through untouched; a manual
 * region in an empty part of the photo therefore never erases a real face, and
 * an edited face never comes back as a duplicate on the next re-run.
 */
export function filterDetectionsOutsideManualRegions<T extends Rect>(
  detections: T[],
  manualRegions: ReadonlyArray<Rect>,
  threshold = DETECTION_SUPPRESSION_IOU,
): T[] {
  if (manualRegions.length === 0) {
    return detections;
  }

  return detections.filter((detection) =>
    manualRegions.every(
      (region) => rectIntersectionOverUnion(detection, region) < threshold,
    ),
  );
}
