import type { ImageFormat } from "../../../shared/lib/exportTypes.js";

/**
 * html-to-image slice constants. Behavior frozen from the former
 * src/utils/html-to-image/htmlConstants.js; only types added.
 */

/** Source mode accepted by the renderer (paste markup vs. fetch a URL). */
export type HtmlSourceMode = "html" | "url";

/** Visual theme applied to the presentation canvas shell. */
export type HtmlTheme = "light" | "dark";

/** Export formats supported by the shared download pipeline. */
export type HtmlExportFormat = ImageFormat;

/** One export button: [format key, human label]. */
export type HtmlExportFormatOption = [HtmlExportFormat, string];

export type HtmlWidthPreset =
  | "desktop1920"
  | "desktop1440"
  | "tablet768"
  | "mobile375"
  | "mobile320"
  | "custom";

/** Width presets that map directly to a numeric screen width. */
export type HtmlWidthPresetNonCustom = Exclude<HtmlWidthPreset, "custom">;

export type HtmlHeightPreset = "800" | "900" | "1080" | "1400" | "custom";

/** Generic option row consumed by HtmlSelect (mirrors CreatorSelectOption). */
export type HtmlSelectOption<T extends string> = {
  value: T;
  label: string;
  description?: string;
};

/** Live settings state shape (used by the viewport/renderer hooks). */
export type HtmlRenderOptions = {
  width: number;
  height: number;
  scaleFactor: number;
  delay: number;
  padding: number;
  backgroundColor: string;
  theme: HtmlTheme;
  deviceFrame: boolean;
  shadow: boolean;
  fullPage: boolean;
};

/** Initial settings shape for the top-level hook. */
export type HtmlToImageDefaultSettings = {
  sourceMode: HtmlSourceMode;
  widthPreset: HtmlWidthPreset;
  customWidth: number;
  heightPreset: HtmlHeightPreset;
  customHeight: number;
  scaleFactor: number;
  delay: number;
  padding: number;
  backgroundColor: string;
  theme: HtmlTheme;
  deviceFrame: boolean;
  shadow: boolean;
  fullPage: boolean;
};

export const HTML_SCREEN_PRESETS: Record<HtmlWidthPresetNonCustom, number> = {
  desktop1920: 1920,
  desktop1440: 1440,
  tablet768: 768,
  mobile375: 375,
  mobile320: 320,
};

export const VIEWPORT_WIDTH_OPTIONS: Array<HtmlSelectOption<HtmlWidthPreset>> = [
  {
    value: "desktop1920",
    label: "Desktop 1920",
    description: "Large monitor capture",
  },
  {
    value: "desktop1440",
    label: "Desktop 1440",
    description: "Laptop and web hero",
  },
  {
    value: "tablet768",
    label: "Tablet 768",
    description: "Tablet portrait preview",
  },
  {
    value: "mobile375",
    label: "Mobile 375",
    description: "Common phone width",
  },
  {
    value: "mobile320",
    label: "Mobile 320",
    description: "Compact phone width",
  },
  { value: "custom", label: "Custom width", description: "Set your own width" },
];

export const VIEWPORT_HEIGHT_OPTIONS: Array<HtmlSelectOption<HtmlHeightPreset>> =
  [
    { value: "800", label: "800 px", description: "Short viewport" },
    { value: "900", label: "900 px", description: "Balanced default" },
    { value: "1080", label: "1080 px", description: "Tall screen" },
    { value: "1400", label: "1400 px", description: "Long landing page" },
    {
      value: "custom",
      label: "Custom height",
      description: "Set your own height",
    },
  ];

export const THEME_OPTIONS: Array<HtmlSelectOption<HtmlTheme>> = [
  { value: "light", label: "Light", description: "Neutral canvas shell" },
  {
    value: "dark",
    label: "Dark",
    description: "Dark shell and browser chrome",
  },
];

export const SOURCE_MODE_OPTIONS: Array<HtmlSelectOption<HtmlSourceMode>> = [
  { value: "html", label: "HTML Input" },
  { value: "url", label: "URL" },
];

export const EXPORT_FORMATS: Array<HtmlExportFormatOption> = [
  ["png", "PNG"],
  ["jpg", "JPG"],
  ["webp", "WEBP"],
];

export const DEFAULT_HTML_TO_IMAGE_SETTINGS: HtmlToImageDefaultSettings = {
  sourceMode: "html",
  widthPreset: "desktop1440",
  customWidth: 1280,
  heightPreset: "900",
  customHeight: 900,
  scaleFactor: 1,
  delay: 160,
  padding: 32,
  backgroundColor: "#f8fafc",
  theme: "light",
  deviceFrame: false,
  shadow: true,
  fullPage: false,
};

export const SAMPLE_HTML_PATH = "samples/dummy-raw-html.html";
