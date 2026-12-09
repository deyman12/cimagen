/** Public surface of the gif-maker slice (only import path from outside). */
export { default } from "./GifMakerPage.tsx";
export type {
  GifMakerViewModel,
  GifPreviewCardProps,
  GifSettingsCardProps,
  GifExportCardProps,
} from "./hooks/useGifMaker.js";
export type { GifFramePixels, GifSizeOption } from "./lib/gifMaker.js";
