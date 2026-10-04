import type { ImageFormat } from "../../../shared/lib/exportTypes.js";

/**
 * Shared object shapes for the watermark-tool slice. `WatermarkLayer` mirrors the
 * permissive runtime object produced by the layer factories and mutated by
 * `updateLayer`; named keys are typed for reads while the index signature keeps
 * the original bag-of-fields behaviour (used by the `{ ...layer, ... }` spreads in
 * the drawer modules).
 */
export type WatermarkLayer = {
  id: string;
  type: string;
  x: number;
  y: number;
  imageSrc?: string | null;
  text?: string;
  secondaryText?: string;
  tertiaryText?: string;
  templateCategory?: string | null;
  templateLabel?: string | null;
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: number | string;
  letterSpacing?: number;
  lineHeight?: number;
  color?: string;
  textColor?: string;
  strokeColor?: string;
  strokeWidth?: number;
  shadowColor?: string;
  shadowBlur?: number;
  shadowOffsetX?: number;
  shadowOffsetY?: number;
  align?: string;
  backgroundColor?: string;
  backgroundPadding?: number;
  backgroundRadius?: number;
  maxWidth?: number;
  rotation?: number;
  scale?: number;
  opacity?: number;
  baseWidth?: number;
  lock?: boolean;
  hidden?: boolean;
  tiled?: boolean;
  spacing?: number;
  density?: number;
  pattern?: string;
  offsetX?: number;
  offsetY?: number;
  blendMode?: string;
  flipX?: boolean;
  flipY?: boolean;
  shape?: string;
  borderWidth?: number;
  doubleBorder?: boolean;
  distressed?: boolean;
  distressLevel?: number;
  stampColor?: string;
  padding?: number;
  sealStars?: boolean;
  showBanner?: boolean;
  accentColor?: string;
  accentColorAlt?: string;
  borderColor?: string;
  iconScale?: number;
  [key: string]: string | number | boolean | null | undefined;
};

/** A stamp layer always carries a resolved colour before drawing. */
export type StampLayer = WatermarkLayer & { stampColor: string };

/** Rectangle returned by the individual watermark drawers. */
export type WatermarkRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

/** A drawer result annotated with the owning layer id (stored on `bounds`). */
export type WatermarkBound = { id: string } & WatermarkRect;

export type WatermarkRenderOptions = {
  previewMaxDimension?: number;
  selectedLayerId?: string | null;
  hideSelectedLayer?: boolean;
  showGrid?: boolean;
  guides?: { vertical?: number | null; horizontal?: number | null } | null;
  selectedBound?: WatermarkBound | null;
  computedSelectedBound?: WatermarkBound | null;
};

export type WatermarkRenderResult = {
  baseLayer: HTMLCanvasElement;
  watermarkLayer: HTMLCanvasElement;
  overlayLayer: HTMLCanvasElement;
  composite: HTMLCanvasElement;
  bounds: WatermarkBound[];
  selectedBound: WatermarkBound | null;
  selectedLayerCanvas: HTMLCanvasElement | null;
  scale: number;
};

export type WatermarkBatchOptions = {
  format?: ImageFormat;
  quality?: number;
  prefix?: string;
  /** Export-size multiplier — the same value the single-image export applies. */
  scale?: number;
};

/** A base image selected for editing/batch export. */
export type WatermarkImageItem = {
  id: string;
  src: string;
  name: string;
  size: number;
  file: File;
};

/** A gallery template (from content/watermark/templates.json). */
export type WatermarkTemplate = {
  id: string;
  label: string;
  category: string;
  type: string;
  text?: string;
  secondaryText?: string;
  tertiaryText?: string;
  shape?: string;
  thumbnail?: string | null;
  x?: number;
  y?: number;
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: number;
  letterSpacing?: number;
  lineHeight?: number;
  color?: string;
  textColor?: string;
  strokeColor?: string;
  strokeWidth?: number;
  shadowColor?: string;
  shadowBlur?: number;
  shadowOffsetX?: number;
  shadowOffsetY?: number;
  opacity?: number;
  rotation?: number;
  align?: string;
  backgroundColor?: string;
  backgroundPadding?: number;
  backgroundRadius?: number;
  maxWidth?: number;
  tiled?: boolean;
  spacing?: number;
  density?: number;
  pattern?: string;
  blendMode?: string;
  scale?: number;
  borderWidth?: number;
  doubleBorder?: boolean;
  distressed?: boolean;
  distressLevel?: number;
  stampColor?: string;
  padding?: number;
  sealStars?: boolean;
  showBanner?: boolean;
  accentColor?: string;
  accentColorAlt?: string;
  borderColor?: string;
  iconScale?: number;
  [key: string]: string | number | boolean | null | undefined;
};
