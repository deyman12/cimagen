/**
 * Shared domain types for the image-to-emoji-mosaic slice.
 * Type-only module (no runtime imports) so any lib/hook/component can consume
 * it without introducing import cycles.
 */
import type { ImageSource } from "../../../shared/lib/canvasUtils.js";

/** Red/green/blue triple, ordered and fixed-length. */
export type EmojiRgb = [number, number, number];

/** An emoji with precomputed color metadata used for matching. */
export type EmojiColorMeta = {
  emoji: string;
  rgb: EmojiRgb;
  luminance: number;
  saturation: number;
  hue: number;
  category: string;
};

/** A sampled tile color block, shaped for the scoring functions. */
export type EmojiSample = {
  r: number;
  g: number;
  b: number;
  alpha: number;
  luminance: number;
  saturation: number;
  hue: number;
};

/** A single grid cell in a rendered mosaic. */
export type EmojiCell = {
  emoji: string;
  isEmpty: boolean;
  rgb: EmojiRgb;
  alpha: number;
  match?: { category: string; luminance: number };
};

/** Result of building a mosaic; `rows` is the trimmed/untrimmed grid. */
export type EmojiMosaicResult = {
  rows: EmojiCell[][];
  columns: number;
  rowCount: number;
  text: string;
  emojiCount?: number;
  datasetSize?: number;
  background?: string;
  sourceWidth?: number;
  sourceHeight?: number;
};

/** Full mosaic settings managed by the top-level hook. */
export type EmojiSettings = {
  tileSize: number;
  columns: number;
  rows: number;
  samplingDensity: number;
  preset: string;
  customEmojiSet: string;
  matchMode: string;
  background: string;
  customBackground: string;
  preserveAspectRatio: boolean;
  invertBrightness: boolean;
  trimEmptyBorders: boolean;
  lineHeight: number;
  luminanceWeight: number;
  brightnessWeight: number;
  saturationWeight: number;
};

/** Options accepted by createEmojiMosaic (all settings are optional overrides). */
export type CreateEmojiMosaicOptions = Partial<EmojiSettings> & {
  aspectCompensation?: number;
  transparentThreshold?: number;
};

/** Canvas render/export options shared by renderEmojiMosaicCanvas/download. */
export type RenderEmojiMosaicOptions = {
  fontSize?: number;
  lineHeight?: number;
  background?: string;
  padding?: number;
};

/** Scoring weights consumed by the match engine. */
export type EmojiMatchWeights = {
  luminanceWeight?: number;
  brightnessWeight?: number;
  saturationWeight?: number;
};

/** Option descriptor for {label,value,description} selects. */
export type EmojiSelectOption = {
  value: string;
  label: string;
  description: string;
};

/** Single-key updater handed to the settings sub-controls. */
export type UpdateEmojiSetting = <K extends keyof EmojiSettings>(
  key: K,
  value: EmojiSettings[K],
) => void;

export type { ImageSource };
