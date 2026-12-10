# Dependency load — what the product actually ships and what a visit pays

IN-09. The roadmap row asked for a dependency-load inventory *"before any new
runtime dependency is even discussed"*. This document is that inventory, and
`tests/unit/dependency-load.test.ts` is the part of it that can be enforced
without a browser.

Two kinds of number appear here and they are not interchangeable:

- **Derived from the tree** — counts and byte totals read off `package.json`,
  `src/`, `public/` and `vite.config.js`. The guard re-derives every one of them
  on each `npm run test:unit`, so a stale figure fails a gate instead of seeding
  the next phase's wrong premise.
- **Measured at runtime** — bytes a real page load and a real job pulled, taken
  on the built app served by `vite preview` at `:4611`, all 33 routes then in the
  registry plus eight
  job routes, with `context.on("response")` accounting so **dedicated-worker
  traffic is counted** (a page-session CDP `Network.enable` does not see it, and
  the first pass of this measurement under-reported `/ocr-reader` by 4.2 MB
  because of that). Those figures are dated `reports/117` and the guard pins
  their *shape* — the set of routes covered, the set of owners — not their
  magnitudes, which are a property of the browser, the host and the day.

Runtime numbers are **artifact bytes**: on `vite preview` every `content-length`
equalled the file size, so nothing here is a wire measurement. A host that
compresses lowers the absolute bill (the font set compresses from 2,246,612 to
602,664 bytes) without changing what dominates.

---

## 1. The rule this inventory exists to serve

Before adding a runtime dependency, answer three questions in the commit
message, in this order:

1. **Does it enter the shell?** The shell is the static-import closure of
   `src/app/main.tsx`. It is 7 files and 5 packages today, and every one of the
   38 routes pays for it. A dependency that lands there is bought 38 times.
2. **Does it add bytes to every visit rather than to one job?** The cost
   measured on every route is the font set and the shell chunks; the cost of a
   job is measured only when a job runs. Anything that can live in a route
   slice belongs to a job, not to the shell.
3. **Does it add a third-party host, or a fallback the app must carry?** Two
   source files pin CDN URLs today and one pins a tile host. A third adds an
   offline exception that `docs/offline.md` must then name.

The guard enforces the *current* answers, so the questions get asked at the
moment the answer changes. It does not enforce a budget, because a budget
without a measurement owner is a number somebody guessed.

## 2. Direct dependencies: 41 counted, 25 that can reach a browser

The row's "38 direct" is `dependencies` + `devDependencies`: 16 of those 41 are
build, lint and test tooling (`vite`, `typescript`, `playwright`, `vitest`,
`eslint`, `tailwindcss` and friends) that never reaches a visitor. The
inventory below is the 25 that can.

