/**
 * face-blur lib barrel. Preserves the re-export surface of the former
 * src/utils/face-blur/index.js (values only), plus slice-typed additions.
 */
export {
  BLUR_EFFECT_OPTIONS,
  DEFAULT_FACE_BLUR_SETTINGS,
  EXPORT_FORMATS,
  FACE_BLUR_TIERS,
  FACE_MASK_SHAPE_OPTIONS,
  HIDDEN_INPUT_STYLE,
  PREVIEW_MAX_DIMENSION,
} from "./faceBlurConstants.js";
export {
  getDefaultFaceBlurModel,
  getDefaultTier,
  getEnabledFaceBlurModels,
  getFaceBlurModelById,
  getFaceBlurTiers,
  getModelsForTier,
} from "./modelRegistry.js";
export { loadFaceBlurModel } from "./modelLoader.js";
export { detectFaces, syncFaceActivity } from "./detectionPipeline.js";
export { renderFaceBlur, renderFaceBlurPreview } from "./blurPipeline.js";
export {
  clamp,
  drawCanvasSurface,
  fitCanvasToMaxDimension,
  getTimestamp,
  readFileAsDataUrl,
} from "./faceBlurHelpers.js";

// Typed additions for hook/component consumers (not part of the old surface).
export type {
  FaceBlurEffect,
  FaceBlurSettings,
  FaceBlurTier,
  FaceMaskShape,
} from "./faceBlurConstants.js";
export type {
  FaceBlurModel,
  FaceDetectStrategy,
} from "./modelRegistry.js";
export type {
  FaceBlurRuntime,
  FaceDetectOptions,
} from "./modelLoader.js";
export type {
  DetectFacesOptions,
  FaceDetectionResult,
} from "./detectionPipeline.js";
export type { FaceBlurRenderOptions } from "./blurPipeline.js";
export type { FaceBlurRenderSettings } from "./faceBlurCanvas.js";
export type { FaceDetection } from "./faceBlurHelpers.js";
