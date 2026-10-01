/**
 * Feature-local contracts for the image-upscaler slice.
 *
 * NOTE: the shared `UpscalerModel` in src/shared/model/modelTypes.ts is an
 * aspirational unified shape (performanceHint/qualityHint/backends). This
 * feature's registry (modelRegistry.ts) still emits the divergent legacy fields
 * (estimatedSpeed/estimatedQuality/supportsWebGPU/supportsWasm). Aligning them is
 * a runtime rename and is tracked as CQ-104, so behavior-frozen here we keep the
 * real shape as `UpscalerModelEntry` and do not import the shared type.
 */
import type { ImageSource } from "../../../shared/lib/canvasUtils.js";

/** A single row of the tier selector (UPSCALE_TIER_OPTIONS entries). */
export interface UpscalerTierOption {
  id: string;
  label: string;
  description: string;
}

/** `[code, displayLabel]` tuple from UPSCALE_EXPORT_FORMATS. */
export type UpscaleExportFormat = [string, string];

/** Editable upscale settings held in hook state (DEFAULT_UPSCALER_SETTINGS). */
export interface UpscalerSettings {
  scale: number;
  detailStrength: number;
  sharpenStrength: number;
  noiseReduction: number;
  preserveEdges: boolean;
  adaptiveSharpen: boolean;
}

/** Canvas resize knobs shared by resizeCanvas / progressiveUpscale / *Upscale. */
export interface ResizePassOptions {
  imageSmoothingEnabled?: boolean;
  imageSmoothingQuality?: "low" | "medium" | "high";
  maxStep?: number;
}

/**
 * Progress channel of a running upscale (A8-C5).
 *
 * `status` is a real stage line, safe to show as-is. `percent` is the library's
 * measured *inference* fraction (0..1) and is emitted only while that fraction
 * exists: model load, warmup and post-processing report a stage with no number,
 * so a consumer must render those as indeterminate instead of keeping or
 * inventing a value.
 */
export type UpscaleStatusCallback = (status: string, percent?: number) => void;

/** Options passed into upscaleImage and forwarded to the model runtime. */
export interface UpscaleOptions extends ResizePassOptions, Partial<UpscalerSettings> {
  modelId?: string;
  previewMaxDimension?: number;
  onStatus?: UpscaleStatusCallback;
}

/** One registry entry — see modelRegistry.ts (legacy field names, see note above). */
export interface UpscalerModelEntry {
  id: string;
  label: string;
  tier: string;
  runtime: string;
  scaleOptions: readonly number[];
  supportsWebGPU: boolean;
  supportsWasm: boolean;
  offline: boolean;
  estimatedSpeed: string;
  estimatedQuality: string;
  enabled: boolean;
  recommendedFor: string;
  previewMaxDimension: number;
  patchSizes?: Record<string | number, number>;
  padding?: number;
  backend: string;
  remoteModelPaths?: Record<number, string>;
  loaders?: Record<number, () => Promise<unknown>>;
  warning?: string;
  loader: () => Promise<unknown>;
}

/**
 * The cached model returned by loadUpscalerModel: a registry entry plus the
 * async `upscale` method added by createRealUpscalerModel.
 */
export interface UpscalerRuntime extends UpscalerModelEntry {
  /** Defensive runtime-only field read by useUpscalerModels; never set here. */
  backendLabel?: string;
  upscale: (
    sourceCanvas: HTMLCanvasElement,
    options?: UpscaleOptions,
    onStatus?: UpscaleStatusCallback,
  ) => Promise<HTMLCanvasElement>;
}

/** Canvas stamped with backend metadata by the model runtime. */
export interface UpscalerMetaCanvas extends HTMLCanvasElement {
  __upscalerMeta?: {
    backend?: string;
    remoteModelPath?: string | null;
  };
}

/** Successful result of upscaleImage (see upscalePipeline.ts). */
export interface UpscaledResult {
  backend: string;
  canvas: HTMLCanvasElement;
  inputCanvas: HTMLCanvasElement;
  model: string;
  modelId: string;
  remoteModelPath: string | null;
  tier: string;
  runtime: string;
  expectedOutputWidth: number;
  expectedOutputHeight: number;
  sourceWidth: number;
  sourceHeight: number;
  outputWidth: number;
  outputHeight: number;
  processingTimeMs: number;
}

/** Minimal shape of a dynamically imported `@upscalerjs/*` model module. */
export interface UpscalerjsModelModule {
  default?: UpscalerjsModelDefinition;
  path?: string;
  _internals?: UpscalerjsModelInternals;
}

export interface UpscalerjsModelDefinition {
  path?: string;
  _internals?: UpscalerjsModelInternals;
  [key: string]: unknown;
}

export interface UpscalerjsModelInternals {
  path?: string;
  [key: string]: unknown;
}

/** Minimal local interface for the `upscaler` runtime instance. */
export interface UpscalerInstance {
  __backend?: string;
  warmup: (
    sizes: Array<{ patchSize: number; padding: number }>,
    options?: { awaitNextFrame?: boolean },
  ) => Promise<unknown>;
  upscale: (
    input: unknown,
    options: {
      output: "base64" | "tensor";
      awaitNextFrame?: boolean;
      patchSize: number;
      padding: number;
      progress?: (percent: number) => void;
    },
  ) => Promise<unknown>;
}

/** Re-export the shared source type so lib consumers have one import site. */
export type { ImageSource };
