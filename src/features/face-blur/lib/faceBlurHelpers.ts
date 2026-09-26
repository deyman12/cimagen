/**
 * Face-blur math/canvas helpers (formerly src/utils/face-blur/faceBlurHelpers.js
 * — behavior unchanged; a freshly created canvas always has a 2D context, so the
 * `!` assertions below only satisfy `strict`/`noUncheckedIndexedAccess`).
 */
import { createCanvas, getAspectFitScale } from "../../../shared/lib/canvasUtils.js";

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

export function drawCanvasSurface(
  target: HTMLCanvasElement | null,
  source: HTMLCanvasElement | null,
): void {
  if (!target || !source) return;

  const context = ctx2d(target);
  target.width = source.width;
  target.height = source.height;
  context.clearRect(0, 0, target.width, target.height);
  context.drawImage(source, 0, 0);
}

export function fitCanvasToMaxDimension(
  sourceCanvas: HTMLCanvasElement,
  maxDimension: number,
): HTMLCanvasElement {
  if (
    !maxDimension ||
    Math.max(sourceCanvas.width, sourceCanvas.height) <= maxDimension
  ) {
    return sourceCanvas;
  }

  const scale = getAspectFitScale(
    sourceCanvas.width,
    sourceCanvas.height,
    maxDimension,
    maxDimension,
  );
  const canvas = createCanvas(
    Math.max(1, Math.round(sourceCanvas.width * scale)),
    Math.max(1, Math.round(sourceCanvas.height * scale)),
  );
  const context = ctx2d(canvas);
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  context.drawImage(sourceCanvas, 0, 0, canvas.width, canvas.height);
  return canvas;
}

export function scaleCanvas(
  sourceCanvas: HTMLCanvasElement,
  scale: number,
): HTMLCanvasElement {
  const canvas = createCanvas(
    Math.max(1, Math.round(sourceCanvas.width * scale)),
    Math.max(1, Math.round(sourceCanvas.height * scale)),
  );
  const context = ctx2d(canvas);
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  context.drawImage(sourceCanvas, 0, 0, canvas.width, canvas.height);
  return canvas;
}

export function readFileAsDataUrl(file: File): Promise<string | null> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      // NOTE: readAsDataURL always yields a string; the narrow keeps that contract
      // without loosening the return type (behavior-equivalent to `|| null`).
      const result =
        typeof event.target?.result === "string" ? event.target.result : null;
      resolve(result);
    };
    reader.onerror = () =>
      reject(new Error("Failed to read the file. Please try again."));
    reader.readAsDataURL(file);
  });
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
