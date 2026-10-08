/**
 * Face-blur constants + settings contracts (formerly src/utils/face-blur/
 * faceBlurConstants.js — behavior unchanged, values relocated/typed only).
 */

/** Blur algorithms exposed by BLUR_EFFECT_OPTIONS. */
export type FaceBlurEffect = "blur" | "pixelate" | "mosaic";

/** Mask silhouette shapes exposed by FACE_MASK_SHAPE_OPTIONS. */
export type FaceMaskShape = "oval" | "rectangle";

/** Full face-blur settings managed by useFaceBlur. */
export interface FaceBlurSettings {
  effect: FaceBlurEffect;
  strength: number;
  padding: number;
  feather: number;
  shape: FaceMaskShape;
  showBoxes: boolean;
  /**
   * Cut-off, not sensitivity: a detection is kept only when its score is at
   * least this value (plus the tier's confidenceOffset). Higher = stricter.
   * Renamed from `detectionSensitivity` (investigation 01 §F.2: the old name
   * inverted user intent — raising it reduced detections).
   */
  minFaceConfidence: number;
  maxDetectedFaces: number;
}

/** Detection tier descriptor (fast/balanced/quality/heavy grouping). */
export interface FaceBlurTier {
  id: string;
  label: string;
  description: string;
}

export const PREVIEW_MAX_DIMENSION = 1100;

export const FACE_BLUR_TIERS: FaceBlurTier[] = [
  {
    id: "fast",
    label: "Fast",
    description:
      "Uses the browser native face detector when available for the quickest scan.",
  },
  {
    id: "balanced",
    label: "Balanced",
    description:
      "Scans the whole photo plus four quarters. Stable everyday use, fewest stray boxes.",
  },
  {
    id: "quality",
    label: "Quality",
    description:
      "Scans the whole photo plus sixteen tiles, so small faces in group shots are found.",
  },
  {
    id: "heavy",
    label: "Heavy",
    description:
      "Overlapping tiles plus the browser detector: the most boxes confirmed by more than one pass.",
  },
];

export const BLUR_EFFECT_OPTIONS: Array<[FaceBlurEffect, string]> = [
  ["blur", "Gaussian Blur"],
  ["pixelate", "Pixelate"],
  ["mosaic", "Mosaic"],
];

export const FACE_MASK_SHAPE_OPTIONS: Array<[FaceMaskShape, string]> = [
  ["oval", "Oval"],
  ["rectangle", "Rectangle"],
];

export { IMAGE_EXPORT_FORMATS as EXPORT_FORMATS } from "../../../shared/lib/exportTypes.js";

export const DEFAULT_FACE_BLUR_SETTINGS: FaceBlurSettings = {
  effect: "blur",
  strength: 18,
  padding: 0.25,
  feather: 10,
  shape: "oval",
  showBoxes: true,
  minFaceConfidence: 0.35,
  maxDetectedFaces: 12,
};
