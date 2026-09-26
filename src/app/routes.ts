/**
 * Single route registry for the SPA router (ARCH-004/005 step 1).
 * Data-only module (no JSX): paths here must stay in sync with the `href`
 * values in src/content/tools.js; the SEO prerender script is the next
 * consumer to be unified (see audits/architecture/07 + roadmap).
 */

export type AppRoute = {
  path: string;
  /** Kept as plain functions so this module stays importable by plain Node. */
  loader: () => Promise<{ default: unknown }>;
};

export const appRoutes: readonly AppRoute[] = [
  { path: "/", loader: () => import("../pages/Home.jsx") },
  {
    path: "/thumbnail-creator",
    loader: () => import("../features/thumbnail-creator/index.js"),
  },
  {
    path: "/statistic-frame-creator",
    loader: () => import("../features/statistic-frame-creator/index.js"),
  },
  {
    path: "/duotone-creator",
    loader: () => import("../features/duotone-creator/index.js"),
  },
  {
    path: "/metadata-viewer",
    loader: () => import("../pages/MetadataViewer.jsx"),
  },
  {
    path: "/blackpink-creator",
    loader: () => import("../features/blackpink-creator/index.js"),
  },
  {
    path: "/wasted-creator",
    loader: () => import("../features/wasted-creator/index.js"),
  },
  {
    path: "/phlogo-creator",
    loader: () => import("../features/phlogo-creator/index.js"),
  },
  {
    path: "/paperwriter-creator",
    loader: () => import("../features/paperwriter-creator/index.js"),
  },
  {
    path: "/pokemon-card-creator",
    loader: () => import("../features/pokemon-card-creator/index.js"),
  },
  { path: "/ico-converter", loader: () => import("../features/ico-converter/index.js") },
  { path: "/pdf-converter", loader: () => import("../features/pdf-converter/index.js") },
  {
    path: "/svg-converter",
    loader: () => import("../features/svg-converter/index.js"),
  },
  {
    path: "/lowres-generator",
    loader: () => import("../features/lowres-generator/index.js"),
  },
  { path: "/ocr-reader", loader: () => import("../pages/OcrReader.jsx") },
  {
    path: "/app-icon-generator",
    loader: () => import("../features/app-icon-generator/index.js"),
  },
  {
    path: "/image-to-ascii",
    loader: () => import("../features/image-to-ascii/index.js"),
  },
  {
    path: "/image-to-pixel",
    loader: () => import("../features/image-to-pixel/index.js"),
  },
  {
    path: "/color-palette-extractor",
    loader: () => import("../features/color-palette-extractor/index.js"),
  },
  {
    path: "/image-to-emoji-mosaic",
    loader: () => import("../features/image-to-emoji-mosaic/index.js"),
  },
  {
    path: "/image-to-line-art",
    loader: () => import("../features/image-to-line-art/index.js"),
  },
  {
    path: "/image-to-ansi-art",
    loader: () => import("../features/image-to-ansi-art/index.js"),
  },
  {
    path: "/image-upscaler",
    loader: () => import("../features/image-upscaler/index.js"),
  },
  {
    path: "/html-to-image",
    loader: () => import("../pages/HtmlToImage.jsx"),
  },
  { path: "/face-blur", loader: () => import("../features/face-blur/index.js") },
  {
    path: "/advanced-cropper",
    loader: () => import("../pages/AdvancedCropper.jsx"),
  },
  {
    path: "/meme-generator",
    loader: () => import("../pages/MemeGenerator.jsx"),
  },
  {
    path: "/watermark-tool",
    loader: () => import("../pages/WatermarkTool.jsx"),
  },
  {
    path: "/background-remover",
    loader: () => import("../features/background-remover/index.js"),
  },
  {
    path: "/bluearchive-logo",
    loader: () => import("../pages/BlueArchiveLogo.jsx"),
  },
];
