import {
  ASCII_CHARSET_PRESETS,
  DEFAULT_SORTED_CHARSET,
  type AsciiCharsetPreset,
} from "./asciiConstants.js";

/** Select-ready projection of ASCII_CHARSET_PRESETS (charset payload stripped). */
export function getCharsetPresetOptions(): Array<{
  value: AsciiCharsetPreset;
  label: string;
  description: string;
}> {
  return ASCII_CHARSET_PRESETS.map(({ value, label, description }) => ({
    value,
    label,
    description,
  }));
}

/** Loose `preset` keeps the historical lookup contract; unknown ids fall back. */
export function getCharsetFromPreset(preset: string): string {
  return (
    ASCII_CHARSET_PRESETS.find((entry) => entry.value === preset)?.charset ||
    DEFAULT_SORTED_CHARSET
  );
}
