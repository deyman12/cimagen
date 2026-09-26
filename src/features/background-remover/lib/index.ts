/**
 * background-remover lib barrel. Preserves the re-export surface of the former
 * src/utils/background-remover/index.js (values only), plus slice-typed additions.
 */
export {
  BACKGROUND_MODE_OPTIONS,
  BACKGROUND_REMOVAL_TIERS,
  DEFAULT_BACKGROUND_REMOVAL_SETTINGS,
  EXPORT_FORMATS,
  HIDDEN_INPUT_STYLE,
  PREVIEW_MAX_DIMENSION,
  PREVIEW_SEGMENTATION_DIMENSION,
} from "./backgroundRemovalConstants.js";
export {
  getBackgroundRemovalTiers,
  getEnabledBackgroundRemovalModels,
  getBackgroundRemovalModelById,
  getDefaultBackgroundRemovalModel,
  getDefaultTier,
  getModelsForTier,
} from "./modelRegistry.js";
export { loadBackgroundRemovalModel } from "./modelLoader.js";
export { removeBackground } from "./removalPipeline.js";
export {
  drawCanvasSurface,
  getTimestamp,
  loadImageElement,
  readFileAsDataUrl,
} from "./backgroundRemovalHelpers.js";

// Typed additions for hook/component consumers (not part of the old surface).
export type {
  BackgroundMode,
  BackgroundRemovalSettingKey,
  BackgroundRemovalSettings,
  BackgroundRemovalTier,
} from "./backgroundRemovalConstants.js";
export type { BackgroundRemovalModelEntry } from "./modelRegistry.js";
export type {
  BackgroundRemovalRuntime,
  PredictMaskOptions,
} from "./modelLoader.js";
export type {
  BackgroundRemovalPreview,
  RemoveBackgroundOptions,
} from "./removalPipeline.js";
export type {
  ExtractMaskOptions,
  MaskResult,
} from "./imageMaskUtils.js";
export type { BackgroundLayerSettings } from "./canvasCompositor.js";
export type {
  BackgroundRemovalTask,
  BackgroundRemovalRequest,
} from "../../../shared/workers/protocol.js";
