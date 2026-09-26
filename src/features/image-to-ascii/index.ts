/** Public surface of the image-to-ascii slice (only import path from outside). */
export { default } from "./ImageToAsciiConverterPage.tsx";
export type {
  ImageToAsciiViewModel,
  AsciiPreviewCardProps,
  AsciiSettingsCardProps,
  AsciiExportCardProps,
} from "./hooks/useImageToAscii.js";
export type { AsciiSettingUpdater } from "./hooks/useAsciiSettings.js";
export type { AsciiRendererViewModel } from "./hooks/useAsciiRenderer.js";
export type {
  AsciiExportFlags,
  AsciiExportViewModel,
} from "./hooks/useAsciiExport.js";
export type {
  AsciiBackgroundChoice,
  AsciiCharsetPreset,
  AsciiExportFormat,
  AsciiOption,
  AsciiSettings,
  AsciiMeta,
  AsciiColorRow,
  AsciiRenderOptions,
  AsciiResult,
} from "./lib/index.js";
