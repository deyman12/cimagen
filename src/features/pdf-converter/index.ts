/** Public surface of the pdf-converter slice (only import path from outside). */
export { default } from "./PdfConverterPage.tsx";
export type {
  PdfConverterViewModel,
  PdfExportCardProps,
  PdfPreviewCardProps,
  PdfSettingsCardProps,
} from "./hooks/usePdfConverter.js";
export type {
  PdfConverterOptions,
  PdfImageEntry,
  PdfLayoutMode,
  PdfOrientation,
  PdfPageSize,
  PdfBackgroundColor,
  PdfSegmentOption,
  PdfSettings,
} from "./lib/index.js";
