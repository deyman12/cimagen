/**
 * image-to-ansi-art lib barrel. Preserves the re-export surface of the former
 * src/utils/image-to-ansi-art/index.js (values only), plus slice-typed additions.
 */
export {
  ANSI_BACKGROUND_OPTIONS,
  ANSI_BLOCK_CHARACTER_OPTIONS,
  ANSI_CHARSET_PRESET_OPTIONS,
  ANSI_COLOR_MODE_OPTIONS,
  ANSI_COLUMN_PRESETS,
  ANSI_OUTPUT_FORMAT_OPTIONS,
  ANSI_PREVIEW_MODE_OPTIONS,
  ANSI_RENDER_MODE_OPTIONS,
  ANSI_TERMINAL_THEME_OPTIONS,
  DEFAULT_ANSI_SETTINGS,
  HIDDEN_INPUT_STYLE,
} from "./ansiConstants.js";
export {
  clamp,
  getBackgroundRgb,
  getTerminalThemeConfig,
  getTimestamp,
  parseHexColor,
  resolveBackgroundValue,
  rgbToHex,
} from "./ansiHelpers.js";
export {
  getDefaultBlockCharacter,
  getBlockCharacterOptions,
} from "./ansiCharacterSets.js";
export {
  getCharsetPresetOptions,
  resolveCharsetGlyph,
} from "./ansiCharacterSets.js";
export { mapColor } from "./ansiPalette.js";
export { buildAnsiText, formatAnsiOutput } from "./ansiFormatters.js";
export { createAnsiArt, renderAnsiArtCanvas } from "./ansiRenderer.js";
export {
  downloadAnsiPreviewImage,
  downloadAnsiText,
  getAnsiClipboardText,
} from "./ansiExport.js";

// Typed additions for hook/component consumers (not part of the old surface).
export type {
  AnsiBackgroundValue,
  AnsiBlockCharacterOption,
  AnsiCharsetPreset,
  AnsiColorMode,
  AnsiLabeledOption,
  AnsiOutputFormat,
  AnsiPreviewModeName,
  AnsiRenderMode,
  AnsiRenderSettings,
  AnsiSettings,
  AnsiTerminalTheme,
  AnsiTerminalThemeName,
} from "./ansiConstants.js";
export type { AnsiRgb } from "./ansiHelpers.js";
export type { AnsiColor } from "./ansiPalette.js";
export type { AnsiCell } from "./ansiFormatters.js";
export type {
  AnsiArtRenderOptions,
  AnsiArtResult,
  AnsiPreviewRenderOptions,
} from "./ansiRenderer.js";
export type { AnsiClipboardMode } from "./ansiExport.js";
