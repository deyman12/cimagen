/** Public surface of the video-frame-extractor slice (only import path from outside). */
export { default } from "./VideoFrameExtractorPage.tsx";
export type {
  VideoFrameExtractorViewModel,
  VideoPreviewCardProps,
  VideoSettingsCardProps,
  VideoExportCardProps,
} from "./hooks/useVideoFrameExtractor.js";
export type { CapturedFrame } from "./hooks/useVideoFrameExtractor.js";
