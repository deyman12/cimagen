/** Public surface of the image-histogram slice (only import path from outside). */
export { default } from "./ImageHistogramPage.tsx";
export type {
  ImageHistogramViewModel,
  HistogramPreviewCardProps,
  HistogramChartCardProps,
  HistogramSettingsCardProps,
  HistogramExportCardProps,
} from "./hooks/useImageHistogram.js";
export type {
  ChannelStats,
  HistogramChannel,
  HistogramData,
} from "./lib/imageHistogram.js";
