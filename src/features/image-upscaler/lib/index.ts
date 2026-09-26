/**
 * image-upscaler lib barrel. Preserves the re-export surface of the former
 * src/utils/image-upscaler/index.js (values only), plus slice-typed additions
 * for hook/component consumers.
 */
export {
  DEFAULT_UPSCALER_SETTINGS,
  HIDDEN_INPUT_STYLE,
  PREVIEW_MAX_DIMENSIONS,
  UPSCALE_EXPORT_FORMATS,
  UPSCALE_SCALE_OPTIONS,
  UPSCALE_TIER_OPTIONS,
} from "./imageUpscalerConstants.js";
export {
  drawCanvasSurface,
  fitCanvasToMaxDimension,
  formatDuration,
  getTimestamp,
  readFileAsDataUrl,
  resizeCanvas,
} from "./imageUpscalerHelpers.js";
export {
  getDefaultUpscalerModel,
  getDefaultUpscalerTier,
  getEnabledUpscalerModels,
  getModelsForTier,
  getUpscalerModelById,
  getUpscalerTiers,
} from "./modelRegistry.js";
export { loadUpscalerModel } from "./modelLoader.js";
export { upscaleImage } from "./upscalePipeline.js";

// Typed additions for hook/component consumers (not part of the old surface).
export type {
  ResizePassOptions,
  UpscaleExportFormat,
  UpscaleOptions,
  UpscaledResult,
  UpscalerMetaCanvas,
  UpscalerModelEntry,
  UpscalerRuntime,
  UpscalerSettings,
  UpscalerTierOption,
} from "./upscalerTypes.js";
