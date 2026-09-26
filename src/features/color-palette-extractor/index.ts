/** Public surface of the color-palette-extractor slice (only import path from outside). */
export { default } from "./ColorPaletteExtractorPage.tsx";
export type {
  ColorPaletteExtractorViewModel,
  PalettePreviewCardProps,
  PaletteSettingsCardProps,
  PaletteExportCardProps,
} from "./hooks/useColorPaletteExtractor.js";
export type {
  OverlayBounds,
  OverlayHotspot,
  OverlayRegion,
  PaletteColor,
  PaletteInputPixel,
  PaletteResult,
  PaletteSettings,
  PaletteSortMode,
  PaletteSwatch,
  PaletteSwatchWithId,
  SampledPixel,
} from "./lib/index.js";
