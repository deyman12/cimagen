/**
 * Single route registry for the SPA router (ARCH-004/005 step 1).
 * Data-only module (no JSX): paths here must stay in sync with the `href`
 * values in src/content/tools.ts, except for the routes named in
 * `nonCatalogueRoutes` below and the home page — both derived, never assumed.
 * The SEO prerender script is a consumer of
 * this file — scripts/generateSEO.js reads its source text and exits 1 if the
 * registry, the SEO rows and the catalogue disagree in either direction
 * (E2 for the JSON half, IN-06 for the catalogue half; the ledger for both is
 * tests/unit/registry-drift.test.ts).
 */

export type AppRoute = {
  path: string;
  /** Kept as plain functions so this module stays importable by plain Node. */
  loader: () => Promise<{ default: unknown }>;
};

export const appRoutes: readonly AppRoute[] = [
  { path: "/", loader: () => import("../app/HomePage.tsx") },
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
    loader: () => import("../features/metadata-viewer/index.js"),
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
    path: "/pdf-to-image",
    loader: () => import("../features/pdf-to-image/index.js"),
  },
  {
    path: "/heic-to-jpg",
    loader: () => import("../features/heic-to-jpg/index.js"),
  },
  {
    path: "/gif-maker",
    loader: () => import("../features/gif-maker/index.js"),
  },
  {
    path: "/video-frame-extractor",
    loader: () => import("../features/video-frame-extractor/index.js"),
  },
  {
    path: "/svg-converter",
    loader: () => import("../features/svg-converter/index.js"),
  },
  {
    path: "/lowres-generator",
    loader: () => import("../features/lowres-generator/index.js"),
  },
  { path: "/ocr-reader", loader: () => import("../features/ocr-reader/index.js") },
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
    path: "/image-compressor",
    loader: () => import("../features/image-compressor/index.js"),
  },
  {
    path: "/image-resizer",
    loader: () => import("../features/image-resizer/index.js"),
  },
  {
    path: "/image-splitter",
    loader: () => import("../features/image-splitter/index.js"),
  },
  {
    path: "/redact-brush",
    loader: () => import("../features/redact-brush/index.js"),
  },
  {
    path: "/collage-maker",
    loader: () => import("../features/collage-maker/index.js"),
  },
  {
    path: "/qr-code-studio",
    loader: () => import("../features/qr-code-studio/index.js"),
  },
  {
    path: "/image-adjust",
    loader: () => import("../features/image-adjust/index.js"),
  },
  {
    path: "/html-to-image",
    loader: () => import("../features/html-to-image/index.js"),
  },
  { path: "/face-blur", loader: () => import("../features/face-blur/index.js") },
  {
    path: "/advanced-cropper",
    loader: () => import("../features/advanced-cropper/index.js"),
  },
  {
    path: "/meme-generator",
    loader: () => import("../features/meme-generator/index.js"),
  },
  {
    path: "/watermark-tool",
    loader: () => import("../features/watermark-tool/index.js"),
  },
  {
    path: "/background-remover",
    loader: () => import("../features/background-remover/index.js"),
  },
  {
    path: "/image-diff-checker",
    loader: () => import("../features/image-diff-checker/index.js"),
  },
  {
    path: "/color-picker",
    loader: () => import("../features/color-picker/index.js"),
  },
  {
    path: "/image-histogram",
    loader: () => import("../features/image-histogram/index.js"),
  },
  {
    path: "/screenshot-beautifier",
    loader: () => import("../features/screenshot-beautifier/index.js"),
  },
  {
    path: "/before-after-combiner",
    loader: () => import("../features/before-after-combiner/index.js"),
  },
  {
    path: "/passport-photo-maker",
    loader: () => import("../features/passport-photo-maker/index.js"),
  },
  {
    path: "/background-blur",
    loader: () => import("../features/background-blur/index.js"),
  },
  {
    path: "/color-splash",
    loader: () => import("../features/color-splash/index.js"),
  },
  {
    path: "/photo-filters",
    loader: () => import("../features/photo-filters/index.js"),
  },
  {
    path: "/barcode-generator",
    loader: () => import("../features/barcode-generator/index.js"),
  },
  {
    path: "/bluearchive-logo",
    loader: () => import("../features/bluearchive-logo/index.js"),
  },
  {
    path: "/storage-model",
    loader: () => import("./StorageModelPage.tsx"),
  },
];

/**
 * Routes that are product surfaces rather than tools (QL-4, DEC-Q4-2).
 *
 * `routes.ts` used to answer one question — "is this `/`, or is it a tool?" —
 * and `/storage-model` breaks that shape: it is a page the app owns, with a
 * prerendered stub and a canonical URL, and it is not something the home
 * catalogue should link beside the image tools.
 *
 * The list lives in the registry, not in the build script, because a guard that
 * excludes a path by name in a script nobody reads is how an orphan becomes
 * permanent (`registry-drift.test.ts` calls that out for the home exemption).
 * What joins this list must therefore clear three arms: it is a registered route,
 * it is linked from the shipped app, and it is named in that ledger with its
 * reason. `/storage-model` is linked from the footer.
 */
export const nonCatalogueRoutes: readonly string[] = ["/storage-model"];
