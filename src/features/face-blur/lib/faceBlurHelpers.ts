/**
 * Face-blur math/canvas helpers (formerly src/utils/face-blur/faceBlurHelpers.js
 * — behavior unchanged; a freshly created canvas always has a 2D context, so the
 * `!` assertions below only satisfy `strict`/`noUncheckedIndexedAccess`).
 */
import { createCanvas } from "../../../shared/lib/canvasUtils.js";

/**
 * A single detected face in normalized (0..1) canvas coordinates.
 * `active` is only set once detections are handed to the view model
 * (detectionPipeline/useFaceBlur); the raw detect() results omit it.
 */
export interface FaceDetection {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  score: number;
  active?: boolean;
}

/** NOTE: canvases here come from createCanvas(); getContext("2d") never returns null for them. */
function ctx2d(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  return canvas.getContext("2d")!;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function getTimestamp(): number {
  return Math.floor(Date.now() / 1000);
}

function getArea(face: FaceDetection): number {
  return face.width * face.height;
}

export function computeIntersectionOverUnion(
  left: FaceDetection,
  right: FaceDetection,
): number {
  const x1 = Math.max(left.x, right.x);
  const y1 = Math.max(left.y, right.y);
  const x2 = Math.min(left.x + left.width, right.x + right.width);
  const y2 = Math.min(left.y + left.height, right.y + right.height);
  const intersectionWidth = Math.max(0, x2 - x1);
  const intersectionHeight = Math.max(0, y2 - y1);
  const intersectionArea = intersectionWidth * intersectionHeight;
  const unionArea = getArea(left) + getArea(right) - intersectionArea;

  return unionArea > 0 ? intersectionArea / unionArea : 0;
}

export function mergeFaceDetections(
  detections: FaceDetection[],
  overlapThreshold = 0.34,
): FaceDetection[] {
  const orderedDetections = [...detections].sort(
    (left, right) =>
      (right.score || 0) - (left.score || 0) ||
      right.width * right.height - left.width * left.height,
  );
  const merged: FaceDetection[] = [];

  orderedDetections.forEach((detection) => {
    const existingIndex = merged.findIndex(
      (candidate) =>
        computeIntersectionOverUnion(candidate, detection) >= overlapThreshold,
    );

    if (existingIndex === -1) {
      merged.push({ ...detection });
      return;
    }

    // NOTE: existingIndex came from findIndex on `merged`, so it is a live index;
    // noUncheckedIndexedAccess cannot see that.
    const current = merged[existingIndex]!;
    const useIncoming = (detection.score || 0) >= (current.score || 0);
    merged[existingIndex] = {
      ...(useIncoming ? detection : current),
      score: Math.max(current.score || 0, detection.score || 0),
    };
  });

  return merged;
}

export function syncFaceActivity(
  previousFaces: FaceDetection[],
  nextFaces: FaceDetection[],
): FaceDetection[] {
  return nextFaces.map((face, index) => {
    const matched = previousFaces.find(
      (existingFace) =>
        computeIntersectionOverUnion(existingFace, face) >= 0.38,
    );

    return {
      ...face,
      id: matched?.id || `face-${index}`,
      active: matched?.active ?? true,
    };
  });
}

/** A pixel rectangle inside the frame, used as one detection pass region. */
export interface FaceTile {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Tiles a `grid`×`grid` scan over a pixel board. `overlap` shortens the stride
 * so neighbouring tiles share a band, which is what keeps a face that straddles
 * a boundary whole inside at least one tile — without it the boundary face is
 * detected as two halves that IoU-merge cannot rejoin. Measured over the 12
 * whole-frame boxes that score ≥0.50 in the corpus: a tiles-only 4×4 pass
 * misses 4 of them outright and fails to re-find 7 of them at ≥0.50; at 25 %
 * overlap both counts drop to 1. (`.scratch/qs1/qs1-raw.json`, IoU 0.34 rule.)
 *
 * The last row/column is always flush with the far edge, so no arm leaves a
 * thin unscanned strip and none scans a sliver too small for the detector.
 * `grid <= 1` is the whole frame, which is what the single-pass tier runs.
 */
export function planTiles(
  width: number,
  height: number,
  grid: number,
  overlap = 0,
): FaceTile[] {
  if (grid <= 1 || width <= 0 || height <= 0) {
    return [{ x: 0, y: 0, width: Math.max(0, width), height: Math.max(0, height) }];
  }

  const tileWidth = Math.ceil(width / grid);
  const tileHeight = Math.ceil(height / grid);
  const starts = (size: number, tile: number, step: number): number[] => {
    if (size <= tile) return [0];
    const out: number[] = [];
    for (let p = 0; p + tile < size; p += step) out.push(p);
    // The flush-with-the-far-edge tile can land a couple of pixels from the
    // last regular one; two tiles that differ by a sliver scan the same face
    // twice and buy nothing, so shift that tile flush instead of adding it.
    const flush = size - tile;
    const previous = out[out.length - 1];
    if (previous === undefined) out.push(flush);
    else if (flush - previous >= MIN_TILE_EDGE) out.push(flush);
    else out[out.length - 1] = flush;
    return out;
  };

  const xs = starts(width, tileWidth, Math.max(1, Math.round(tileWidth * (1 - overlap))));
  const ys = starts(height, tileHeight, Math.max(1, Math.round(tileHeight * (1 - overlap))));
  const tiles: FaceTile[] = [];
  for (const y of ys) {
    for (const x of xs) {
      const w = Math.min(tileWidth, width - x);
      const h = Math.min(tileHeight, height - y);
      // A strip this thin carries no usable face; the detector's fixed input
      // would discard most of it anyway.
      if (w < MIN_TILE_EDGE || h < MIN_TILE_EDGE) continue;
      tiles.push({ x, y, width: w, height: h });
    }
  }
  return tiles;
}

/** Below this, a tile is a sliver rather than a place a face can live. */
const MIN_TILE_EDGE = 16;

export function cropCanvas(
  sourceCanvas: HTMLCanvasElement,
  tile: FaceTile,
): HTMLCanvasElement {
  const canvas = createCanvas(tile.width, tile.height);
  const context = ctx2d(canvas);
  context.drawImage(
    sourceCanvas,
    tile.x,
    tile.y,
    tile.width,
    tile.height,
    0,
    0,
    tile.width,
    tile.height,
  );
  return canvas;
}

/**
 * Re-express a tile-local normalized box in frame-normalized coordinates. The
 * detector only ever sees the crop, so this is the single place a tile scan can
 * put a face in the wrong part of the photo.
 */
export function mapTileDetection(
  detection: FaceDetection,
  tile: FaceTile,
  frameWidth: number,
  frameHeight: number,
): FaceDetection {
  return {
    ...detection,
    x: (tile.x + detection.x * tile.width) / frameWidth,
    y: (tile.y + detection.y * tile.height) / frameHeight,
    width: (detection.width * tile.width) / frameWidth,
    height: (detection.height * tile.height) / frameHeight,
  };
}