| Package | Version | Imported by | Load class |
|---------|---------|-------------|------------|
| react | ^19.2.0 | `src/app/App.tsx` (and 150 files) | shell |
| react-dom | ^19.2.0 | `src/app/main.tsx` | shell |
| react-router-dom | ^7.6.1 | `src/app/App.tsx` (and 19 files) | shell |
| react-helmet-async | ^3.0.0 | `src/app/main.tsx` | shell |
| lucide-react | ^0.511.0 | `src/app/App.tsx` (and 135 files) | shell (2 KiB) + route chunks |
| @mediapipe/tasks-vision | ^0.10.34 | `src/shared/lib/mediapipeVision.ts` | route-local (also dynamic) |
| @tensorflow/tfjs | ^4.11.0 | `src/features/image-upscaler/lib/models/createRealUpscalerModel.ts` | route-local (dynamic) |
| @upscalerjs/esrgan-slim | ^1.0.0-beta.12 | `src/features/image-upscaler/lib/modelRegistry.ts` | route-local (dynamic) |
| @upscalerjs/esrgan-medium | ^1.0.0-beta.13 | `src/features/image-upscaler/lib/modelRegistry.ts` | route-local (dynamic) |
| @upscalerjs/esrgan-legacy | ^1.0.0-beta.14 | `src/features/image-upscaler/lib/modelRegistry.ts` | route-local (dynamic) |
| @upscalerjs/esrgan-thick | ^1.0.0-beta.16 | `src/features/image-upscaler/lib/modelRegistry.ts` | route-local (dynamic) |
| upscaler | ^1.0.0-beta.19 | `src/features/image-upscaler/lib/models/createRealUpscalerModel.ts` | route-local (dynamic) |
| tesseract.js | ^7.0.0 | `src/features/ocr-reader/lib/ocrProcessor.ts` | route-local (dynamic) |
| exif-reader | ^2.0.3 | `src/features/metadata-viewer/lib/metadataExtractor.ts` | route-local |
| exifr | ^7.1.3 | `src/features/metadata-viewer/lib/metadataExtractor.ts` | route-local |
| exifreader | ^4.37.0 | `src/features/metadata-viewer/lib/metadataExtractor.ts` | route-local |
| leaflet | ^1.9.4 | `src/features/metadata-viewer/components/MetadataLocationCard.tsx` | route-local |
| react-leaflet | ^5.0.0 | `src/features/metadata-viewer/components/MetadataLocationCard.tsx` | route-local |
| html2canvas | ^1.4.1 | `src/features/html-to-image/lib/htmlToCanvas.ts` | route-local |
| jspdf | ^4.2.1 | `src/features/pdf-converter/lib/pdfConverter.ts` | route-local |
| jszip | ^3.10.1 | `src/features/app-icon-generator/lib/appIconGenerator.ts` (3 sites) | route-local |
| jsqr | ^1.4.0 | `src/features/qr-code-studio/lib/qrStudio.ts` | route-local |
| qrcode | ^1.5.4 | `src/features/qr-code-studio/lib/qrStudio.ts` | route-local |
| pdfjs-dist | ^6.5.438 | `src/features/pdf-to-image/lib/pdfToImage.ts` | route-local (dynamic) |
| heic2any | ^0.0.4 | `src/features/heic-to-jpg/lib/heicToJpg.ts` | route-local (dynamic) |
| gifenc | ^1.0.3 | `src/features/gif-maker/lib/gifMaker.ts` | route-local |
| konva | ^10.2.3 | `src/shared/ui/WatermarkSelectionOverlay.tsx` | route-local |
| react-konva | ^19.2.3 | `src/shared/ui/WatermarkSelectionOverlay.tsx` | route-local |

Three of these — `exif-reader`, `exifr`, `exifreader` — are three independent
EXIF parsers. All three are imported by the same one file. That is PG-18's
input, and the guard pins the single-owner fact so the consolidation decision
starts from what is true rather than from a grep that finds two owners where
there is one.

`lucide-react` is the only package in both classes: the shell uses two icons
(2 KiB eager) and the remaining icon imports land in route chunks (~20 KiB).

## 3. What the shell is, measured

Static-import closure of `src/app/main.tsx` — **7 files**:

`src/app/main.tsx`, `src/app/App.tsx`,
`src/app/providers/ThemeContext.tsx`, `src/shared/ui/Header.tsx`,
`src/shared/ui/Footer.tsx`, `src/shared/ui/StatusAnnouncer.tsx`,
`src/index.css`

Bare packages reached: `react`, `react-dom`, `react-router-dom`,
`react-helmet-async`, `lucide-react` (plus `tailwindcss`, imported as CSS by
`src/index.css`, which is a build-time dependency at that site, not a browser
one).

Entry artifacts as built: `index-*.js` **268,296** bytes (86,932 gzipped) and
`index-*.css` **43,231** bytes (8,626 gzipped).

`build.rollupOptions.output.manualChunks` is **unset** in `vite.config.js`, and
the row listed that as a defect. It is not one. Rollup's default splitting
already produced 118 asset files totalling 3,852,429 bytes, with every heavy
library in exactly one route chunk:

| Chunk | Bytes | Contents |
|-------|-------|----------|
| `index-*.js` (upscaler route) | 1,102,870 | tfjs-core, tfjs-backend-webgl, tfjs-layers |
| `index-*.js` (pdf route) | 404,929 | jspdf, pako, fflate |
| `index-*.js` (metadata route) | 389,563 | leaflet, exifreader, exifr |
| `WatermarkSelectionOverlay-*.js` | 313,697 | konva, react-reconciler, react-konva |
| `html2canvas.esm-*.js` | 201,041 | html2canvas |

Re-measured after `PG-18` folded the shared text engine: the count is still 118,
the entry JS/CSS and all five library chunks above are unchanged to the byte, and
the total is 6,367 bytes smaller — that is what removing a duplicated text
renderer costs, none of it in a library. (The `html2canvas` row is also corrected
from a rounded 196,000 to its exact figure; every other number here was always
exact.)

