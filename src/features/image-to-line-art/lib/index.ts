/**
 * image-to-line-art lib barrel. Preserves the re-export surface of the former
 * src/utils/image-to-line-art/index.js (values only), plus slice-typed additions.
 */
export {
  DEFAULT_LINE_ART_SETTINGS,
  HIDDEN_INPUT_STYLE,
  LINE_ART_BACKGROUND_OPTIONS,
  LINE_ART_EXPORT_FORMATS,
  LINE_ART_MODE_OPTIONS,
  LINE_ART_OUTPUT_SCALE_OPTIONS,
  LINE_ART_PREVIEW_MAX_DIMENSION,
  LINE_ART_QUICK_MODES,
  LINE_ART_THICKNESS_OPTIONS,
} from "./lineArtConstants.js";
export {
  clamp,
  drawCanvasSurface,
  getPreviewSize,
  getTimestamp,
  parseHexColor,
  renderScaledSourceCanvas,
  resolveBackgroundValue,
  resolveColors,
} from "./lineArtHelpers.js";
export {
  getLineArtQuickModeById,
  getLineArtQuickModes,
} from "./lineArtPresets.js";
export { createLineArt, renderLineArtCanvas } from "./lineArtProcessor.js";
export { createLineArtExportCanvas } from "./lineArtExport.js";

// Typed additions for hook/component consumers (not part of the old surface).
export type {
  LineArtBackgroundValue,
  LineArtMode,
  LineArtOption,
  LineArtQuickMode,
  LineArtSettings,
  LineArtThickness,
} from "./lineArtConstants.js";
export type {
  LineArtProcessorOptions,
  LineArtRenderOptions,
  LineArtResult,
} from "./lineArtProcessor.js";
export type { LineArtExportOptions } from "./lineArtExport.js";
