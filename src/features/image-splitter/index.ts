/** Public surface of the image-splitter slice (only import path from outside). */
export { default } from "./ImageSplitterPage.tsx";
export type {
  ImageSplitterViewModel,
  SplitterPreviewCardProps,
  SplitterSettingsCardProps,
  SplitterExportCardProps,
} from "./hooks/useImageSplitter.js";
export type { SplitPreset, TileRect } from "./lib/splitter.js";