Hand-written `manualChunks` would move bytes between these files. It cannot
move a byte off a route that does not need it, which is what the measured split
already does. **Residual:** the row's remedy is closed as "measured, not a
defect" rather than implemented.

## 4. What one page load costs (the `reports/117` census of 33 routes)

The routes counted there are the 33 the registry held that day; `/storage-model`
is the 34th and pays the same shared cost, unmeasured. The byte totals below are
dated observations, not registry counts.

| Component | Bytes | On how many routes |
|-----------|-------|-------------------|
| Font set (`src/index.css` `@font-face`) | 2,246,612 | **all 33** |
| Shell JS (entry chunk) | 268,296 | all 33 |
| Shell CSS (entry chunk) | 43,231 | all 32 |
| Document (`index.html`) | 4,102 | all 33 |

A tool route with no route-specific weight measured **2,540–2,575 KiB** on
load, of which **2,194 KiB is fonts** — 85–86 %. The route's own JavaScript is
300–334 KiB of that total. The outliers, in measured load KiB:

| Route | Load KiB | JS KiB | Why it is bigger |
|-------|----------|--------|----------------|
| `/meme-generator` | 4,984 | 642 | 28 meme template JPEGs, 2,152,408 bytes, fetched at page load |
| `/watermark-tool` | 3,776 | 753 | 10 stamp/social sample images, 801,982 bytes, at page load |
| `/pdf-converter` | 2,928 | 688 | jspdf + pako + fflate chunk |
| `/metadata-viewer` | 2,940 | 684 | leaflet + 2 EXIF parsers + its CSS |
| `/` | 2,923 | 310 | 3 catalogue showcase images, 382,134 bytes |
| `/html-to-image` | 2,760 | 512 | html2canvas (+ canvg, core-js for it) |
| `/app-icon-generator` | 2,656 | 416 | jszip |
| `/image-resizer` | 2,645 | 405 | its own queue/worker surface |
| `/bluearchive-logo` | 2,700 | 307 | route CSS 119,478 bytes + 5,760 bytes of subsetted CJK woff2 |

`/bluearchive-logo` is the one route that shows the cheaper pattern already
exists in this product: its CJK faces ship as a route-local `font.css` plus
per-range woff2 subsets, so it pulls 5,760 bytes of font where every other
route pulls 2,246,612.

## 5. What a job costs (8 job routes measured)

Delta over the settled page load, same accounting:

| Route | Delta KiB | Where it comes from |
|-------|-----------|---------------------|
| `/face-blur` | 11,914 | first-party `/models/mediapipe/` — 11,241 KiB wasm + 316 KiB loader + 224 KiB tflite |
| `/image-upscaler` | 3,598 | `cdn.jsdelivr.net` — 2,504 KiB `esrgan-medium` x2 weights + 2 KiB `model.json`, plus the 1,077 KiB tfjs chunk |
| `/ocr-reader` | 4,272 | first-party `/models/tesseract/` — 2,884 KiB `eng.traineddata.gz` + 1,342 KiB tesseract core + 31 KiB worker |
| `/color-palette-extractor` | 2 | its own worker chunk (first-party) |
| `/background-remover` | 0 | default model is `quickmatte-worker`, `localAssetPath: null` — a heuristic worker with no ML asset |
| `/metadata-viewer` | 0 | parsing is in the route chunk it already downloaded |
| `/pdf-converter` | 0 | ditto |
| `/watermark-tool` | 0 | ditto |

Two facts worth stating because they are easy to assume backwards:

- **Model bytes cost nothing until a job runs.** The artifact's model share is
  real (§7) and the page-load share is zero.
- **A `/background-remover` run with a DeepLab tier is not 0.** Selecting
  `mediapipe-deeplab-balanced`, `deeplab-edge-refine` or `deeplab-hq-multipass`
  pulls `models/mediapipe/segmenter/deeplab_v3.tflite` (2,715 KiB) plus the same
  11.5 MB mediapipe wasm the face-blur route pulls. The measured 0 is the
  default tier's cost, which is what a first-time visitor pays.

`/metadata-viewer`'s map tiles were **not** driven. Fetching them would push the
fixture image's GPS coordinates and this visitor's address to OpenStreetMap, and
the consent gate exists precisely to make that an explicit user choice
(SEC-006). The surface is inventoried in §6 from its source, not measured.

## 6. The third-party fetch surface

Literal CDN hosts in `src/` — **one owner**:

