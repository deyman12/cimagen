import type { ImageFormat } from "../../../shared/lib/exportTypes.js";

/** Supported crop-mask shapes (matches CROP_SHAPE_OPTIONS keys). */
export type CropShape =
  | "rectangle"
  | "circle"
  | "triangle"
  | "star"
  | "polygon"
  | "heart"
  | "full";

/** One aspect-ratio preset rendered by CropTypeCard. */
export interface CropAspectPreset {
  key: string;
  label: string;
  /** null means "free" (no enforced ratio). */
  ratio: number | null;
  iconKey: string;
}

/** Full set of user-tunable cropper settings held in the view model. */
export interface CropSettings {
  aspectKey: string;
  shape: CropShape;
  zoom: number;
  rotation: number;
  offsetX: number;
  offsetY: number;
  flipX: boolean;
  flipY: boolean;
  polygonSides: number;
  showGrid: boolean;
  showSafeArea: boolean;
  transparentBackground: boolean;
  backgroundColor: string;
  outputWidth: number;
  scaleMultiplier: number;
}

/** Keys of CropSettings whose value is a boolean toggle. */
export type BooleanCropSettingKey = {
  [K in keyof CropSettings]-?: CropSettings[K] extends boolean ? K : never;
}[keyof CropSettings];

export const PREVIEW_MAX_WIDTH = 820;
export const PREVIEW_MAX_HEIGHT = 560;
export const ZOOM_MIN = 0.5;
export const ZOOM_MAX = 3;
export const ZOOM_STEP = 0.05;
export const WHEEL_ZOOM_STEP = 0.035;
export const PINCH_ZOOM_DIVISOR = 320;
export const PINCH_ZOOM_MAX_DELTA = 0.12;
export const OFFSET_SYNC_EPSILON = 0.0005;

export const EXPORT_FORMATS: Array<[ImageFormat, string]> = [
  ["png", "PNG"],
  ["jpg", "JPG"],
  ["webp", "WEBP"],
];

export const CROP_SHAPE_OPTIONS: Array<[CropShape, string]> = [
  ["rectangle", "Rectangle"],
  ["circle", "Circle"],
  ["triangle", "Triangle"],
  ["star", "Star"],
  ["polygon", "Polygon"],
  ["heart", "Heart"],
  ["full", "Full"],
];

export const DEFAULT_CROP_SETTINGS: CropSettings = {
  aspectKey: "square",
  shape: "rectangle",
  zoom: 1,
  rotation: 0,
  offsetX: 0,
  offsetY: 0,
  flipX: false,
  flipY: false,
  polygonSides: 6,
  showGrid: true,
  showSafeArea: false,
  transparentBackground: false,
  backgroundColor: "#ffffff",
  outputWidth: 1200,
  scaleMultiplier: 1,
};

export const CROP_ASPECT_PRESETS: CropAspectPreset[] = [
  { key: "free", label: "Free", ratio: null, iconKey: "crop" },
  { key: "square", label: "Square", ratio: 1, iconKey: "square" },
  { key: "3:4", label: "3:4", ratio: 3 / 4, iconKey: "portrait" },
  { key: "3:2", label: "3:2", ratio: 3 / 2, iconKey: "landscape" },
  { key: "16:9", label: "16:9", ratio: 16 / 9, iconKey: "landscape" },
  {
    key: "instagram-square",
    label: "Instagram Square",
    ratio: 1,
    iconKey: "instagram",
  },
  {
    key: "instagram-portrait",
    label: "Instagram Portrait",
    ratio: 4 / 5,
    iconKey: "instagram",
  },
  {
    key: "instagram-story",
    label: "Instagram Story",
    ratio: 9 / 16,
    iconKey: "instagram",
  },
  {
    key: "facebook-post",
    label: "Facebook Post",
    ratio: 1.91,
    iconKey: "facebook",
  },
  {
    key: "facebook-cover",
    label: "Facebook Cover",
    ratio: 820 / 312,
    iconKey: "facebook",
  },
  {
    key: "pinterest-post",
    label: "Pinterest Post",
    ratio: 2 / 3,
    iconKey: "panel",
  },
  {
    key: "twitter-post",
    label: "Twitter Post",
    ratio: 16 / 9,
    iconKey: "twitter",
  },
  {
    key: "twitter-header",
    label: "Twitter Header",
    ratio: 3,
    iconKey: "twitter",
  },
  {
    key: "youtube-thumbnail",
    label: "YouTube Thumbnail",
    ratio: 16 / 9,
    iconKey: "youtube",
  },
  { key: "tiktok", label: "TikTok", ratio: 9 / 16, iconKey: "mobile" },
  { key: "ebay", label: "eBay", ratio: 1, iconKey: "shopping-bag" },
  { key: "shopify", label: "Shopify", ratio: 4 / 5, iconKey: "store" },
  { key: "amazon", label: "Amazon", ratio: 1, iconKey: "package" },
  { key: "shopee", label: "Shopee", ratio: 1, iconKey: "shopping-bag" },
  {
    key: "facebook-marketplace",
    label: "Facebook Marketplace",
    ratio: 1,
    iconKey: "facebook",
  },
  {
    key: "linkedin-header",
    label: "LinkedIn Header",
    ratio: 4,
    iconKey: "linkedin",
  },
  {
    key: "linkedin-square",
    label: "LinkedIn Square",
    ratio: 1,
    iconKey: "linkedin",
  },
];
