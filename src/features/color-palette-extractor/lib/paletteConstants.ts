import type { CSSProperties } from "react";

/** Sort modes accepted by `sortPaletteColors` (worker palette is sorted client-side). */
export type PaletteSortMode = "prominence" | "hue" | "lightness";

/** User-tunable extraction settings (formerly DEFAULT_PALETTE_SETTINGS shape). */
export type PaletteSettings = {
  colorCount: number;
  sampleLimit: number;
  sortMode: PaletteSortMode;
  showPercentages: boolean;
};

export const DEFAULT_PALETTE_SETTINGS: PaletteSettings = {
  colorCount: 8,
  sampleLimit: 9000,
  sortMode: "prominence",
  showPercentages: true,
};

export const PALETTE_SORT_OPTIONS: Array<{
  value: PaletteSortMode;
  label: string;
  description: string;
}> = [
  {
    value: "prominence",
    label: "Prominence",
    description: "Show the most dominant colors first.",
  },
  {
    value: "hue",
    label: "Hue",
    description: "Arrange colors by their hue angle.",
  },
  {
    value: "lightness",
    label: "Lightness",
    description: "Sort colors from darker to lighter values.",
  },
];

export const PALETTE_EXPORT_FORMATS: Array<{ id: string; label: string }> = [
  { id: "hex", label: "HEX List" },
  { id: "css", label: "CSS Variables" },
  { id: "txt", label: "Download TXT" },
  { id: "json", label: "Download JSON" },
];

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
