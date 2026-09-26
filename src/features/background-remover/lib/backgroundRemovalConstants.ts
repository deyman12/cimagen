/**
 * Background-removal constants (formerly utils/background-remover/
 * backgroundRemovalConstants.js — behavior unchanged, types added).
 */
import type { CSSProperties } from "react";
import type { ImageFormat } from "../../../shared/lib/exportTypes.js";

export const PREVIEW_MAX_DIMENSION = 960;
export const PREVIEW_SEGMENTATION_DIMENSION = 640;

/** Format keys mirror shared ImageFormat (png/jpg/webp). */
export const EXPORT_FORMATS: Array<[ImageFormat, string]> = [
  ["png", "PNG"],
  ["jpg", "JPG"],
  ["webp", "WEBP"],
];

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
    description: "Quick local removal for previews and low-power devices.",
  },
  {
    id: "balanced",
    label: "Balanced",
    description:
      "Best default for most browser-based background removal tasks.",
  },
  {
    id: "quality",
    label: "Quality",
    description: "Adds local edge refinement for cleaner object boundaries.",
  },
  {
    id: "heavy",
    label: "Heavy",
    description:
      "Runs a higher-cost multipass refinement for slower but stronger extraction.",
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
