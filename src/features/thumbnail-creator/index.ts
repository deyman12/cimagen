/** Public surface of the thumbnail-creator slice (only import path from outside). */
export { default } from "./ThumbnailCreatorPage.tsx";
export type {
  ThumbnailCreatorViewModel,
  ThumbnailPreviewCardProps,
  ThumbnailSettingsCardProps,
  ThumbnailExportCardProps,
  ThumbnailHistoryPanelProps,
  PresetColor,
  ThumbnailHistoryState,
} from "./hooks/useThumbnailCreator.js";
