/**
 * image-to-emoji-mosaic lib barrel. Preserves the re-export surface of the
 * former src/utils/image-to-emoji-mosaic/index.js (values only), plus
 * slice-typed additions for hook/component consumers.
 */
export {
  DEFAULT_EMOJI_MOSAIC_SETTINGS,
  EMOJI_BACKGROUND_OPTIONS,
  EMOJI_EXPORT_FORMATS,
  EMOJI_MATCH_MODE_OPTIONS,
  EMOJI_PREVIEW_MODE_OPTIONS,
  HIDDEN_INPUT_STYLE,
} from "./emojiConstants.js";
export {
  EMOJI_FONT_FAMILY,
  clamp,
  getBackgroundRgb,
  getEmojiPreviewStyles,
  getTimestamp,
  parseHexColor,
  rgbToHex,
  toColorMeta,
  resolveBackgroundValue,
} from "./emojiHelpers.js";
export {
  EMOJI_PRESETS,
  getEmojiDataset,
  parseCustomEmojiSet,
} from "./emojiPalette.js";
export { getEmojiPresetOptions } from "./emojiPresets.js";
export {
  createEmojiMosaic,
  createEmojiMosaicJson,
  renderEmojiMosaicCanvas,
} from "./emojiMosaicRenderer.js";
export {
  downloadEmojiImage,
  downloadEmojiJson,
  downloadEmojiText,
} from "./emojiExport.js";

// Typed additions for hook/component consumers (not part of the old surface).
export type {
  CreateEmojiMosaicOptions,
  EmojiCell,
  EmojiColorMeta,
  EmojiMatchWeights,
  EmojiMosaicResult,
  EmojiRgb,
  EmojiSample,
  EmojiSelectOption,
  EmojiSettings,
  RenderEmojiMosaicOptions,
  UpdateEmojiSetting,
} from "./emojiTypes.js";