| Site | What it pins |
|------|--------------|
| `src/shared/model/modelAssets.ts` | every model byte the app can name: 8 `@upscalerjs/esrgan-*` `model.json` URLs (the remaining third-party ones), and the first-party tesseract files — the worker, the core file pinned to this device's SIMD answer (`ocrCoreUrl`) with its counterpart held back, and the `eng`/`ind` language packs shipped under `models/tesseract/` — each with its measured size |

One further host, consent-gated:

| Site | What it fetches | Gate |
|------|-----------------|------|
| `src/features/metadata-viewer/components/MetadataLocationCard.tsx` | `{s}.tile.openstreetmap.org` | explicit "Show map" consent |

And one that is not a literal: `/html-to-image` renders a URL the user typed, so
its third-party traffic is the user's, not the app's. The upscaler, the OCR
reader, the map tile card and that tool are the rows of the per-tool exception
table in `docs/offline.md`.

`@mediapipe/tasks-vision`'s WASM and the face model are **first-party**
(`public/models/`), which is why the largest measured job cost in §5 belongs to
no CDN at all.

## 7. The local model ledger

`public/models/` — **11 files, 37,928,847 bytes**, under `mediapipe/` and `tesseract/`:

| File | KiB | Fetched by |
|------|-----|-----------|
| `mediapipe/wasm/vision_wasm_internal.wasm` | 11,241 | `/face-blur` (measured), DeepLab tiers of `/background-remover` |
| `mediapipe/wasm/vision_wasm_nosimd_internal.wasm` | 10,456 | no-SIMD fallback — not requested by the measured client |
| `mediapipe/segmenter/deeplab_v3.tflite` | 2,715 | the three DeepLab background-removal tiers |
| `mediapipe/wasm/vision_wasm_internal.js` | 316 | loader for the SIMD wasm |
| `mediapipe/wasm/vision_wasm_nosimd_internal.js` | 316 | loader for the no-SIMD fallback |
| `mediapipe/face/blaze_face_short_range.tflite` | 224 | `/face-blur` (measured) |
| `tesseract/tesseract-core-simd-lstm.wasm.js` | 3,808 | `/ocr-reader` core — the SIMD answer |
| `tesseract/tesseract-core-lstm.wasm.js` | 3,805 | `/ocr-reader` core — no-SIMD fallback |
| `tesseract/lang/eng.traineddata.gz` | 2,884 | `/ocr-reader` English language data |
| `tesseract/lang/ind.traineddata.gz` | 1,166 | `/ocr-reader` Indonesian language data |
| `tesseract/worker.min.js` | 109 | `/ocr-reader` worker script |

The directory used to hold a third wasm variant. QL-6 removed
`vision_wasm_module_internal.{js,wasm}` — 11,834,288 bytes — because nothing in
the shipped tree can ask for it: the app resolves its fileset through
`FilesetResolver.forVisionTasks(wasmRoot)` with **one** argument, and the
module-loading name is only ever formed when the second argument is true
(`vision_bundle.mjs` builds `` `${prefix}_wasm${module ? "_module" : ""}${simd ? "" : "_nosimd"}_internal` ``).
The SIMD loader that does run contains no reference to `module_internal`.

The no-SIMD pair stays, because the branch that selects it is real: this app
declares no browser floor, and MediaPipe picks its fileset by instantiating a
30-byte module whose one function returns a `simd128` value (`vision_bundle.mjs`
awaits `WebAssembly.instantiate` of it). So **10,772 KiB of the 25,268 KiB model
directory is a device-conditional fallback this client never requested**, and it
ships to everyone.

QL-2 turns that branch into a disclosure instead of a surprise. The manifest
asks the same question — synchronously, `WebAssembly.validate` of those same
bytes — and declares the pair this device can run as the primary, the other as
the held-back `fallback`. Before that a no-SIMD device consented to the 11.51 MB
SIMD runtime it cannot load, while its loader fetched
`vision_wasm_nosimd_internal.js` through a `<script src>` no manifest named.
The same answer now pins tesseract's core too: `ocrCoreUrl()` is passed as
`corePath`, and a `.js` path is loaded verbatim, so the library cannot name one
of its four variants (`worker-script/browser/getCore.js` prefers relaxed-SIMD,
which this app has never measured, disclosed or fetched).

