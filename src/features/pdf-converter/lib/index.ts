/**
 * pdf-converter lib barrel. Preserves the re-export surface of the former
 * src/utils/pdf-converter/index.js (values only), plus slice-typed additions.
 */
export {
  convertImagesToPdf,
  generatePdfPreviews,
  LAYOUT_MODES,
  PAGE_SIZES,
} from "./pdfConverter.js";
export {
  BACKGROUND_OPTIONS,
  DEFAULT_PDF_SETTINGS,
  LAYOUT_OPTIONS,
  ORIENTATION_OPTIONS,
  PAGE_SIZE_OPTIONS,
} from "./pdfOptions.js";
export {
  buildPdfExportMetadata,
  createPdfImageEntries,
  ensurePdfFilename,
} from "./pdfHelpers.js";

// Typed additions for hook/component consumers (not part of the old surface).
export type {
  PdfConverterOptions,
  PdfImageEntry,
  PdfLayoutMode,
  PdfOrientation,
  PdfPageSize,
} from "./pdfConverter.js";
export type {
  PdfBackgroundColor,
  PdfSegmentOption,
  PdfSettings,
} from "./pdfOptions.js";
