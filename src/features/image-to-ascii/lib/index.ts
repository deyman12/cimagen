/**
 * image-to-ascii lib barrel. Preserves the re-export surface of the former
 * src/utils/image-to-ascii/index.js (values only), plus slice-typed additions.
 */
export {
  ASCII_BACKGROUND_OPTIONS,
  ASCII_CHARSET_PRESETS,
  ASCII_EXPORT_FORMATS,
  ASCII_PREVIEW_MODE_OPTIONS,
  CONVERSION_CHARACTERS,
  DEFAULT_ASCII_SETTINGS,
  DEFAULT_SORTED_CHARSET,
  HIDDEN_INPUT_STYLE,
} from "./asciiConstants.js";
export {
  clamp,
  getCharsetString,
  getTextColorForBackground,
  getTimestamp,
  normalizeScale,
  resolveBackgroundValue,
} from "./asciiHelpers.js";
export {
  getCharsetFromPreset,
  getCharsetPresetOptions,
} from "./asciiCharacterSets.js";
export {
  getBrightnessOfChar,
  imageToAscii,
  renderAsciiToCanvas,
  sortCharsetByBrightness,
} from "./asciiRenderer.js";
export { buildAsciiMetadata } from "./asciiFormatters.js";
export { downloadAsciiImage, downloadAsciiText } from "./asciiExport.js";

// Typed additions for hook/component consumers (not part of the old surface).
export type {
  AsciiBackgroundChoice,
  AsciiCharsetPreset,
  AsciiExportFormat,
  AsciiOption,
  AsciiSettings,
} from "./asciiConstants.js";
export type {
  AsciiCanvasOptions,
  AsciiCharBrightnessOptions,
  AsciiColorRow,
  AsciiRenderOptions,
  AsciiResult,
} from "./asciiRenderer.js";
export type { AsciiMeta } from "./asciiFormatters.js";
