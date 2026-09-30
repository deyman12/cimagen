/** Public surface of the face-blur slice (only import path from outside). */
export { default } from "./FaceBlurPage.tsx";
export type {
  FaceBlurViewModel,
  FaceBlurPreviewCardProps,
  FaceBlurSettingsCardProps,
  FaceBlurResultDetailsCardProps,
} from "./hooks/useFaceBlur.js";
export type { FaceDetectionModelsViewModel } from "./hooks/useFaceDetectionModels.js";
export type { BeforeAfterSliderViewModel } from "../../shared/hooks/useBeforeAfterSlider.js";
export type {
  FaceBlurSettings,
  FaceBlurEffect,
  FaceMaskShape,
  FaceBlurTier,
} from "./lib/index.js";
export type {
  FaceBlurModel,
  FaceDetectStrategy,
  FaceBlurRuntime,
  FaceDetectOptions,
  FaceDetection,
  DetectFacesOptions,
  FaceDetectionResult,
  FaceBlurRenderOptions,
  FaceBlurRenderSettings,
} from "./lib/index.js";
