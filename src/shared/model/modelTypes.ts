/**
 * Model registry contracts — evidence: the three divergent per-feature registries
 * (audit §4d/f, unification tracked as CQ-104 for wave W4):
 * - src/utils/image-upscaler/modelRegistry.js        (UPSCALER_MODELS)
 * - src/utils/background-remover/modelRegistry.js    (BACKGROUND_REMOVAL_MODELS)
 * - src/utils/face-blur/modelRegistry.js             (strategy/tile scan)
 *
 * ModelDescriptor is the common spine these three can be checked against once the
 * registries are unified; feature-local fields stay in the extension types below.
 * Registries are still JS — nothing imports these types yet (S3 = new files only).
 */

export type ModelTier = "fast" | "balanced" | "heavy" | (string & {});

export interface ModelDescriptor {
  id: string;
  label: string;
  tier: ModelTier;
  enabled: boolean;
  recommendedFor: string;
  /** All three registries carry this verbatim. */
  offline: boolean;
  /** upscaler/bg-remover: supportsWebGPU + supportsWasm; face-blur: none. */
  backends: { gpu: boolean; wasm: boolean };
  /** Normalizes estimatedSpeed (upscaler) / estimatedPerformance (bg-remover). */
  performanceHint: string;
  /** Normalizes estimatedQuality, present in upscaler + bg-remover. */
  qualityHint?: string;
  warning?: string;
  note?: string;
  runtime: string;
}

/** src/utils/image-upscaler/modelRegistry.js:8-34 shape. */
export interface UpscalerModel extends ModelDescriptor {
  scaleOptions: readonly number[];
  previewMaxDimension: number;
  /** scale -> jsdelivr model.json (SEC-007: CDN trust boundary). */
  remoteModelPaths?: Record<number, string>;
  patchSizes?: Record<number, number>;
  padding?: number;
  backend: string;
  loaders?: Record<number, () => Promise<unknown>>;
  loader: () => Promise<unknown>;
}

/** src/utils/background-remover/modelRegistry.js:4-42 shape. */
export interface SegmentationModel extends ModelDescriptor {
  source: string;
  /** null = no ML asset (heuristic worker). */
  localAssetPath: string | null;
  pipeline: string;
  preferredBackends: readonly string[];
  segmentationMaxDimension: number;
}

/** src/utils/face-blur/modelRegistry.js shape. */
export interface FaceDetectModel extends ModelDescriptor {
  /**
   * `mediapipe-multiscale` is gone: re-scaling into a model that letterboxes
   * every input to one fixed tensor measured as a no-op (investigation 01
   * §D–E E1), and the tile scan replaced it (QS-1).
   */
  strategy: "browser" | "mediapipe-single" | "mediapipe-tiled" | "hybrid";
  /** N in the N×N tile scan run on top of the whole-frame pass; 1 = frame only. */
  tileGrid: number;
  /** Fraction shared with the neighbouring tile; 0 = no overlap. */
  tileOverlap: number;
}

/** Uniform accessor names the W4 registry unification must provide (CQ-104). */
export type ModelRegistry<M extends ModelDescriptor> = {
  getModelsForTier: (tier: ModelTier) => M[];
  getEnabledModels: () => M[];
  getModelById: (id: string) => M | undefined;
  getDefaultModel: () => M;
};
