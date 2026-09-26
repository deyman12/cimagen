import {
  ANSI_BLOCK_CHARACTER_OPTIONS,
  ANSI_CHARSET_PRESET_OPTIONS,
  type AnsiBlockCharacterOption,
  type AnsiCharsetPreset,
  type AnsiLabeledOption,
} from "./ansiConstants.js";

const ANSI_CHARSET_MAP: Record<
  Exclude<AnsiCharsetPreset, "custom-char">,
  string
> = {
  "classic-ascii": "@%#*+=-:. ",
  "dense-shade": "█▓▒░. ",
  technical: "MNHQ$OC?7>!:-. ",
  "dot-matrix": "#xo;:,. ",
};

export function getDefaultBlockCharacter(): string {
  return ANSI_BLOCK_CHARACTER_OPTIONS[0]?.value || "█";
}

export function getBlockCharacterOptions(): AnsiBlockCharacterOption[] {
  return ANSI_BLOCK_CHARACTER_OPTIONS;
}

export function getCharsetPresetOptions(): Array<
  AnsiLabeledOption<AnsiCharsetPreset>
> {
  return ANSI_CHARSET_PRESET_OPTIONS;
}

export function resolveCharsetGlyph(
  luminance: number,
  preset: AnsiCharsetPreset,
  customChar: string,
): string {
  if (preset === "custom-char") {
    return customChar || getDefaultBlockCharacter();
  }

  const charset = ANSI_CHARSET_MAP[preset] || ANSI_CHARSET_MAP["classic-ascii"];
  const normalized = Math.min(1, Math.max(0, luminance / 255));
  const index = Math.min(
    charset.length - 1,
    Math.max(0, Math.floor(normalized * (charset.length - 1))),
  );
  return charset[index] || " ";
}
