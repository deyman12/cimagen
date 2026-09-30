/**
 * Barrel for the color-palette-extractor lib (formerly src/utils/color-palette-extractor).
 * Preserves the old value-export surface and adds the typed palette domain types.
 */
export {
  DEFAULT_PALETTE_SETTINGS,
  PALETTE_EXPORT_FORMATS,
  PALETTE_SORT_OPTIONS,
} from "./paletteConstants.js";
export type { PaletteSettings, PaletteSortMode } from "./paletteConstants.js";
export {
  clamp,
  colorDistance,
  createColorId,
  getTimestamp,
  sortPaletteColors,
} from "./paletteHelpers.js";
export type { PaletteResult, PaletteSwatchWithId } from "./paletteHelpers.js";
export { createPaletteWorker, sampleImagePixels } from "./paletteExtraction.js";
export type { SampledPixel, SampledPixelsResult } from "./paletteExtraction.js";
export {
  runPaletteExtraction,
  subscribePaletteWorkerCrash,
  terminatePaletteWorker,
} from "./paletteWorkerClient.js";
export type { PaletteExtractionResult } from "./paletteWorkerClient.js";
export { buildPaletteOverlayMap } from "./paletteColorMapping.js";
export type {
  OverlayBounds,
  OverlayHotspot,
  OverlayRegion,
} from "./paletteColorMapping.js";
export {
  buildPaletteCssVariables,
  buildPaletteHexList,
  buildPaletteJson,
} from "./paletteFormatters.js";
export { downloadPaletteText } from "./paletteExport.js";

// Palette wire/domain primitives shared with the worker protocol.
export type {
  Hsl,
  PaletteColor,
  PaletteInputPixel,
  PaletteSwatch,
  PaletteWorkerRequest,
  PaletteWorkerResponse,
  Rgb,
} from "../../../shared/workers/protocol.js";
