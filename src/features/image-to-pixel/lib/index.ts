/**
 * image-to-pixel lib barrel. Preserves the re-export surface of the former
 * src/utils/image-to-pixel/index.js (values only), plus slice-typed additions.
 */
export {
  COLOR_COUNT_OPTIONS,
  DEFAULT_PIXEL_SETTINGS,
  HIDDEN_INPUT_STYLE,
  OUTPUT_SCALE_OPTIONS,
  PIXEL_BACKGROUND_OPTIONS,
  PIXEL_DITHERING_OPTIONS,
  PIXEL_OUTLINE_OPTIONS,
  PIXEL_PREVIEW_MAX_EDGE,
  PIXEL_SIZE_OPTIONS,
} from "./pixelConstants.js";
export {
  clamp,
  drawCanvasSurface,
  getTimestamp,
  readFileAsDataUrl,
  resolveBackgroundValue,
} from "./pixelHelpers.js";
export { PALETTE_PRESETS, PALETTE_PRESET_OPTIONS } from "./pixelPalettes.js";
export {
  COLOR_COUNT_OPTIONS as PIXEL_COLOR_COUNT_OPTIONS,
  OUTPUT_SCALE_OPTIONS as PIXEL_OUTPUT_SCALE_OPTIONS,
  PALETTE_PRESETS as PIXEL_PALETTE_PRESETS,
  PIXEL_SIZE_OPTIONS as PIXEL_PIXEL_SIZE_OPTIONS,
  createPixelArt,
  createPixelPreviewOriginalCanvas,
  renderPixelArtCanvas,
} from "./pixelConverter.js";
export {
  createPixelJson,
  createPixelSvg,
  exportPixelBlob,
  exportPixelCanvas,
} from "./pixelExport.js";
export { getPaletteDisplayName } from "./pixelFormatters.js";

// Typed additions for hook/component consumers (not part of the old surface).
export type { PixelSettings } from "./pixelConstants.js";
export type { PixelColor, Rgb } from "./pixelHelpers.js";
export type {
  PixelArt,
  PixelConvertOptions,
  RenderPixelArtOptions,
} from "./pixelConverter.js";
