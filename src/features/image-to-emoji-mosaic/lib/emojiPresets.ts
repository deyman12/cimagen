import { EMOJI_PRESET_OPTIONS } from "./emojiPalette.js";
import type { EmojiSelectOption } from "./emojiTypes.js";

export function getEmojiPresetOptions(): EmojiSelectOption[] {
  return EMOJI_PRESET_OPTIONS;
}
