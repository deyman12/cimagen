import { useMemo } from "react";
import { getEmojiPresetOptions } from "../lib/index.js";

export default function useEmojiPalette() {
  const presetOptions = useMemo(() => getEmojiPresetOptions(), []);

  return {
    presetOptions,
  };
}
