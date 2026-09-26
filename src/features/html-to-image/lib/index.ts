/**
 * html-to-image lib barrel. Preserves the re-export surface of the former
 * src/utils/html-to-image/index.js (values only), plus slice-typed additions.
 */
export {
  DEFAULT_HTML_TO_IMAGE_SETTINGS,
  EXPORT_FORMATS,
  HTML_SCREEN_PRESETS,
  SAMPLE_HTML_PATH,
  SOURCE_MODE_OPTIONS,
  THEME_OPTIONS,
  VIEWPORT_HEIGHT_OPTIONS,
  VIEWPORT_WIDTH_OPTIONS,
} from "./htmlConstants.js";
export {
  drawCanvasSurface,
  getTimestamp,
  loadSampleMarkup,
  resolveViewportHeight,
  resolveViewportWidth,
} from "./htmlHelpers.js";
export { fetchUrlMarkup, validateFetchUrl } from "./htmlFetcher.js";
export { buildFetchedHtmlDocument, buildMarkupDocument } from "./htmlParser.js";
export {
  renderFetchedUrlToSandbox,
  renderHtmlMarkupCapture,
  renderMarkupToSandbox,
  renderUrlCapture,
} from "./htmlRenderer.js";
export { captureSandboxDocument } from "./htmlToCanvas.js";

// Typed additions for hook/component consumers (not part of the old surface).
export type {
  HtmlExportFormat,
  HtmlExportFormatOption,
  HtmlHeightPreset,
  HtmlRenderOptions,
  HtmlSelectOption,
  HtmlSourceMode,
  HtmlTheme,
  HtmlToImageDefaultSettings,
  HtmlWidthPreset,
  HtmlWidthPresetNonCustom,
} from "./htmlConstants.js";
export type { HtmlFetchedMarkup } from "./htmlFetcher.js";
export type {
  HtmlDocumentDiagnostics,
  HtmlMarkupShellOptions,
  HtmlParsedDocument,
} from "./htmlParser.js";
export type {
  HtmlAssetIssue,
  HtmlAssetIssueType,
  HtmlCaptureResult,
  HtmlSandboxSession,
  HtmlSandboxSource,
} from "./htmlRenderer.js";
export type { HtmlCanvasCapture } from "./htmlToCanvas.js";
