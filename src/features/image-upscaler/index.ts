/** Public surface of the image-upscaler slice (only import path from outside). */
export { default } from "./ImageUpscalerPage.tsx";
export type {
  ImageUpscalerViewModel,
  UpscalerPreviewCardProps,
  UpscalerResultDetailsCardProps,
  UpscalerSettingsCardProps,
} from "./hooks/useImageUpscaler.js";
export type { UpscalerModelState } from "./hooks/useUpscalerModels.js";
export type {
  UpscaleExportFormat,
  UpscaleOptions,
  UpscaledResult,
  UpscalerModelEntry,
  UpscalerRuntime,
  UpscalerSettings,
  UpscalerTierOption,
} from "./lib/index.js";
