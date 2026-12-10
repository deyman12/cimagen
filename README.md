# CimaGen

Static client-side image processing toolkit of 50 browser tools built with
React 19, TypeScript and Vite 7, deployed to GitHub Pages. Each route exposes a
focused browser tool for image transformation, export, inspection, or
generation. All image data is processed entirely in the browser — files are
never uploaded.

Live site: [https://motebaya.github.io/cimagen/](https://motebaya.github.io/cimagen/)

**Version / generation:** Gen 2, `2.0.0` ([CHANGELOG.md](CHANGELOG.md)) — the Gen
2 baseline, not a tagged release: the repository has no version tags and the live
site tracks `main`, which deploys whenever the gates pass.
Gen 2 is an architectural generation: the whole source tree moved to strict
TypeScript feature slices; behavior was preserved, not reinvented.

**Documentation:** [docs/](docs/README.md) —
[architecture](docs/architecture.md) ·
[development](docs/development.md) ·
[deployment](docs/deployment.md) ·
[offline expectations](docs/offline.md) ·
[dependency load](docs/dependency-load.md) ·
[contributing](docs/contributing.md) ·
[release process](docs/release-process.md)

## Overview

CimaGen is a route-based single-page application that groups a broad set of browser-local imaging utilities behind a shared UI and export workflow. Files are decoded with standard web APIs, rendered through Canvas or tool-specific pipelines, and exported directly from memory through `Blob` and `ObjectURL` downloads.

The project is intentionally designed around static hosting. It does not depend on a backend image queue, remote render service, or upload-first workflow.

## Features

- Client-side image processing and export with no server-side render pipeline.
- Tool coverage across meme generation, watermarking, OCR, metadata inspection, palette extraction, line-art conversion, upscaling, file-size compression, batch resizing, tone adjustment, format conversion, PDF assembly, and logo composition.
- Mixed processing strategies depending on the route: Canvas pixel work, worker-backed transforms, OCR, metadata parsing, ZIP packaging, PDF generation, and browser-side model inference.
- Export targets including PNG, JPG, WEBP, SVG, TXT, JSON, PDF, ICO, and ZIP.
- Static deployment on GitHub Pages with route-level code splitting.
- Offline-capable usage after the initial application shell and route-specific assets have been cached.

## Tools Showcase

| No | Preview | Tool | Description | Link |
|--- |--------|------|-------------|------|
| 1 | <img src="public/images/sample_thumbnail_creator.webp" alt="Thumbnail Generator" width="120"> | Thumbnail Generator | Generate thumbnail images with centered text and colored backgrounds. Perfect for blog posts, social media, and content previews. | [Open](https://motebaya.github.io/cimagen/thumbnail-creator) |
| 2 | <img src="public/images/sample_statistic_frame.webp" alt="Statistic Frame Generator" width="120"> | Statistic Frame Generator | Create statistic overlay frames on background images with customizable text. Great for sharing achievement milestones. | [Open](https://motebaya.github.io/cimagen/statistic-frame-creator) |
| 3 | <img src="public/images/sample_duotone.webp" alt="Duotone Generator" width="120"> | Duotone Generator | Convert images into a Pink x Green duotone effect. Choose from multiple filter modes including Classic, Reverse, and combined variants. | [Open](https://motebaya.github.io/cimagen/duotone-creator) |
| 4 | <img src="public/images/sample_metadata_exif.webp" alt="Metadata Viewer" width="120"> | Metadata Viewer | Extract and view EXIF metadata from images. Check GPS location, camera info, and download cleaned images without metadata. | [Open](https://motebaya.github.io/cimagen/metadata-viewer) |
| 5 | <img src="public/images/sample_blackpink.webp" alt="Blackpink Text" width="120"> | Blackpink Text | Create pink text on black background with border effect. Perfect for stylish text graphics and social media posts. | [Open](https://motebaya.github.io/cimagen/blackpink-creator) |
| 6 | <img src="public/images/sample_wasted.webp" alt="Wasted Generator" width="120"> | Wasted Generator | Add GTA-style `wasted` overlay to your images. Converts to grayscale and adds the iconic red text effect. | [Open](https://motebaya.github.io/cimagen/wasted-creator) |
| 7 | <img src="public/images/sample_phlogo.webp" alt="P*or*n Hub Logo" width="120"> | P\*or\*n Hub Logo | Create custom logo with white text, orange box, and rounded image. Parody generator for memes and jokes. | [Open](https://motebaya.github.io/cimagen/phlogo-creator) |
| 8 | <img src="public/images/sample_paperwritter.webp" alt="Paper Writer" width="120"> | Paper Writer | Convert text to handwritten-style paper pages. Automatically splits long text into multiple lined paper sheets. | [Open](https://motebaya.github.io/cimagen/paperwriter-creator) |
| 9 | <img src="public/images/sample_bluearchive_logo.webp" alt="BlueArchive Logo Generator" width="120"> | BlueArchive Logo Generator | Generate Blue Archive style logos locally with editable text, transparent mode, and linked decorative positioning controls. | [Open](https://motebaya.github.io/cimagen/bluearchive-logo) |
| 10 | <img src="public/images/sample_pokemoncard.webp" alt="Pokemon Card" width="120"> | Pokemon Card | Create custom Pokemon-style trading cards. Choose from 4 templates with smart image cropping and text layout. | [Open](https://motebaya.github.io/cimagen/pokemon-card-creator) |
| 11 | <img src="public/images/sample_image_to_ico.webp" alt="Image to ICO" width="120"> | Image to ICO | Convert images to `.ico` format with multiple sizes. Perfect for creating favicons with automatic square cropping. | [Open](https://motebaya.github.io/cimagen/ico-converter) |
| 12 | <img src="public/images/sample_image_to_pdf.webp" alt="Image to PDF" width="120"> | Image to PDF | Convert multiple images to a single PDF document. Drag to reorder, rotate pages, and customize layout settings. | [Open](https://motebaya.github.io/cimagen/pdf-converter) |
| 13 | <img src="public/images/sample_image_to_svg.webp" alt="Image to SVG" width="120"> | Image to SVG | Convert raster images to vector SVG format. Choose between Logo mode (clean) or Photo mode (posterized). | [Open](https://motebaya.github.io/cimagen/svg-converter) |
| 14 | <img src="public/images/sample_lowress.webp" alt="Low-Res Generator" width="120"> | Low-Res Generator | Simulate realistic low-quality degraded images with JPEG artifacts, blur, and color reduction. Compare before and after. | [Open](https://motebaya.github.io/cimagen/lowres-generator) |
| 15 | <img src="public/images/sample_imageocr.webp" alt="Image OCR Reader" width="120"> | Image OCR Reader | Extract text from images using optical character recognition. Supports English and Indonesian with preprocessing. | [Open](https://motebaya.github.io/cimagen/ocr-reader) |
| 16 | <img src="public/images/sample_appicons.webp" alt="App Icon Generator" width="120"> | App Icon Generator | Generate Android and iOS app icons with proper directory structure. Includes adaptive icons, round icons, and all required sizes. | [Open](https://motebaya.github.io/cimagen/app-icon-generator) |
| 17 | <img src="public/images/sample_image_to_ascii.webp" alt="Image to ASCII" width="120"> | Image to ASCII | Convert uploaded images into ASCII art with live preview, brightness and contrast controls, custom charsets, and TXT or image export. | [Open](https://motebaya.github.io/cimagen/image-to-ascii) |
| 18 | <img src="public/images/sample_image_to_pixel.webp" alt="Image to Pixel" width="120"> | Image to Pixel | Turn photos into pixel art with palette presets, dithering, outlines, grid overlay, nearest-neighbor scaling, and PNG or SVG export. | [Open](https://motebaya.github.io/cimagen/image-to-pixel) |
| 19 | <img src="public/images/sample_color_palette_extractor.webp" alt="Color Palette Extractor" width="120"> | Color Palette Extractor | Extract dominant colors from images, inspect HEX/RGB/HSL metadata, and export clean palette lists or JSON from a worker-backed pipeline. | [Open](https://motebaya.github.io/cimagen/color-palette-extractor) |
| 20 | <img src="public/images/sample_image_to_emoji.webp" alt="Image to Emoji Mosaic" width="120"> | Image to Emoji Mosaic | Convert images into emoji mosaics with preset libraries, custom emoji sets, grid controls, text export, and rendered image downloads. | [Open](https://motebaya.github.io/cimagen/image-to-emoji-mosaic) |
| 21 | <img src="public/images/sample_image_to_line_art.webp" alt="Image to Line Art" width="120"> | Image to Line Art | Extract clean edges, sketch-like contours, or stencil-style line art with live threshold tuning, cleanup controls, and high-resolution export. | [Open](https://motebaya.github.io/cimagen/image-to-line-art) |
| 22 | <img src="public/images/sample_image_to_ansi_art.webp" alt="Image to ANSI Art" width="120"> | Image to ANSI Art | Render images into terminal-ready ANSI blocks with truecolor, 256-color, grayscale, or monochrome modes plus copyable console output. | [Open](https://motebaya.github.io/cimagen/image-to-ansi-art) |
| 23 | <img src="public/images/sample_image_upscaler.webp" alt="Image Upscaler" width="120"> | Image Upscaler | Upscale images with classic interpolation or an enhanced detail recovery mode (the enhanced modes ask before fetching their model weights, and keep them on the device) while keeping preview rendering lightweight. | [Open](https://motebaya.github.io/cimagen/image-upscaler) |
| 24 | <img src="public/images/sample_html_toimage.webp" alt="HTML to Image" width="120"> | HTML to Image | Render pasted HTML or same-origin pages into exportable screenshots with viewport presets, device framing, padding, and shadow. | [Open](https://motebaya.github.io/cimagen/html-to-image) |
| 25 | <img src="public/images/sample_face_blur.webp" alt="Face Blur Tool" width="120"> | Face Blur Tool | Detect faces offline, click which regions stay blurred, and export image-safe results with blur, pixelate, or mosaic masking. | [Open](https://motebaya.github.io/cimagen/face-blur) |
| 26 | <img src="public/images/sample_advanced_cropper.webp" alt="Advanced Cropper" width="120"> | Advanced Cropper | Crop with aspect templates, shaped masks, zoom, rotation, drag repositioning, and export-ready background options. | [Open](https://motebaya.github.io/cimagen/advanced-cropper) |
| 27 | <img src="public/images/sample_meme_generator.webp" alt="Meme Generator" width="120"> | Meme Generator | Choose a classic meme template, add draggable text or sticker layers, auto-fit captions, and export your finished meme offline. | [Open](https://motebaya.github.io/cimagen/meme-generator) |
| 28 | <img src="public/images/sample_watermark_tool.webp" alt="Watermark Tool" width="120"> | Watermark Tool | Apply text, image, tiled, and template watermarks with drag controls, layer editing, and batch ZIP export in a wider editor layout. | [Open](https://motebaya.github.io/cimagen/watermark-tool) |
| 29 | <img src="public/images/sample_background_remover.webp" alt="Background Remover" width="120"> | Background Remover | Remove image backgrounds offline with a worker-based segmentation pipeline, then export transparent or replaced-background versions. | [Open](https://motebaya.github.io/cimagen/background-remover) |
| 30 | <img src="public/images/sample_image_compressor.webp" alt="Image Compressor" width="120"> | Image Compressor | Compress an image toward a target file size by searching encoder quality and, when needed, image dimensions. Download as JPG, WebP, or PNG. | [Open](https://motebaya.github.io/cimagen/image-compressor) |
| 31 | <img src="public/images/sample_image_resizer.webp" alt="Image Resizer" width="120"> | Image Resizer | Resize a batch of images to exact pixels or a shared percentage, keep each file's own shape, and download one ZIP as PNG, JPG, or WebP. | [Open](https://motebaya.github.io/cimagen/image-resizer) |
| 32 | <img src="public/images/sample_image_splitter.webp" alt="Image Splitter" width="120"> | Image Splitter | Split an image into a grid of tiles — carousel rows, story strips, or up to 3×3 — preview each tile, download tiles one by one, or grab the whole set as a ZIP. | [Open](https://motebaya.github.io/cimagen/image-splitter) |
| 33 | <img src="public/images/sample_redact_brush.webp" alt="Redact Brush" width="120"> | Redact Brush | Drag rectangles over faces, plates, or text and hide them with pixelate, blur, or a solid fill. Exports at full resolution; the guide outlines are never exported. | [Open](https://motebaya.github.io/cimagen/redact-brush) |
| 34 | <img src="public/images/sample_collage_maker.webp" alt="Collage Maker" width="120"> | Collage Maker | Combine up to nine images into a grid, row, or column collage with adjustable gaps and background color, exported as one image. | [Open](https://motebaya.github.io/cimagen/collage-maker) |
| 35 | <img src="public/images/sample_qr_code_studio.webp" alt="QR Code Studio" width="120"> | QR Code Studio | Create QR codes from any text or link with custom colors and sizes, and scan QR codes from uploaded or pasted images — all on the device. | [Open](https://motebaya.github.io/cimagen/qr-code-studio) |
| 36 | <img src="public/images/sample_image_adjust.webp" alt="Image Adjust" width="120"> | Image Adjust | Adjust white balance, brightness, contrast, saturation, and hue in one pass, then download the result at its original size as PNG, JPG, or WebP. | [Open](https://motebaya.github.io/cimagen/image-adjust) |
| 37 | <img src="public/images/sample_pdf_to_image.webp" alt="PDF to Image" width="120"> | PDF to Image | Render every page of a PDF to a PNG or JPG image at a selectable scale from 72 to 216 DPI. Download pages one by one, or all together as a ZIP. | [Open](https://motebaya.github.io/cimagen/pdf-to-image) |
| 38 | <img src="public/images/sample_heic_to_jpg.webp" alt="HEIC to JPG" width="120"> | HEIC to JPG | Convert HEIC or HEIF photos — the format iPhones save — to JPG, PNG, or WebP at full size, decoded entirely in the browser. | [Open](https://motebaya.github.io/cimagen/heic-to-jpg) |
| 39 | <img src="public/images/sample_gif_maker.webp" alt="GIF Maker" width="120"> | GIF Maker | Turn a queue of up to thirty images into one animated GIF with a custom frame delay, an output-size cap, and a loop toggle. | [Open](https://motebaya.github.io/cimagen/gif-maker) |
| 40 | <img src="public/images/sample_video_frame_extractor.webp" alt="Video Frame Extractor" width="120"> | Video Frame Extractor | Capture still frames from a video at chosen timestamps, by slider or percentage presets, and download them one by one or as a ZIP. | [Open](https://motebaya.github.io/cimagen/video-frame-extractor) |
| 41 | <img src="public/images/sample_image_diff_checker.webp" alt="Image Diff Checker" width="120"> | Image Diff Checker | Compare two images pixel by pixel with an adjustable threshold: changed pixels are highlighted over the dimmed original, with the changed share, mean difference, and changed region measured. | [Open](https://motebaya.github.io/cimagen/image-diff-checker) |
| 42 | <img src="public/images/sample_color_picker.webp" alt="Color Picker" width="120"> | Color Picker | Pick the exact color of any pixel with a zoom loupe: HEX, RGB and HSL readouts with copy buttons, plus a sample history exportable as a palette strip. | [Open](https://motebaya.github.io/cimagen/color-picker) |
| 43 | <img src="public/images/sample_image_histogram.webp" alt="Image Histogram" width="120"> | Image Histogram | Read an image's RGB and luminance histograms with per-channel mean, spread, and shadow/highlight clipping, and export the chart as a PNG. | [Open](https://motebaya.github.io/cimagen/image-histogram) |
| 44 | <img src="public/images/sample_screenshot_beautifier.webp" alt="Screenshot Beautifier" width="120"> | Screenshot Beautifier | Place a screenshot on a styled backdrop with gradient or solid colour, padding, rounded corners, and a soft shadow, and export a presentation-ready PNG. | [Open](https://motebaya.github.io/cimagen/screenshot-beautifier) |
| 45 | <img src="public/images/sample_before_after_combiner.webp" alt="Before/After Combiner" width="120"> | Before/After Combiner | Combine two images into one side-by-side, stacked, or split-view frame with optional Before and After labels, and export it as a PNG. | [Open](https://motebaya.github.io/cimagen/before-after-combiner) |
| 46 | <img src="public/images/sample_passport_photo_maker.webp" alt="Passport Photo Maker" width="120"> | Passport Photo Maker | Make an Indonesian passport photo (pas foto) at 2x3, 3x4, or 4x6 cm with the background replaced by red, blue, or white, plus a tiled 4R print sheet. | [Open](https://motebaya.github.io/cimagen/passport-photo-maker) |
| 47 | <img src="public/images/sample_background_blur.webp" alt="Background Blur" width="120"> | Background Blur | Keep the subject sharp and blur the background behind it, with blur strength and an optional background dim, reusing the background remover's segmentation. | [Open](https://motebaya.github.io/cimagen/background-blur) |
| 48 | <img src="public/images/sample_color_splash.webp" alt="Color Splash" width="120"> | Color Splash | Keep one colour in full and turn the rest of the photo greyscale: pick the colour, click the photo to sample it, and tune the hue tolerance and saturation floor. | [Open](https://motebaya.github.io/cimagen/color-splash) |
| 49 | <img src="public/images/sample_photo_filters.webp" alt="Photo Filters" width="120"> | Photo Filters | Apply a curated preset look — sepia, noir, vintage, fade, warm, or cool — with one intensity slider blending the result back toward the original. | [Open](https://motebaya.github.io/cimagen/photo-filters) |
| 50 | <img src="public/images/sample_barcode_generator.webp" alt="Barcode Generator" width="120"> | Barcode Generator | Generate a scannable CODE128 or EAN-13 barcode from text or digits, with bar width, height and human-readable text controls, and export it as PNG or SVG. | [Open](https://motebaya.github.io/cimagen/barcode-generator) |

## How It Works

The application is a static SPA served from GitHub Pages. A typical processing path looks like this:

1. The user selects or drops files into a tool route.
2. Files are decoded locally with browser APIs such as `FileReader`, `Image`, `Canvas`, `Blob`, and `ObjectURL`.
3. Tool-specific logic runs entirely in the client. Depending on the route, that can mean direct pixel transforms on Canvas, OCR through `tesseract.js`, metadata parsing through `exifr` and `exifreader`, PDF assembly through `jsPDF`, ZIP packaging through `JSZip`, or browser-side vision and model inference.
4. Results are rendered in the page and exported from memory without sending the original image to a remote server.

There is no server-side image pipeline. The only required network activity is the initial application load and any route-specific static assets or model files that have not been cached yet.

## Tech Stack

| Layer | Implementation |
|------|----------------|
| Application runtime | React 19 (TypeScript-only source tree), React Router, Vite 7 |
| Styling | Tailwind CSS v4, CSS variables, component-level utility classes |
| Imaging pipeline | Canvas API, Blob/ObjectURL APIs, FileReader, FontFace API |
| Text and logo rendering | Canvas 2D text metrics, custom font loading, sliced WOFF2 font sets |
| OCR | Tesseract.js |
| Metadata | exifr, exif-reader, exifreader |
| Vision and ML features | MediaPipe Tasks Vision, TensorFlow.js, browser-side upscaler models |
| Export formats | jsPDF, JSZip, canvas-based PNG/JPEG/WebP output, TXT/JSON downloads |
| Mapping | Leaflet, React Leaflet |
| Deployment | GitHub Pages |

## Performance and Offline Notes

- Images are processed in memory inside the browser process. The app does not upload user files to an external service. This privacy property holds completely.
- The page itself works offline after a first visit: a service worker precaches the app shell (every route's entry document, the bundle and the shell fonts) in its own cache, and navigations are network-first, so a new deployment is picked up on the next online visit; there is still no web app manifest, so the site is not installable. Model bytes are the other half — a download you confirmed is stored by the app in Cache Storage and served from there with no request at all, and `/storage-model` lists, deletes and re-downloads what is held. One tool still reaches a third-party CDN, and it does not do it silently: the upscaler's model weights arrive only after a dialog names the file, its size and its host. OCR's bytes ship with the site and are named by the same dialog before they move, and the location map is consent-gated. The full breakdown lives in [docs/offline.md](docs/offline.md).
- Heavier tools use route-level lazy loading, so large dependencies are not loaded on every page visit.
- Export speed and memory usage depend on image dimensions, number of layers or pages, model weight, and the selected route.

## Development

```bash
npm install        # Node >= 22
npm run dev        # dev server (served under /cimagen/)
npm run build      # production bundle + prerendered SEO stubs
npm run preview    # serve dist/ locally
npm run typecheck  # tsc --noEmit (src + tests)
npm run lint       # eslint src tests
npm test           # Playwright suite against the production build
```

Four gates (typecheck, build, lint, browser suite) run in the CI workflow on every pull request and push to `main`; the GitHub Pages workflow itself only builds and publishes. See [docs/development.md](docs/development.md)
for conventions and how to add a tool, and
[docs/deployment.md](docs/deployment.md) for the Pages pipeline.

Notes:

- The production deployment targets GitHub Pages under the `/cimagen/` base path.
- Tool metadata used by the homepage lives in `src/content/tools.ts`.
- Static SEO pages are generated during the build with `scripts/generateSEO.js`.
- Tools are TypeScript feature slices under `src/features/` — see
  [docs/architecture.md](docs/architecture.md).

## Contributing

Behavior changes and refactors go in separate commits, gates stay green,
and user-facing claims stay honest. See
[docs/contributing.md](docs/contributing.md) and the release rules in
[docs/release-process.md](docs/release-process.md).

## License

MIT
