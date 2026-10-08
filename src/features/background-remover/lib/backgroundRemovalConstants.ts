/**
 * Background-removal constants (formerly utils/background-remover/
 * backgroundRemovalConstants.js — behavior unchanged, types added).
 */

export const PREVIEW_MAX_DIMENSION = 960;
export const PREVIEW_SEGMENTATION_DIMENSION = 640;

/** Format keys mirror shared ImageFormat (png/jpg/webp). */
export { IMAGE_EXPORT_FORMATS as EXPORT_FORMATS } from "../../../shared/lib/exportTypes.js";

export type BackgroundMode =
  | "transparent"
  | "color"
  | "gradient"
  | "blur"
  | "image";

export const BACKGROUND_MODE_OPTIONS: Array<[BackgroundMode, string]> = [
  ["transparent", "Transparent PNG"],
  ["color", "Solid color"],
  ["gradient", "Gradient"],
  ["blur", "Blur background"],
  ["image", "Replace with image"],
];

export type BackgroundRemovalTier = {
  id: string;
  label: string;
  description: string;
};

export const BACKGROUND_REMOVAL_TIERS: BackgroundRemovalTier[] = [
  {
    id: "fast",
    label: "Fast",
    // QB-3: the heuristic measures colour distance from a guessed background,
    // so "low-power devices" was only half the story — it needs a plain
    // backdrop too (measured on `reports/127`: it left 94.9% of a busy frame
    // opaque and dissolved 57.3% of a close-up into semi-transparency).
    description:
      "Colour-distance heuristic. No model to load, but it needs a plain, uniform backdrop.",
  },
  {
    id: "balanced",
    label: "Balanced",
    description:
      "The default. DeepLabV3 cutout — the only tier that gives a firm subject on a large, well-detected person or object.",
  },
  {
    id: "quality",
    label: "Quality",
    description:
      "Same model plus edge refinement. The edge gets softer and more translucent, not more complete.",
  },
  {
    id: "heavy",
    label: "Heavy",
    description:
      "Extra segmentation passes at higher cost. Measured no better than Quality.",
  },
];

export type BackgroundRemovalSettings = {
  threshold: number;
  edgeTolerance: number;
  feather: number;
  backgroundMode: BackgroundMode;
  backgroundColor: string;
  gradientFrom: string;
  gradientTo: string;
  backgroundBlur: number;
};

export type BackgroundRemovalSettingKey = keyof BackgroundRemovalSettings;

export const DEFAULT_BACKGROUND_REMOVAL_SETTINGS: BackgroundRemovalSettings = {
  threshold: 52,
  edgeTolerance: 42,
  feather: 12,
  backgroundMode: "transparent",
  backgroundColor: "#ffffff",
  gradientFrom: "#eff6ff",
  gradientTo: "#dbeafe",
  backgroundBlur: 18,
};

