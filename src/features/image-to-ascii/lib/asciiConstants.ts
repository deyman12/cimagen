import type { CSSProperties } from "react";

/** Charset ramp ids offered by the settings select. */
export type AsciiCharsetPreset =
  | "sorted"
  | "classic"
  | "dense"
  | "minimal"
  | "custom";

/** Background choices; `custom` routes through `settings.customBackground`. */
export type AsciiBackgroundChoice =
  | "#111318"
  | "#f8fafc"
  | "transparent"
  | "custom";

/** Export targets for this slice. `txt` bypasses the canvas pipeline. */
export type AsciiExportFormat = "txt" | "png" | "jpg" | "webp";

/** User-tunable ASCII conversion + preview settings. */
export type AsciiSettings = {
  width: number;
  height: number;
  scaleX: number;
  scaleY: number;
  brightness: number;
  contrast: number;
  sharpness: number;
  fixScaling: boolean;
  invert: boolean;
  sortChars: boolean;
  colorful: boolean;
  charsetPreset: AsciiCharsetPreset;
  charset: string;
  background: AsciiBackgroundChoice;
  customBackground: string;
  fontSize: number;
  lineHeight: number;
};

/** Option row shape shared by the charset/background selects. */
export type AsciiOption<T extends string> = {
  value: T;
  label: string;
  description: string;
};

export const CONVERSION_CHARACTERS =
  "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!\"#$%&'()*+,-./:;<=>?@[\\]^_`{|}~";

export const DEFAULT_SORTED_CHARSET =
  ".`',-:;_\"!Ii+l=r~|L]jt1T[/<>J\\^Ff{})nu?z(*7EHhPs4UYvxckZaoy#bdempq2KRBDN&35AVCX0689SgGO$wQM%W@";

export const ASCII_CHARSET_PRESETS: Array<
  AsciiOption<AsciiCharsetPreset> & { charset: string }
> = [
  {
    value: "sorted",
    label: "Sorted Default",
    description: "Matches the Python project default sorted luminance ramp.",
    charset: DEFAULT_SORTED_CHARSET,
  },
  {
    value: "classic",
    label: "Classic ASCII",
    description: "Familiar ASCII ramp from light to dark.",
    charset: " .:-=+*#%@",
  },
  {
    value: "dense",
    label: "Dense Blocks",
    description: "High-density characters for darker detailed output.",
    charset: " .,:;irsXA253hMHGS#9B&@",
  },
  {
    value: "minimal",
    label: "Minimal",
    description: "Simple sparse ramp for clearer text-art silhouettes.",
    charset: " .:-=+*#%@",
  },
  {
    value: "custom",
    label: "Custom",
    description: "Edit the character set manually.",
    charset: DEFAULT_SORTED_CHARSET,
  },
];

export const ASCII_BACKGROUND_OPTIONS: Array<
  AsciiOption<AsciiBackgroundChoice>
> = [
  {
    value: "#111318",
    label: "Terminal Dark",
    description: "Classic dark terminal background.",
  },
  {
    value: "#f8fafc",
    label: "Terminal Light",
    description: "Bright terminal canvas for print-like output.",
  },
  {
    value: "transparent",
    label: "Transparent",
    description: "Best for PNG export without background fill.",
  },
  {
    value: "custom",
    label: "Custom",
    description: "Choose any custom background color.",
  },
];

// NOTE (behavior freeze): kept as tuple pairs because AsciiExportCard destructures
// `[format, label]`; retyping as objects would change the component surface.
export const ASCII_EXPORT_FORMATS: Array<[AsciiExportFormat, string]> = [
  ["txt", "TXT"],
  ["png", "PNG"],
  ["jpg", "JPG"],
  ["webp", "WEBP"],
];

export const DEFAULT_ASCII_SETTINGS: AsciiSettings = {
  width: 72,
  height: 48,
  scaleX: 1,
  scaleY: 1,
  brightness: 1,
  contrast: 1,
  sharpness: 1,
  fixScaling: true,
  invert: false,
  sortChars: false,
  colorful: false,
  charsetPreset: "sorted",
  charset: DEFAULT_SORTED_CHARSET,
  background: "#111318",
  customBackground: "#111318",
  fontSize: 10,
  lineHeight: 1.15,
};

export const ASCII_PREVIEW_MODE_OPTIONS: Record<string, string> = {
  ascii: "ASCII Result",
  original: "Original Image",
};

export const HIDDEN_INPUT_STYLE: CSSProperties = {
  position: "absolute",
  width: "1px",
  height: "1px",
  padding: 0,
  margin: "-1px",
  overflow: "hidden",
  clip: "rect(0, 0, 0, 0)",
  whiteSpace: "nowrap",
  border: 0,
};
