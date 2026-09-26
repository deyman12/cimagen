/** Public surface of the watermark-tool slice (only import path from outside). */
export { default } from "./WatermarkToolPage.tsx";
export type { WatermarkToolViewModel } from "./hooks/useWatermarkEditor.js";
export type { WatermarkImageStripProps } from "./components/WatermarkImageStrip.tsx";
export type { WatermarkTemplatePreviewProps } from "./components/WatermarkTemplatePreview.tsx";
export type {
  StampLayer,
  WatermarkBatchOptions,
  WatermarkBound,
  WatermarkImageItem,
  WatermarkLayer,
  WatermarkRect,
  WatermarkRenderOptions,
  WatermarkRenderResult,
  WatermarkTemplate,
} from "./lib/index.js";
