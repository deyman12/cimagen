/**
 * Face-blur detection model registry (formerly src/utils/face-blur/modelRegistry.js
 * — values/behavior unchanged). Kept as the feature-local registry; the shared
 * `FaceDetectModel` type is reused for the strategy union only, per the migration
 * plan (registry unification is a separate later refactor, CQ-104).
 */
import { FACE_BLUR_TIERS, type FaceBlurTier } from "./faceBlurConstants.js";
import type { FaceDetectModel } from "../../../shared/model/modelTypes.js";

/** Reuses the shared detection-strategy union where the shape matches. */
export type FaceDetectStrategy = FaceDetectModel["strategy"];

/**
 * Local registry entry shape. Deliberately NOT the shared `FaceDetectModel`
 * descriptor (this registry uses `supportsGpu`/`supportsWasm`/`source` rather
 * than the shared `backends`/`performanceHint` spine); unifying the two is
 * tracked separately and out of scope for this relocation.
 */
export interface FaceBlurModel {
  id: string;
  label: string;
  tier: string;
  runtime: string;
  source: string;
  supportsGpu: boolean;
  supportsWasm: boolean;
  offline: boolean;
  recommendedFor: string;
  enabled: boolean;
  strategy: FaceDetectStrategy;
  /**
   * N in the N×N tile scan the tier runs on top of the whole-frame pass.
   * 1 = frame only. Chosen on the QS-1 matrix (investigation 01 §J), not on a
   * guess about which number sounds thorough.
   */
  tileGrid: number;
  /** Fraction each tile shares with its neighbour; 0.25 keeps a face that
   *  straddles a boundary whole inside at least one tile. */
  tileOverlap: number;
  confidenceOffset: number;
  mergeOverlapThreshold: number;
  maxDetectedFaces: number;
  note: string;
  warning?: string;
}

export const FACE_BLUR_MODELS: FaceBlurModel[] = [
  {
    id: "browser-face-detector",
    label: "Browser FaceDetector",
    tier: "fast",
    runtime: "browser-face-detector",
    source: "Native browser API",
    supportsGpu: false,
    supportsWasm: false,
    offline: true,
    recommendedFor: "Quick scans on supported Chromium-based browsers.",
    enabled: true,
    strategy: "browser",
    tileGrid: 1,
    tileOverlap: 0,
    confidenceOffset: 0,
    mergeOverlapThreshold: 0.34,
    maxDetectedFaces: 12,
    note: "Uses the built-in FaceDetector API with no extra local model load.",
  },
  {
    id: "mediapipe-blazeface",
    label: "MediaPipe BlazeFace",
    tier: "balanced",
    runtime: "mediapipe-tflite",
    source: "Bundled local BlazeFace model",
    supportsGpu: true,
    supportsWasm: true,
    offline: true,
    recommendedFor:
      "Best default: the whole photo plus four quarters, for stable everyday use.",
    enabled: true,
    strategy: "mediapipe-tiled",
    tileGrid: 2,
    tileOverlap: 0,
    confidenceOffset: 0,
    mergeOverlapThreshold: 0.34,
    maxDetectedFaces: 20,
    note: "Runs the local detector over the full frame and a 2×2 tile scan.",
  },
  {
    id: "mediapipe-tiled",
    label: "Tile-scan BlazeFace",
    tier: "quality",
    runtime: "mediapipe-tflite",
    source: "Bundled local BlazeFace model",
    supportsGpu: true,
    supportsWasm: true,
    offline: true,
    recommendedFor:
      "Group photos and small faces: finds every face the 14-face sample has, at 0.35.",
    enabled: true,
    strategy: "mediapipe-tiled",
    tileGrid: 4,
    tileOverlap: 0,
    confidenceOffset: 0,
    mergeOverlapThreshold: 0.34,
    maxDetectedFaces: 40,
    note: "Runs the local detector over the full frame and a 4×4 tile scan.",
    warning:
      "Catches more faces and more near-misses — check the boxes before exporting.",
  },
  {
    id: "hybrid-face-scan",
    label: "Hybrid Overlap Scan",
    tier: "heavy",
    runtime: "browser-face-detector + mediapipe-tflite",
    source: "Native browser detector plus local BlazeFace",
    supportsGpu: true,
    supportsWasm: true,
    offline: true,
    recommendedFor:
      "Most thorough option: overlapping tiles, so a real face is confirmed by more than one pass.",
    enabled: true,
    strategy: "hybrid",
    tileGrid: 4,
    tileOverlap: 0.25,
    confidenceOffset: 0,
    mergeOverlapThreshold: 0.34,
    maxDetectedFaces: 60,
    note: "Combines browser detections with a 4×4 tile scan at 25% overlap.",
    warning: "Heavy mode is slower and may feel expensive on large images.",
  },
];

export function getFaceBlurTiers(): FaceBlurTier[] {
  return FACE_BLUR_TIERS;
}

export function getEnabledFaceBlurModels(): FaceBlurModel[] {
  return FACE_BLUR_MODELS.filter((model) => model.enabled);
}

export function getFaceBlurModelById(
  modelId: string | null | undefined,
): FaceBlurModel | null {
  return (
    getEnabledFaceBlurModels().find((model) => model.id === modelId) || null
  );
}

export function getModelsForTier(tierId: string): FaceBlurModel[] {
  return getEnabledFaceBlurModels().filter((model) => model.tier === tierId);
}

export function getDefaultFaceBlurModel(): FaceBlurModel {
  // NOTE: the registry always has at least one enabled model (fallback below),
  // so index 0 is present; noUncheckedIndexedAccess cannot see it.
  return getFaceBlurModelById("mediapipe-blazeface") || getEnabledFaceBlurModels()[0]!;
}

export function getDefaultTier(): string {
  // NOTE: FACE_BLUR_TIERS is a non-empty literal constant.
  return getDefaultFaceBlurModel()?.tier || FACE_BLUR_TIERS[0]!.id;
}
