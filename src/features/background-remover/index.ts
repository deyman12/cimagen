/** Public surface of the background-remover slice (only import path from outside). */
export { default } from "./BackgroundRemoverPage.tsx";
export type {
  BackgroundRemoverViewModel,
  BackgroundRemoverComparisonPreviewProps,
  BackgroundRemoverSettingsPanelProps,
} from "./hooks/useBackgroundRemover.js";
export type { BeforeAfterSliderViewModel as ImageComparisonSliderState } from "../../shared/hooks/useBeforeAfterSlider.js";
export type { BackgroundRemovalModelsState } from "./hooks/useBackgroundRemovalModels.js";
export type {
  BackgroundMode,
  BackgroundRemovalSettings,
} from "./lib/backgroundRemovalConstants.js";
export type {
  BackgroundRemovalPreview,
  RemoveBackgroundOptions,
} from "./lib/removalPipeline.js";
export type { BackgroundRemovalModelEntry } from "./lib/modelRegistry.js";
/** Drafted shared registry contract (types-only; see audits §4d/f, CQ-104). */
export type { SegmentationModel } from "../../shared/model/modelTypes.js";
