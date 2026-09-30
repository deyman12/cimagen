/** Public surface of the lowres-generator slice (only import path from outside). */
export { default } from "./LowResGeneratorPage.tsx";
export type {
  LowResEffectKey,
  LowResExportCardProps,
  LowResGeneratorViewModel,
  LowResPreviewCardProps,
  LowResSettings,
  LowResSettingsCardProps,
  LowResSettingUpdater,
} from "./hooks/useLowResGenerator.js";
export type { BeforeAfterSliderViewModel } from "../../shared/hooks/useBeforeAfterSlider.js";
export type { LowResPreviewViewModel } from "./hooks/useLowResPreview.js";