Artifact-level share, whole `dist/` ledger (measured after QL-6): models
25,268 KiB, images 9,195 KiB, fonts 5,707 KiB, JS/CSS assets 3,774 KiB, SEO
stubs and manifest 147 KiB, samples 7 KiB — total 44,099 KiB. The row's "two
thirds of shipped bytes are models" was **66.2 % and is now 57.3 %**; it was
true of the artifact and false of a page load either way, because at page load
the same category costs 0 until someone blurs a face, and the dominant cost is
the 2,194 KiB font set.

## 8. The font bill

`src/index.css` declares **6** `@font-face` rules, all pointing into
`public/fonts/`:

| Face | File | Bytes |
|------|------|-------|
| Inter | `Inter_18pt-Regular.ttf` | 342,680 |
| SpaceGrotesk | `SpaceGrotesk-Regular.ttf` | 86,588 |
| HelveticaLTStd | `HelveticaLTStd-Comp.otf` | 27,584 |
| DMSansBrand | `DMSans_18pt-SemiBold.ttf` | 56,360 |
| DatatypeHero | `Datatype_SemiExpanded-Bold.ttf` | 1,534,428 |
| InkfreeBrand | `Inkfree.ttf` | 198,972 |

Total **2,246,612** bytes raw, 602,664 gzipped.

All six are pulled by **every route**, before any image is chosen, because
they are declared in the entry CSS and the layout uses them. This is the single
largest cost of a visit and the only item here that a user pays unconditionally.

One file is 68 % of it: `Datatype_SemiExpanded-Bold.ttf` at 1,534,428 bytes, a
full Latin face for one display weight. `bluearchive-logo`'s CJK faces (§4)
demonstrate the subsetting pattern that would shrink the rest.

## 9. Premises this phase corrected

| Row premise (audits/roadmap/03, IN-09) | Measured |
|---------------------------------------|----------|
| "38 direct" dependencies | True as `dependencies` + `devDependencies` = 23 + 15. The browser-reachable set is 23. |
| "`manualChunks` unset" (as a defect) | True, and not a remedy: the default split already isolates every heavy library in one route chunk (§3). |
| "2/3 of shipped bytes are models" | 66.2 % of `dist/` when measured, true then; 57.3 % after QL-6 trimmed the unreachable wasm pair (§7). At page load, 0 %. The page-load dominant is fonts at 85–86 % of a route's bytes (§4, §7). |
| Model bytes are the load problem | Model bytes are a *job* problem: `/face-blur` 11,914 KiB, `/image-upscaler` 3,598 KiB, `/ocr-reader` 4,272 KiB, and `/background-remover`'s default tier 0 (§5). |
| (implied) third-party reach is scattered | Two literal CDN owners and one consent-gated tile host (§6) — which is exactly what `docs/offline.md` already claims. |

## 10. What this phase did not change

No product code. The inventory's cheapest known wins are all behaviour changes
and none of them is IN-09's mandate, so they are named rather than taken
(mandate §32: a cleanup does not carry a behaviour change):

1. Subset or lazily load the display faces (§8) — the only item every visitor
   pays. `/bluearchive-logo` already does it this way.
2. Stop prefetching the 28 meme templates and 10 watermark samples at page load
   (§4, 2.9 MB across two routes) — the second-largest unconditional cost.
3. Ship only one mediapipe wasm variant. QL-6 removed the pair no browser can
   name, and QL-2 made the manifest disclose the pair this device can actually
   run; the other pair's 10,772 KiB still ships to everyone (§7), which only a
   declared browser floor can drop.
4. Serve the upscaler weights as first-party lazily-cached files. The OCR
   half of this item has landed — tesseract's worker, core and language
   packs ship under `public/models/tesseract/` — but the ESRGAN weights
   still come from the CDN in §6; that remainder is the roadmap's own
   offline item in `docs/offline.md` §Roadmap.

## 11. How to update this document

`npm run test:unit` re-derives: the 23/15/38 counts, the shell's 7 files and 5
packages, the single-owner EXIF fact, the two CDN-literal owners plus the tile
host, the 6 faces and their 2,246,612 bytes, the 11-file / 37,928,847-byte model
ledger, the route-registry count, and the absence of `manualChunks`. A new
dependency, a new `@font-face`, a new CDN literal, a new model file or a doc
table that stops matching its own numbers fails that gate with the offending
site named. What the gate cannot see is *magnitude* — that a route got slower —
and any figure in §4/§5 you replace with a fresh one should keep its `reports/NN`
date so the next reader knows which day it describes.
