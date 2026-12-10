/** Public surface of the image-diff-checker slice (only import path from outside). */
export { default } from "./ImageDiffCheckerPage.tsx";
export type {
  ImageDiffCheckerViewModel,
  ImageDiffPreviewCardProps,
  ImageDiffSettingsCardProps,
  ImageDiffExportCardProps,
} from "./hooks/useImageDiffChecker.js";
export type {
  DiffBoundingBox,
  DiffResult,
  DiffStats,
} from "./lib/imageDiff.js";
