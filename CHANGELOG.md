# Changelog

All notable changes to CimaGen are documented here. The project follows
[Semantic Versioning](https://semver.org/); see
[docs/release-process.md](docs/release-process.md).

## [2.0.0] — Unreleased (no tag has ever been cut)

Gen 2: a full TypeScript migration and architecture recovery of the Gen 1
codebase. End-user behavior was deliberately frozen during the migration;
the few user-visible changes are listed under Changed/Security.

**What "unreleased" means here.** `2.0.0` is the Gen 2 baseline, not a shipped
release. The repository carries **no tags at all**, and GitHub Pages deploys from
every push to `main` that passes the lint, typecheck, build and browser-suite
gates — so the live site tracks `main` continuously rather than a versioned
artifact. `package.json` — mirrored by its lockfile, which the test suite keeps
in step — is the only place the number lives; the app displays no version
anywhere. Cutting a tag or a GitHub Release remains a human owner's
decision, and code passing its gates is not a release trigger (see
[docs/release-process.md](docs/release-process.md)).

Everything below is therefore unreleased too: both the migration and the work
that has landed on top of it since. Within each section, **Baseline** marks the
Gen 2 migration and its stabilization pass — architecture recovery and the
security fixes that came with it — and **Since the baseline** marks the Gen 2.x
product work on top. The split is by kind of work, not by commit: it is not a
release boundary, because no release has been cut.

### Added

**Baseline — the Gen 2 migration.**

- BlueArchive Logo Generator (`/bluearchive-logo`) — the 29th tool: local
  logo composition with editable text, transparent mode, linked decorative
  offset controls, sliced WOFF2 font assets.
- Strict TypeScript toolchain baseline: `tsconfig.json` (strict,
  `noUncheckedIndexedAccess`, `noUnusedLocals/Parameters`), flat ESLint
  config, `npm run typecheck` / `npm run lint` gates wired into the Pages
  workflow.
- Shared worker contracts (`src/shared/workers/protocol.ts`) and a typed
  request/response worker client (`createRequestWorker.ts`).
- Public documentation set under `docs/` (architecture, development,
  deployment, offline, contributing, release process).

**Since the baseline.**

- A Playwright browser suite over the production build, gating the Pages deploy
  (`7a3211c`, `4ec1b83`, `a618abb`, `90f3915`, `1b7f2ff`), a Vitest unit layer
  for pure converter logic (`146cb73`), and per-tool functional gates that read
  the downloaded artifact — pixels against a zero-layer baseline, file headers,
  byte-exact text bodies — instead of trusting that a click produced a download
  (`30c46d2`, `3c1ae6b`, `cfc26a5`, `292b2bc`, `d7fcc8d`).
- The browser suite refuses to start when `dist` predates its sources, so a
  direct `npx playwright test` run cannot report green against a build that no
  longer matches the tree (`a7eecc8`).
- Twenty-six frozen page-shell originals under
  `tests/unit/fixtures/tool-page-layout-pre-merge/`, byte-equal to the files they
  replaced: the shared shell's equivalence claim is checked against those exact
  sources, not against a description of them.
- A census ledger over every file input in `src`
  (`tests/unit/file-input-single-source.test.ts`, `ff774cd`) that names which files may
  still read a `File` by hand, pins each picker's deliberate local decision, and
  refuses a fresh clone — plus a browser spec (`tests/tools/file-input-fold.spec.ts`)
  for the two things text cannot see: that the shared hook really empties the
  input element after a pick, and which error sentence a user is shown. Measuring
  the first claim also corrected it — rebuilding with the hook's reset line
  deleted failed the DOM-state assertion but left the pick/remove/re-pick cycle
  green, because a headless file assignment fires `change` regardless, so that
  test is now credited with what it proves rather than with the reset.
- Two reusable browser-test primitives for the watermark editor
  (`tests/tools/watermark.spec.ts`, `457040b`): one that clicks a labelled upload
  button and asserts *which* hidden input opened before it answers the picker —
  the wiring a direct `setInputFiles` call cannot see — and one that reads which
  image-strip cards the editor marks as active, so a selection bug is observable
  even where the preview's own fallback hides it.
- A ledger that pins shared-helper *calls by their arguments* rather than by the
  helper's name (`tests/unit/watermark-export-scale.test.ts`, `5efd772`). A census
  that counts only the name passes happily when the wrong value is handed to the
  right function, so each call site is pinned with the text of what it passes, and
  an inline re-derivation of the export size — the shape the single export used to
  have, and the way the two outputs would quietly disagree again — is pinned to
  zero occurrences.
- A test layer for what a browser cannot check (`tests/unit/app-icon-android-strings.test.ts`,
  `47f7786`). An Android string resource is parsed twice — first by `aapt`, then by
  XML — and a browser's `DOMParser` undoes only the second pass, so the artifact test
  that round-trips `Bob\'s <Co> & \"X\"` through a real parse proves the XML layer and
  nothing about the backslashes. The escaping table is where the `aapt` half lives, and
  the browser assertion now states that split out loud instead of implying the whole
  name was verified.
- An artifact-layer lock on what the background remover promises (`tests/tools/background-remover.spec.ts`,
  `a5ac19d`).
  The download is checked at the pixel level now: its dimensions must equal the source's and exceed the
  preview's 960 px cap, it must carry real transparency, and — because the preview and the export composite
  the *same* mask at different sizes — the two must agree on the retained-pixel fraction (0.8420 vs 0.8372)
  and on the width of the partially-transparent edge band (ratio 1.10). Getting there corrected the record
  twice: the spec's header had claimed the tool loads MediaPipe from a CDN when every model asset ships
  same-origin, and the hypothesis this phase opened with — that a *pixel-valued* feather radius makes the
  uncapped export visibly softer than the capped preview — measured flat across a 1.33–4.00 resolution
  ratio, so no production behaviour changed. Writing the test also found the page's own race: the Export
  buttons light up when an image is *chosen*, before the preview has composited, and the first draft was
  measuring two 300×150 blank canvases until it anchored on the size the result summary advertises.
- In-tool discovery, opt-in (`src/content/toolRelationships.ts`,
  `src/shared/lib/relatedTools.ts`, `src/shared/ui/RelatedToolsCard.tsx`). A tool page can now name the
  one tool that genuinely does the same job, in a compact sidebar card that links there. The relations
  are **authored, not computed**, because the mechanical option was measured first and does not work:
  106 of the 406 tool pairs share at least one tag, `generator` sits on 11 tools and `converter` on 9,
  the *maximum* overlap of any pair is 2, and the 12 pairs that reach it are all inside one category —
  so tag overlap returns the category, not a relation. What discriminates is a tag sitting on exactly
  two tools; nine such tags exist, **five name a real job family** (overlay, metadata inspection,
  templates, app icons, terminal art — ten tools, in both directions) and **four are homonyms** (a logo
  parody and a watermark both say `brand`; every tool can `export`; a `mosaic` of emoji and a `mosaic`
  over a face are different acts; `offline` is a property of a model). The other 19 pages render
  nothing, which is what "opt in" is for. Ten adopting pages gained one call site each and no new prop:
  each kept its own sidebar spacing convention. Two defects shipped and were caught only at the browser
  layer — the card's heading had no `id`, so `aria-labelledby` dangled and the region was **nameless**,
  and JSX strips the gap between two expression children, so the link read `Wasted GeneratorCreate` —
  and the first draft of the spec proved the cheaper lesson by selecting the card *by that accessible
  name*, which made its own absence assertions green on every route because the locator matched nothing
  (`tests/unit/related-tools-ledger.test.ts`, `tests/smoke/related-tools.spec.ts`).
- **A tool can no longer be half-registered.** Three files must agree for a tool to exist:
  `src/app/routes.ts` declares the path, `src/content/tools.ts` declares the card that links to it, and
  `src/config/seo-pages.json` declares its metadata. Two of the three were already joined inside
  `scripts/generateSEO.js`; the third was enforced by a sentence in a comment. The build now refuses any
  disagreement in either direction across all **three**, and because that script runs inside
  `npm run build` — which `pretest` runs before the browser suite — a card pointing at a route that does
  not exist stops the build instead of surfacing as a broken link. Measured before it was written, and
  the tree was already clean: 29 hrefs against 29 tool routes plus home, **zero headroom** on the old
  smoke count, so this is prevention. What a count cannot see is exactly what the row was for — a
  *misspelled* href keeps 29 cards on the page and points one of them at a 404, where the app renders its
  own not-found panel under the **home page's title** with no error anywhere.
  `tests/smoke/routes.spec.ts` now names both directions instead of counting, and
  `tests/unit/registry-drift.test.ts` re-runs the gate's own regexes against the imported data, because
  the quiet failure of a text-scanning gate is a matcher that stops seeing a row: a check that tests
  nothing, reporting green. The gate is honest about its one blind spot — widen its home exemption and it
  will bless a real orphan — which is why the unit layer stands behind it rather than trusting it
  (`reports/89`).
- **Image Compressor (`/image-compressor`)** — the 30th tool and wave 1's first row (EX-01). Its promise is a
  file size, so the tool measures instead of asserting: encoder quality is binary-searched (0.05–0.95, ε=0.02,
  six midpoints plus an explicit floor attempt), and when nothing fits at full size the **dimensions** step down
  ×0.8 per pass to a 0.2 floor and the search runs again — nine passes before it hands back the smallest encode
  it found and says the target was missed. PNG has no quality knob, so its passes are one encode each and the
  copy states that rather than walking a parameter. The roadmap's third clause is the reason the search reads
  `blob.type` at all: this Chromium was asked for `image/avif` and **returned a PNG successfully** — no throw, no
  warning — so every attempt is judged by what the blob actually is and a fallback ends the search instead of
  spending six encodes on a quality value the substituted encoder never read. Its input is wider than the shared
  allow-list by exactly one type for the mirror-image reason: the same browser *does* decode AVIF (a 22×22
  ffmpeg-produced file loads at `naturalWidth` 22) while refusing to encode it. That asymmetry is why the
  compressor carries a local eight-MIME `accept` and the shared validator stays six, and why
  `tests/unit/format-claim-sites.test.ts` now permits a wide sentence **only** on a route that pairs it with its
  own local `accept` and drives it through `tests/tools/format-matrix.spec.ts` — six shared rows decode and
  export under the *sniffed* extension, AVIF is a measured row, and the negative control refuses the same bytes at
  the palette picker, so "wider" is a measurement of one surface rather than unnoticed global drift. Eleven census
  ledgers re-pinned (shell consumers 26→27, export cards 24→25, error sites 29→30, long-job surfaces 4→5, intake
  routes 22→23, registry locs 30→31, Edit 5→6 …) because the tool was **born into** the Stage 2 architecture
  rather than folded onto it afterwards: no bespoke shell, no hand-authored button, and it opts in to **no**
  discovery edge because nothing on the site was worth naming next to it. Its thumbnail is a screenshot of its own
  built page, not drawn artwork — EX-08's design deliverable is still the owner's (`reports/103`).
- **Image Resizer (`/image-resizer`)** — the 31st tool and wave 1's second row (EX-02): one settings object
  over N files into **one ZIP**, sequentially, with a canvas per file so the peak is one output image rather
  than the queue. Exact pixels or a percentage, presets, and an aspect lock that derives each file's height
  from *its own* ratio, because a mixed batch stretched to one pair of numbers is the failure the row exists
  to avoid; unlocked mode writes the numbers as given and then says `This shape will be stretched.` on the row
  it applies to. The queue is a list, not a preview — a batch's job per file is to report what its numbers
  became (`840 x 566 → 16384 x 11040`), and before/after thumbnails would cost a decode and a canvas per row
  on top of the work itself. It is also the first refusal the app makes **before** touching a pixel: the
  canvas wall on this Chromium was measured rather than assumed — 65535 px per side works and 65536 does not,
  2^28 pixels of area works and one row more does not, and past either edge nothing throws: the canvas reports
  the size it was given, `getContext` succeeds, `fillRect` is a no-op and `getImageData` returns transparent
  black, so an over-large resize would deliver a **valid empty PNG**. `MAX_DIMENSION = 16384` (exactly
  `sqrt(2^28)`) therefore refuses early and, honestly, refuses some shapes this browser could rasterize.
  Thirteen ledgers re-pinned by measurement (catalogue 30→31, registry locs 31→32, export cards 25→26, shell
  consumers 27→28, long-job surfaces 5→6, Edit 6→7 …), and four doors deliberately **not** entered: the
  format matrix (no new claim), the reset-panel battery (it reads ranges and checkboxes, and this card has no
  slider), the mobile whole-filename arm (a queue truncates by design; the name is recoverable through `title`)
  and the live-region census (see the compressor's and this tool's shared gap in `reports/104`). It takes no
  discovery edge — `resize` is a tag on exactly one tool, so it joins the 21 unlinked — no paste intake, and
  its own byte formatter rather than a fold of the four visible spellings that already disagree. Its thumbnail
  is a screenshot of its own built page with two real fixtures queued (`reports/104`).
- **Image Adjust (`/image-adjust`)** — the 32nd tool, wave 1's third row (EX-03) and the **tone** category the
  expansion analysis found empty. Five sliders — white balance, brightness, contrast, saturation, hue — applied as
  one affine step each, in a fixed order the user never manages (balance, then luminance, then chroma), which is
  HD-03's *toolkit* boundary rather than an editor's: no layers, no history, no curves, no histogram, and one
  committed file out. The pass is **measured against the browser's own colour functions** and agrees to ≤1 of 255 for
  any single control and ≤5 (≤7 at the extremes) composed, with a neutral ramp staying neutral (spread 0), because
  CSS filters clamp **between** controls — the cheaper design that composes one matrix and clamps once was measured
  too and refused at **158** and **255** levels of divergence. Concretely: `brightness(200)` then `saturate(0)` on a
  red `#e63946` pixel is 146,146,146 clamped per step and 189,101,255 if the clip is deferred, so the faithful order
  is not a style choice. It has one owner instead of `ctx.filter` because the platform has no name for white balance:
  a two-engine tool is two previews and two export paths that merely agree most of the time, and here the downloaded
  file is the frame the preview showed *by construction* (an arm reads both, at eight points including the seams).
  Cost is stated rather than hidden — at 4000×3000 the pass is ~190 ms for one moved slider and ~400–530 ms for all
  five on top of ~70 ms of pixel I/O — hence identity steps drop out exactly, all-neutral skips the pass and the second
  canvas entirely, and a render runs on a 150 ms settle rather than on every `input` event. Alpha is carried through
  untouched, proven with a browser-encoded transparent PNG because no committed fixture has an alpha channel.
  **The row's two trailing clauses are refused on measurement, not quietly dropped:** `lineArtFilters.ts` is
  single-channel `Float32Array` end to end, so a colour sharpen would be 6 planes (**275 MB** at 12 MP) and **253 ms**
  per render *on top of* the tone pass — a second pipeline, not a re-use — and a sharpen slider is the first control
  whose honest default is a debate, which is the edge HD-03 says not to cross. Thirteen ledgers re-pinned by
  measurement (catalogue 31→32, registry locs 32→33, export cards 26→27, busy overlays 26→27, per-format flag sites
  15→16, error sites 31→32, reset panels 14→15, paste features 23→24, `Edit` 7→8 …); no discovery edge, because
  `adjust`/`brightness`/`hue` are not tags another tool carries, so it joins the 22 honestly unlinked. Its thumbnail is
  a screenshot of its own built page (`reports/106`).
- **Image Splitter (`/image-splitter`)** — the 33rd tool. One image in, a grid of tiles out: five presets
  (1×3 carousel, 3×1 story strip, 2×2, 2×3, 3×3), each tile downloadable on its own as a PNG or all of them
  as one ZIP in the chosen format, named in reading order. Tile boundaries are cumulative-rounded, so the
  tiles exactly cover the source with no seam and no overlap — the middle tile of a 128 px image under a
  three-way cut is 42 px, not 43 or 44. The ZIP export consumes the tile geometry the debounced render
  produced, so its export gate is a real PG-35 gate on `isRendering`; the per-tile download re-derives its
  one tile inside the handler and flies on the single-flight ref alone, with no format map to set.
- **Redact Brush (`/redact-brush`)** — the 34th tool. Drag rectangles over the parts of an image that must
  not be shared — faces, plates, names — and hide each region with pixelate, blur, or a solid fill, at a
  strength the user sets. Blur is two smooth resamples (down, then back up) rather than `ctx.filter`, so the
  preview and the export are one engine and the downloaded file is the frame the preview showed by
  construction. The region outlines and their index labels are painted on a separate overlay canvas and are
  never exported; the export re-applies every region at full resolution inside the handler, which is the
  structural exemption the render-gate census names. The overlay's labels also make this renderer a canvas
  text drawer, and the PG-18 census was re-pinned to say so rather than argued around.
- **Collage Maker (`/collage-maker`)** — the 35th tool. Two to nine images combined into one board: a
  grid, a single row, or a single column of square cells, each cover-cropped to its cell, with the gap and
  the background colour set by the user. The multi-image queue reads its files with its own `FileReader`
  promise — the watermark batch queue's named pattern, which the file-input census already exempts by name —
  and the export re-renders every cell at the full canvas size inside the handler instead of downloading
  the scaled preview.
- **QR Code Studio (`/qr-code-studio`)** — the 36th tool, and the batch's only new runtime dependencies:
  `qrcode` for generation and `jsqr` for decoding, both route-local to this tool and inventoried in
  `docs/dependency-load.md`. Two tabs: Create turns any text or link into a QR code with the error-correction
  level, size, and both colours under the user's control, and Scan decodes a code from an uploaded or pasted
  image, offering the result as copyable text and, when it is a URL, as a link. A paste that arrives while
  the Create tab is showing is held until the Scan tab mounts its canvas, so the door the paste census
  proves open never opens onto nothing. The Create export downloads the painted canvas itself, so it is
  gated on the render like the other PG-35 sites. All four tools in this batch join the honestly unlinked —
  no authored discovery edges — and their catalogue thumbnails are generated compositions rather than
  screenshots of the built pages. The census ledgers were re-pinned by measurement throughout (catalogue
  32→36, registry locs 34→38, export cards 27→31, paste features 24→27, per-format flag sites 19→22,
  tryBegin sites 29→34, unlinked tools 22→26, among others).
- **PDF to Image (`/pdf-to-image`)** — the 37th tool, and the first of a four-tool converter wave. Every
  page of a PDF rendered to a PNG or JPG at a selectable scale (72–216 DPI, measured against the page's
  own point size), downloadable one by one or all together as one ZIP with zero-padded page names. The
  renderer is `pdfjs-dist`, imported lazily inside the feature with its worker bundled same-origin
  through Vite's `?url` handling, so no other route pays for it; it is inventoried in
  `docs/dependency-load.md`. A file that cannot be read as a PDF — damaged or password-protected — lands
  on an explicit error state rather than a blank grid.
- **HEIC to JPG (`/heic-to-jpg`)** — the 38th tool. A HEIC or HEIF photo (the format iPhones save, which
  browsers cannot open) decoded in the browser and exported as JPG, PNG, or WebP at its full decoded
  size. The decoder is `heic2any`, likewise lazy and route-local. A file holding several images converts
  the first and says how many it held; a file the decoder cannot read lands on the same kind of explicit
  error state. The browser suite pins the decode with a real 128 × 128 HEIC fixture rather than a
  stand-in, so a decoder that substituted a thumbnail would fail the number.
- **GIF Maker (`/gif-maker`)** — the 39th tool. A queue of up to thirty images encoded as one animated
  GIF: frame delay, an output-size cap that only ever scales down, and a loop toggle. Frames share the
  first frame's shape (later frames are center-cropped to it) and each is encoded with its own 256-color
  palette through `gifenc`, a small pure-JS encoder that is this wave's third and last new dependency.
  The queue mirrors the collage maker's multi-file picker, and the shared file hook adds the paste door —
  a pasted image joins the same queue — which makes this the wave's only new paste route. The export
  re-renders and re-encodes every frame inside the handler, the structural exemption the render-gate
  census names.
- **Video Frame Extractor (`/video-frame-extractor`)** — the 40th tool, and the wave's only tool with no
  new dependency: capture is a `<video>` seek plus a canvas draw. Still frames are captured as PNG at the
  video's own resolution, at timestamps set by a slider or by percentage presets, and download one by
  one or all together as a ZIP. The last fraction of a second cannot be seeked to in some files, so
  captures near the end land just before it — the settings card says so rather than letting the final
  preset look broken. All four tools in this wave join the honestly unlinked — no authored discovery
  edges — and their catalogue thumbnails are generated compositions rather than screenshots of the
  built pages. The census ledgers were re-pinned by measurement throughout (catalogue 36→40, registry
  locs 38→42, Convert group 5→9, export cards 31→35, paste features 27→28, per-format flag sites 22→23,
  tryBegin sites 34→39, unlinked tools 26→30, runtime dependencies 25→28, among others).
- **Image Diff Checker (`/image-diff-checker`)** — the 41st tool, and the first of a three-tool read
  wave. Two images compared pixel by pixel: the second is scaled onto the first's dimensions (and the
  settings card says so, with both sizes, whenever that resampling happens), a threshold slider sets
  how large a channel difference counts as a change, and the result is a visualization — changed
  pixels highlighted over the dimmed before image — plus the changed share, the mean absolute
  difference and the bounding region of the change. The visualization exports as a PNG. The before
  intake takes a paste; the after intake is the census's third picker-only secondary, since one paste
  cannot name two images.
- **Color Picker (`/color-picker`)** — the 42nd tool. The single-point counterpart to the palette
  extractor's mass sampling: click or drag on the image and the colour under the pointer is read at
  full resolution, with a zoom loupe ringing the exact pixel. HEX, RGB and HSL readouts copy through
  the shared clipboard hook; every committed sample joins a history strip, which exports as a PNG of
  labelled swatches. A sample-size setting (1×1, 3×3, 5×5) averages the square around the point,
  clamped at the image's edges, for noisy photos.
- **Image Histogram (`/image-histogram`)** — the 43rd tool. One pass over the pixels fills the red,
  green, blue and luminance 256-bin histograms and the sums behind each channel's mean, standard
  deviation and end-bin clipping shares, so the chart and the statistics are two readings of the same
  count. Channels toggle individually; hiding one re-scales the chart to the tallest channel still
  visible, and the export is the chart as drawn, at its fixed 960×480. All three tools in this wave
  join the honestly unlinked — no authored discovery edges — take no new dependency, and their
  catalogue thumbnails are generated compositions rather than screenshots of the built pages. The
  census ledgers were re-pinned by measurement throughout (catalogue 40→43, registry locs 42→45,
  Read group 3→6, export cards 35→38, paste features 28→31, intake instances 30→34, tryBegin sites
  39→42, unlinked tools 30→33, among others).
- **Background Blur (`/background-blur`)** — the 47th tool, and the first of the final four-tool wave. The
  portrait counterpart to the background remover: the subject stays sharp and everything behind it is
  blurred, with an optional dim over the blurred field. Like the passport maker it writes **no segmentation
  code of its own** — it runs the background remover's exported pipeline values (the same registry entry,
  loader, consent gate, runtime cache and vault) and keeps the transparent-background result, then
  composites locally: the original photo blurred by the redact brush's two-smooth-resample engine — never
  `ctx.filter`, so preview and export share one engine — with the sharp subject drawn over it. Blur strength
  and dim recompose from the stored segmentation without re-running the model, and the export gates on the
  processing flag for exactly that reason.
- **Color Splash (`/color-splash`)** — the 48th tool. One colour survives in full; every other pixel goes
  to its Rec. 601 luminance. A pixel keeps its colour when its hue sits within the tolerance of the target
  and its saturation clears the floor — the floor is what stops near-grey pixels, whose hue is noise, from
  surviving on a technicality. The target comes from the shared colour field or from clicking the photo,
  which samples a 5×5 patch average at full resolution. The transform is one pass over the pixels in the
  feature's lib, and the export re-renders it at full size inside the handler.
- **Photo Filters (`/photo-filters`)** — the 49th tool. Six curated looks as closed-form per-pixel
  transforms — sepia (the standard matrix), noir (luminance through a contrast curve), vintage (sepia
  pulled toward the source, then lifted and faded), fade (black point raised, contrast eased), warm and
  cool (white-balance gains) — with one intensity slider blending the result back toward the original.
  Deliberately presets rather than the image adjuster's per-channel sliders: the look is the unit, not the
  channel. The export re-renders at full size inside the handler, like the splash's.
- **Barcode Generator (`/barcode-generator`)** — the 50th tool, completing the catalogue. Text becomes a
  scannable barcode with no image intake, modelled on the QR studio's create tab. CODE128 is hand-rolled:
  set B for text, a latch to set C for digit runs of four or more (an odd run spends its first digit in B so
  the rest pairs up), the weighted checksum taken mod 103, and the module string rendered to canvas and to
  SVG from the same source, so the two exports cannot disagree. EAN-13 computes the check digit for twelve
  digits and validates it for thirteen. Both encoders were cross-checked against an independent
  implementation: every reachable CODE128 pattern value and 130 EAN-13 payloads matched. All four tools in
  this wave take no new dependency, and their catalogue thumbnails are generated compositions rather than
  screenshots of the built pages. The census ledgers were re-pinned by measurement throughout (catalogue
  46→50, registry locs 48→52, Edit group 10→11, Encode group 8→11, export cards 41→45, paste features
  34→37, intake instances 38→41, announce sites 45→50, unlinked tools 36→40, reset panels 16→20,
  debounce-gated routes 20→21, among others).
- **Screenshot Beautifier (`/screenshot-beautifier`)** — the 44th tool, and the first of a three-tool create
  wave. An uploaded screenshot is centred on a styled backdrop: one of four gradient presets drawn from the
  app's own palette (the primary ramp, the background remover's blue pair, the slate ramp, the paper ramp) or
  a solid colour through the shared colour field, with padding, corner radius and shadow strength as the
  three shaping controls. The shadow's blur, offset and alpha are derived from the one strength value, so
  the three numbers cannot disagree. The preview is the same render fitted to the page; the export re-renders
  at the full output size and honours the 1x/2x scale chosen in the settings, and the render is debounced
  behind the shared ticket like the other canvas creators.
- **Before/After Combiner (`/before-after-combiner`)** — the 45th tool. Two images are cover-cropped into one
  shared cell taken from the before image's shape (capped at 1600 px wide) and combined side by side,
  stacked, or as a split view whose divider is baked into the export at the chosen position. The gap and the
  background colour behind it are controls; the Before and After labels are editable text drawn as pills on
  the frame itself, so what the preview shows is what the PNG holds. The before intake takes a paste like
  the diff checker's does; the after intake is picker-only by the same design.
- **Passport Photo Maker (`/passport-photo-maker`)** — the 46th tool. An Indonesian pas foto at 2x3, 3x4 or
  4x6 cm, sized at the print pipeline's 300 DPI, with a crop guide over the source and the crop position as
  two sliders. The background replacement writes **no segmentation code of its own**: it runs the background
  remover's exported pipeline values — the same registry entry (the default tier's MediaPipe DeepLab model),
  the same loader, consent gate, runtime cache and vault — with the tool's own colour as the replacement
  background, so no new model, loading path or storage kind appears. Exports are the single photo at the
  preset's exact pixel size and a print sheet tiling it on a 4R page (nine copies of a 3x4, sixteen of a
  2x3, four of a 4x6). All three tools in this wave join the honestly unlinked, take no new dependency, and
  their catalogue thumbnails are generated compositions rather than screenshots of the built pages. The
  census ledgers were re-pinned by measurement throughout (catalogue 43→46, registry locs 45→48, Create
  group 10→13, export cards 38→41, paste features 31→34, intake instances 34→38, tryBegin sites 42→46,
  per-format flag sites 23→26, unlinked tools 33→36, among others).
- **Watermark layer visibility (`/watermark-tool`)** — the renderer has honoured `WatermarkLayer.hidden` since the
  migration: a hidden layer returns no bound, so it paints no ink and gains no drag handles. **Nothing in the app could
  ever set that flag.** This ships the surface, not the behaviour — the layer list's existing icon-button shape (the row
  already carried Lock and Remove) gained an Eye/EyeOff toggle, and **0 lines of compositing logic were written**, which
  is the honest classification: a capability exposure, not a new rendering path. The label dims to 0.45 while hidden, so
  the state is readable without exporting anything. Proof is read from the **downloaded artifact rather than the
  preview**, because the preview deliberately draws the *selected* layer as its own overlay and would therefore have
  measured an authoring affordance: hidden → **0** red ink *and* indistinguishable from the no-watermark baseline (a
  second assertion that rules out "no red pixels" being satisfied by a blank canvas), shown → the ink count restored
  exactly. The toggle sits **before** Lock so the row's last button stays Remove. Found by driving it, not by reading
  it: a spec that selected the lock as the row's *first* button broke the moment the row had three, clicking Hide where
  it meant Lock so the locked `fieldset` never disabled — one of three positional row selectors in the suite, the two
  `:last-child` ones surviving. That locator now names the control instead of occupying a slot (`reports/107`).
- **Twelve tools got a spec about themselves, and the first run measured the app instead of the tests (`PG-31`).**
  `EX-08` promised "a per-tool Playwright spec for each shipped tool"; the naive query answers 31/31 and is false, because
  12 routes were driven only as a *sample* of somebody else's owner and none asserted that the tool's own parameter changes
  its output. All twelve now have exactly one owning spec (`thumbnail-creator`, `statistic-frame-creator`, `duotone-creator`,
  `blackpink-creator`, `wasted-creator`, `phlogo-creator`, `bluearchive-logo`, `paperwriter-creator`, `pokemon-card-creator`,
  `image-to-pixel`, `image-to-line-art`, `advanced-cropper`) — 25 tests, each one export plus one parameter effect, with the
  artifact's own bytes as the evidence. The census became a guard rather than a note: `tests/unit/tool-spec-coverage.test.ts`
  pins `TOOL_COUNT = 32`, requires one owner per tool through a 7-entry alias table checked in both directions, and requires
  each owner to name its own route, so the mistake that made this row read as done cannot recur. Two shared owners replaced
  hand-written test-local logic: `tests/helpers/artifact.ts` is the only place pixels are read (it also carries the
  documented 0×0 trap — `createImageBitmap` reports the *source* dimensions if you ask after `close()`), and
  `tests/helpers/controls.ts` clicks a `CreatorCheckbox` the way a user does, because its `sr-only` input inside a wrapping
  `<label>` made role-based clicks burn the full 150 s on pointer interception. **No source file changed** — the phase is
  additive, and what it bought is three measured defect rows: **PG-35** (P1: the export enables before the picture exists —
  9 of the 18 first-run failures, and because the filename comes from state at click time the user gets the *old* picture
  under the *new* name), **PG-34** (`statistic-frame-creator` writes its 108 px block above a short canvas, so a 128 px
  input exports byte-identical whatever you type; the spec pins the working case and names the owner instead of asserting the
  break), and **PG-36** (15 unattached `<label>` captions on 7 routes — the specs' `nth()` coupling is the same wall a screen
  reader hits). One spec limb was **deleted rather than faked**: `image-to-pixel`'s palette lives in a `CreatorSelect` whose
  closed panel is `pointer-events-none` (→ `PG-25` / #166), so its four export formats are asserted instead. Gates: tsc×2
  clean, lint 0e/82w (baseline unchanged), unit 601/56, full browser suite **490/490** (`reports/109`).
- **A dialog names the bytes before any of them move.** DEC-Q4-1: no model resource may be fetched merely because a page was
  opened, a tool was rendered, or a background initialisation path ran. Three channels were living with three different triggers —
  MediaPipe (`/face-blur`, `/background-remover`) loaded its WASM set on *mount*, the upscaler pulled ESRGAN `model.json` and its
  shards from jsDelivr, and tesseract named worker/core/`traineddata` from **inside a Worker scope**, where a page-level fetch patch
  cannot reach. They now share one manifest (`src/shared/model/modelAssets.ts`) and one gate
  (`modelGate.ts`) with two layers: the feature asks for its capability *before* the fetch path exists, and a patched
  `globalThis.fetch` refuses any model-prefixed request nobody primed — the network-layer half. tesseract runs in its own scope where
  that patch cannot reach, so its worker creation is gated at the call site instead. Either way the dialog is the same one: it states
  the model's identity, its approximate
  size and that the bytes land on this device, and offers Download / Cancel; consent is **session-scoped** (`sessionGrants`, never
  persisted), so a reload asks again. Confirmed files go to a Cache Storage vault (`cimagen-models-v1`) with a localStorage ledger
  (`cimagen-model-vault-v1`), so a returning visitor does not re-transfer bytes this device already holds. What the manifest had to
  learn first: the runtime picks its own filenames. MediaPipe builds them by awaiting `WebAssembly.instantiate` of a 30-byte SIMD
  probe (`vision_bundle.mjs`), and tesseract probes relaxed-SIMD → SIMD → plain across **four** candidate cores while
  only two were measured — so the manifest now asks the device the same question, discloses the pair it can actually run, holds the
  counterpart back as `fallback: true`, and pins OCR's `corePath` to one `.js` file because "a `.js` path is loaded verbatim" is the
  only way the disclosed core and the fetched core are the same bytes on every device. One MediaPipe variant went for good:
  `_module` is unreachable because `forVisionTasks(wasmRoot)` is called with one argument (`reports/128`). With the gate in
  place and the mount-time load gone, `/background-remover`'s default tier moved to **Balanced** (`mediapipe-deeplab-balanced`) —
  the flip `reports/127` measured and withheld — while `getDefaultBackgroundRemovalModel()` still answers
  `quickmatte-worker`, because that is the runtime *fallback floor*, not the recommendation. Guards:
  `tests/unit/model-consent-gate.test.ts` (690 lines — the pinned disclosure totals, the variant the probe selects, the
  zero-request cold routes) plus the browser legs in `tests/tools/`. Gates: tsc×2 = 0, lint 0e/89w, unit **744/66**, browser
  **514/514**, −11,834,288 B of shipped assets (`bb677a6`, `reports/128`).
- **`/storage-model` — the surface that shows what the gate promised.** DEC-Q4-1 has a second half the dialog cannot deliver:
  bytes that land on the user's device have to be *visible and deletable there*, or "you can delete them later" is a sentence in a
  confirmation. The route is the app's first non-tool surface (`src/shared/model/modelInventory.ts` joins manifest × vault in one
  `vault.keys()` pass; `src/app/StorageModelPage.tsx` reports per-file presence, deletes, re-downloads, links each capability to the
  tool routes that ask for it via the new `CAPABILITY_TOOLS`, and offers `navigator.storage.persist()` behind a button — the user
  deciding, where Q1a refused to let the app decide). Opening it moves **zero** model bytes and writes **zero** vault entries, which
  is what a storage report is tempted to break. Building it found two disclosure defects of its own:
  **the row's size is not the click's size** — `face-detection` measures 229,746 B while the agreed download also stores the
  11,510,753 B MediaPipe runtime it `requires`, so the honest button label is **11,740,499 B** (11.20 MB) and a `Download 224.4 KB`
  button would have been an un-disclosed download *with the confirmation dialog deliberately removed*, since on this page the row and
  its own byte count are the consent; `downloadBytes` is derived from the same `disclosureFiles` set the dialog discloses and is held
  to the **measured wire** (≤1 %). The dialog's 12,064,080 B and the button's 11,740,499 B stay different on purpose: one discloses a
  task including the 323,581 B `<script src>` loader, the other quotes one transfer.
  **And the summary disagreed with its own footnote** — vault entries the current manifest no longer measures (the state QL-6 leaves
  on real devices) were listed in a section below the headline while counted in nothing, so a 488.3 KB orphan rendered
  `0 B in CimaGen's storage`; `orphanBytes` now joins the device total and the total names its share. Driving the page also produced
  an accessible-name fix a test could only reach by anchoring: the byte figure and its sentence were fused
  (`"0Bin CimaGen's storage"`) because a CSS margin is not a space — and the *unanchored* assertion had earlier survived the exact
  orphan mutant it was written to catch, since the explanation carries the same string. A capability whose files are all
  worker-/script-fetched says `CimaGen cannot see these files` and offers no Download, no Remove and a "Fetch from the tool" link,
  rather than reporting bytes it never measured. The 34th route widened the censuses instead of exempting itself — routes/stubs
  33→34, `nonCatalogueRoutes` read *from the registry* by `generateSEO.js` (which now also refuses a surface that outlives its
  route), error-banner direct owners 3→4 with the tool count still 32, `bytesLabel` call sites 9→20 — and a named surface is held to
  registered + cardless + footer-linked. Guards: `tests/unit/model-inventory.test.ts` (25), `tests/tools/storage-model.spec.ts`
  (6, real Cache Storage + measured wire, 2 mutants killed), `registry-drift.test.ts`'s two new exemption arms. Gates: tsc×2 = 0,
  lint 0e/**90**w (89→90: one `react-hooks/set-state-in-effect` on the mount read whose first write follows an `await`),
  unit **771/67**, browser **523/523**, build 34 stubs (`3184d07`, `reports/129`).
- **Hand-drawn blur areas that survive detection and reach the export.** Gen 2.x Q3 QR-1 (`reports/134`) — the roadmap's last
  open row, and an approved capability (DEC-Q4-3). `/face-blur` could only blur what the detector found; a face it missed, or a
  region that is not a face at all, could not be covered. Now an "Add blur area" button drops a box on the photo, and every box —
  added or detected — can be dragged to move, resized by its corner, and deleted. The hard part was not the drawing but the
  promise that a hand-placed box is **never silently discarded**: `syncFaceActivity` reconciles detector output by IoU and drops
  anything the detector did not return, so manual regions live in a **separate array** the reconciler cannot see, merged into the
  render/export geometry (`regions = [...faces, ...manualRegions]`) — a Quality-tier re-detection leaves a user box exactly where
  it was put, proven in the browser. A detected box the user drags **graduates** into that array, keeping its id so the overlay is
  not remounted mid-drag; the one place the arrays meet is suppression, where a detection landing under a drawn box (IoU ≥ 0.30)
  is dropped so it does not reappear as a second misplaced guess — while a box in an empty part of the photo never erases a real
  face. The shape is the sanctioned DOM-% overlay; the canvas pipeline is untouched, because every blur method already reads only
  a region's `x/y/width/height`+`active`, so a hand-drawn box blurs like a detected one with no new pixel code, and the geometry
  math is a pure `node`-testable module. One hand-drawn region also makes a faceless photo exportable (manual boxes count toward
  the gate). Two defects surfaced on the way: the Add button's click was swallowed by the before/after slider's `setPointerCapture`
  (fixed by stopping pointer propagation), and a resize assertion failed only under the harness — the fixture renders taller than
  the viewport, so a dragged handle falls below the fold and Playwright's mouse, unlike a person, never scrolls (fixed with a taller
  test viewport; no assertion weakened). Guards: `tests/unit/manual-region-geometry.test.ts` (13) and
  `tests/tools/face-blur-manual-regions.spec.ts` (3, incl. the survives-re-detection-and-exports promise). Gates: tsc×2 = 0,
  lint 0e/90w (baseline held), unit **810/810**, browser **527** (526 + one unrelated `image-resizer` parallel-load flake that
  passes standalone), build clean.

### Changed
- The Image Compressor's dimension-stepping passes now go through the shared whole-image
  resample instead of a module-local one, which is a **measured behavioural change**, not a silent
  refactor: the local version truncated the requested size (a float into `unsigned long`) and left
  `imageSmoothingQuality` at the platform default, while the shared helper rounds and asks for `high`.
  On `text-image.png` the downscale differs by up to 1 px per axis and by 2.1–9.4 % of pixels at the
  search's own step factors, and every probe encode came out **smaller** (12,581 → 12,280 bytes at
  scale 0.8, quality 0.72). The untouched-source short circuit at scale ≥ 1 is preserved, so the 1×
  artifact stays byte-for-byte identical (`reports/104`).
- Accessibility floor: a visible `:focus-visible` ring, a
  `prefers-reduced-motion` floor that neutralises animation and smooth
  scrolling, and one app-shell live region announcing export and processing state
  (`e6da385`).
- The homepage hero ends in an explicit Explore action that hands over to a named
  catalogue section, with the tool grid's headings beneath it instead of beside
  the page title (`293e877`).
- The homepage catalogue is grouped by category (`063d367`). `ToolDefinition` gained a
  required `category` carrying one of the five approved labels
  (`src/shared/types/toolTypes.ts:21`), all 29 entries assign one, and the page now
  renders one named section per category in `TOOL_CATEGORY_ORDER`, with the card titles
  a level below it (`src/app/HomePage.tsx:69`). The seeded shuffle still runs over the
  flat array and the grouping is derived from its result, so a replayed order stays
  inside its own category instead of being re-sorted by it. `ToolSearch` indexes the
  category and scores a whole-query category word, which is what makes "stylize" answer
  with exactly the seven tools of that group — no title, tag or description in the
  catalogue contains the word — and what keeps the five Edit tools ahead of the one
  Create tool whose description happens to say "edit" (`tests/smoke/home-categories.spec.ts`,
  `tests/unit/tool-category-ledger.test.ts`).
  A twelve-arm battery over the grouping, the taxonomy and the scoring — ten kills, one
  equivalent survivor, one inert control — left three findings worth keeping.
  (1) **Re-labelling a tool is invisible to the structural assertions and visible to the
  search-order one**, and the reason is that the tool's own prose keeps saying what it
  is: move Background Remover out of Edit and the group sections still agree with the
  data (both re-read it), while `edit` immediately returns a sixth tool. The taxonomy
  golden therefore lives in the ledger layer, where the expectation is written out
  instead of derived. (2) **The category does not beat the vocabulary.** For "convert",
  the two Stylize tools tagged `converter` outrank two real Convert tools (tag prefix
  300 + description 150 against a bare category match at 380), which is recorded as the
  ladder behaving as designed rather than bought back by inflating the weight — a tool
  that calls itself a converter is a stronger statement than the bucket it is filed in.
  (3) **A surviving arm is a question about the assertion, not only about the code.**
  Neutralising the per-token category term went green, so the term was measured rather
  than defended: the same eight queries dumped against the baseline and the mutant
  changed *membership*, not just order — with the term gone, "edit photo" returns eight
  tools instead of ten, and the two that disappear (Face Blur, Image Upscaler) are the
  ones whose catalogue text says neither word. The term is doing real work; the specs
  simply were not asking a two-word question. The seventh assertion asks it, and that
  arm now kills.
- One authored brand mark: the favicon is redrawn from the header glyph and every
  generated page inherits it from the built document, replacing three copies that
  had already drifted apart (`293e877`).
- `robots.txt` and `sitemap.xml`, generated during the build from the same route
  registry the HTML stubs derive from, with no build-date fields (`e5aac4e`).
- Public asset URLs are content-hashed, so a redeploy invalidates stale caches
  instead of pinning an old model or font file (`fcb8450`).
- **Header and brand-heading polish (Roadmap 05, follow-up to Q5-8 re-dogfooding —
  owner Area 1).** The owner asked for four small things on the top bar and the storage
  page, taken together so the header reads as one deliberate cluster instead of a switch
  with a badge bolted beside it. The settings gear now sits to the **right** of the theme
  control (it was to its left), and it is a bare icon — the filled circular badge
  (`rounded-full` + border + background) is gone, so it matches the weight of the toggle
  beside it rather than out-shouting it. The theme control itself became a compact
  animated toggler: the `w-14` pill switch — the widest thing in the bar — is replaced by a
  `w-9` icon button that morphs sun↔moon with a spring overshoot, which is what the owner
  wanted from Magic UI's `animated-theme-toggler` ("less space than a toggle switch, and
  animated"). It is *adapted*, not installed: the Magic UI original drives `next-themes`,
  and this app already owns its theme in `ThemeContext`, so adding the package would have
  bought a second, competing source of theme truth for a purely visual request; the
  component keeps the same click-to-`toggleTheme` wiring and the same `Switch to … mode`
  accessible name the a11y floor pins, and its inline transitions are clamped to ~0 by the
  global reduced-motion floor. Finally, the `/storage-model` "Model storage" heading was
  set in `DatatypeHero` while the home "CimaGen" wordmark uses `InkfreeBrand` — the two
  brand headings now share the home wordmark's exact stack, verified equal at the surface.
- **The preview now shows what the download actually is — a downscale, not an
  over-blur (Roadmap 05, follow-up to Q5-8 re-dogfooding — owner Area 3).** The
  owner's manual QA called a "serious" mismatch: they reported Blur Strength
  *inverted* in the browser preview (value 4 obscures the face, 36 reveals it) and
  the preview not matching the exported PNG. Reproduced against a fresh build with a
  rendered-pixel measure, the two halves split apart. The inversion is not real — at
  a phone-sized photo the preview and the download both fall monotonically as strength
  rises (4 keeps detail, 36 smooths it away), and the Q5-5 guard already proved the
  control is not flipped; a touch slider misread is the likelier cause, which is exactly
  what Q5-4's −/+ controls exist to remove. The parity half **is** real: the interactive
  preview runs on a canvas downscaled to `PREVIEW_MAX_DIMENSION` (1100 px) while the
  export runs on the full source, yet `blurRadiusPx`/`pixelateBlockSizePx`/feather are
  absolute *source* pixels — applied unchanged to the smaller canvas they over-blur it, so
  the preview stopped being a faithful miniature of the file the user downloads. The fix
  is a single `pixelScale` multiplier on those three absolute-pixel parameters: the preview
  passes `previewEdge / sourceEdge`, the export keeps the default `1`. At scale 1 (the
  export, and any photo already inside the limit) the output is byte-identical to before —
  the Q5-5 unit sweep still reads `blurRadiusPx(18)===18` — so nothing that was correct
  moved; only the preview changed, and it changed to match. Measured at equal resolution,
  the preview and the download now agree to ≤0.6% across strengths 4/18/36 (was a large
  over-blur gap). Two locks hold it: a unit sweep of the scaled helpers (scale 1 equals the
  frozen export mapping, every radius shrinks together, and scaling never re-introduces an
  inversion), and a browser spec on a new >1100 px fixture (`face-photo-large.jpg`) that
  compares the live preview against the downloaded PNG resampled to the preview's size.
- **The chicken was a model limit, not a pipeline bug — so the fix is honest copy
  (Roadmap 05, Q5-6 + Q5-7 — `reports/140`).** Dogfooding reported `/background-remover`
  badly failing an HD bird-on-grass photo: crest removed, subject partly eaten, hard
  edges, across every model and setting. The roadmap forbade blaming the model without
  measuring, so the pipeline was instrumented stage by stage on the real fixture. The raw
  DeepLabV3 foreground-confidence mask *already* omits the thin head plumes and most of
  the legs before any threshold or refine touches it, and the category mask classifies
  the animal as 0% bird / 15% car — the model does not represent this subject. That made
  it **Case A** (capability limit), and ruled the alternatives out by measurement: the
  extraction-threshold sweep recovers only +2.5 pt of opaque from 52→20 and pulls in more
  grass (Case B no); refine/HQ share the same raw mask and only soften it, opaque
  14.0→12.7% and semi-transparency 1.9→5.7% (Case C no); all three DeepLab tiers hit the
  same ~13–14% ceiling and the colour-heuristic tier is worse on busy grass (Case D no).
  No in-app knob or tier fixes a fine-filament subject, and a hair-matte model swap is an
  L3 weight/offline decision disproportionate to one photo. So the smallest effective
  intervention was truth: the balanced model card already warned about *class coverage*
  ("a product on a table") but not the *resolution dropout* that actually surprised the
  user, so its copy now names it — a firm silhouette, not a fine matte, with thin
  structures and small subjects dropped — and the claims test pins that disclosure so it
  cannot be quietly deleted. Processing behaviour is deliberately unchanged, because the
  evidence showed no honest behaviour change was available.
- **Blur Strength reads its own direction correctly (Roadmap 05, Q5-5 —
  `reports/139`).** Dogfooding flagged "smaller value → stronger blur," and the honest move
  was to measure rather than rename a label to match a glance. It is not inverted: the pipeline
  maps strength straight to a `blur(${strength}px)` radius and, for pixelate, to a block size,
  both monotonic non-decreasing in strength — a higher value blurs/pixelates *more*. The two
  mappings are now exported pure (`blurRadiusPx`, `pixelateBlockSizePx`) so a unit sweep locks the
  direction against a refactor quietly flipping it, and a browser leg proves it on **rendered
  pixels**: it samples the mean horizontal detail left inside a real blurred face region and shows
  the 36 setting smooths below the 18 baseline while the 4 setting keeps above it, so weakest
  detail survives at the lowest strength — the opposite of an inversion. The label and mapping are
  untouched because they were already true; only the guard is new.
- **Sliders gain an optional −/+ step control (Roadmap 05, Q5-4 — `reports/138`).**
  Dogfooding flagged the numeric sliders as hard on touch: a UA range thumb is a ~16 px
  target and a drag lands where the finger left it, so a precise value was luck. The fix
  lives in the shared control, not one feature — `RangeField` now takes an opt-in
  `stepControls` prop that flanks the track with a decrease/increase pair. Each press moves
  the value by *exactly one configured step*, not the arbitrary increment a thumb drag
  reaches; the grid maths is exported pure (`stepSliderValue`) and counts steps from `min`,
  so `0.2 + 0.05` reports `0.25` rather than `0.25000000000000006`, and a press at a bound
  is clamped and its button disabled rather than hidden. It is deliberately opt-in and
  default-off: the fourteen frozen originals in the equivalence fold render without it and
  stay byte-identical, and the change is a second door on the touch-tight sliders — wired
  onto all four face-blur controls (Blur Strength, Face Padding, Feather Edge, Minimum face
  confidence), whose 0.05 granularity is untouched, exactly as the roadmap asked — not a
  rebuild of all sixty-nine. The buttons hold the 24 px WCAG 2.5.8 floor (`/face-blur`
  mobile leg green) and the slider keeps keyboard, pointer and touch unchanged.
- **A model download now lands on a legible "stored" beat instead of vanishing (Roadmap 05,
  Q5-3 — `reports/137`).** Dogfooding read an ~11.5 MB download as "the modal disappeared
  immediately," and the temptation was to call the lifecycle broken. Instrumented across the
  four storage layers with the browser's own Resource Timing — not wall-clock — it is not:
  CimaGen's Cache Storage copy writes, deletes to zero, and rewrites correctly; a `304` proves
  the browser keeps a *separate* HTTP cache this page can neither see nor empty, and a measured
  re-download re-transferred the full runtime, so "instant" was a cache/already-stored effect,
  never a lost byte. What the code was missing was honesty about the outcome: the gate now holds
  one short `ready` frame ("Model files ready — stored on this device") before closing, so an
  instant store reads as *stored* rather than a modal swallowed by the tool. The beat claims a
  fact about the vault and never a transfer size, and it is **cosmetic** — the tool is released the
  moment the bytes land, not when the frame closes, so the dwell adds no latency to any later step
  (an A/B proved a version that gated the tool on the dwell regressed `upscaler.spec.ts`, whose
  two-consent flow the dwell would otherwise shift into an open dropdown). A stored download cannot
  be cancelled out from under the tool, the dialog's accessible name stays matchable by the consent
  helpers across all three phases, and the existing cache-honest copy (a re-download "may transfer
  less than the size listed") is untouched. Locked by a unit state-machine test and a browser
  `MutationObserver` that asserts the ready note carries no byte figure at the real surface.
- **`/storage-model` reads as a product surface, not a debug dump (Roadmap 05, Q5-2 —
  `reports/136`).** The report was functionally honest but visually raw: every model's
  file list expanded by default, status buried in an `X · Y of Z here` sentence, and the
  one button that *deletes bytes off the device* styled in the same neutral gray as a
  benign toggle. The card is now compact by default with status as a first-class colored
  dot (Downloaded / Not downloaded / Partly / CimaGen cannot see these files), the size and
  the runtime it also pulls as secondary metadata, and the per-file breakdown plus the
  consuming tools behind a `<details>` region. `Remove` is now unmistakably destructive —
  red text, red border, trash glyph — while keeping its accessible name so the same spec
  still drives it. The homepage accent tile and heading scale are reused so the page reads
  as CimaGen. The redesign is behaviour-preserving where it must be: opening the page still
  moves no model byte, the "fetched outside CimaGen" count stays on the *visible* row (a
  collapsed region can never bury the one disclosure the page may not hide), and every
  `storage-model.spec.ts` assertion — byte-honest download, delete-leaves-shared-runtime,
  orphan accounting, unseeable honesty — passes unchanged.
- **The header gains a route into `/storage-model`, and the theme switch earns its motion (Roadmap 05,
  Q5-1 — `reports/135`).** The model-storage report the consent gate exists to make honest was reachable
  only from the page footer, so finding a way in meant either scrolling to the bottom or typing the URL —
  a `settings` affordance now sits in the sticky header beside the theme control (`Header.tsx`), a named
  link (`aria-label="Model storage"`) rather than a menu, because one destination does not earn a dropdown.
  The discoverability guard is asserted where the reachability already was (`storage-model.spec.ts`): a
  header link exists and carries its accessible name, so the affordance cannot silently regress to the
  footer-only shape it replaces — and it lives outside `<main>`, so the deliberate "no catalogue card"
  census still holds. The theme toggle is refined in place, not swapped for a library: both the moon and
  the sun are now mounted and crossfade + counter-rotate as the knob slides, so the swap reads as one
  intentional motion instead of a pop, while the control keeps its fixed footprint (no layout shift), its
  `Switch to … mode` accessible name, and its `prefers-reduced-motion` neutralisation (the a11y floor's `*`
  rule still wins over `transition-*`). `reports/135` records why the magic-ui animated-toggler was read
  and not copied — it is built on `next-themes`, which this app's own `ThemeContext` already replaces — so
  adopting it verbatim would have added a dependency for a two-icon fade the existing stack gives for free.
- **The homepage trades an "Explore tools" button for a filter (owner redesign, 2026-11-17 — `reports/142`).**
  The button scrolled to a section that is already the next thing on the page, so it was removed rather
  than restyled. The five stacked category sections became one sticky pill row — `All 32`, `Create 9`,
  `Convert 5`, `Edit 8`, `Read 3`, `Encode 7`, counts derived from the catalogue — filtering a single
  grid in place. The pills wrap instead of scrolling sideways, because the mobile floor refuses a
  control that sits mostly off-screen; at 390 px that costs a second row and no gesture. The catalogue
  heading tree is now `h2` ("All tools") over one `h3` per card, since a filter is a control and not a
  section, and the `All tools (32)` region name is unchanged.
- **Recently used / pinned tools and a Ctrl+K search shortcut (owner redesign, 2026-11-17 — `reports/142`).**
  The hero carries a compact strip under the search box: every tool link on the page is recorded through
  one capture-phase handler (so a new surface cannot forget to), the last three opened tools become chips,
  and any chip can be pinned. The strip is three chips wide — three stored recents, three stored pins,
  pins first — so nothing is kept that the strip cannot show, and it wraps instead of scrolling sideways
  (a horizontal scroller painted a full-width grey bar under the chips on a phone). It is stored in
  `home-recent-tools` as `{ recent, pinned }` with ids validated against the catalogue, so a corrupt or
  foreign value renders an empty strip rather than a broken one. Ctrl+K (Cmd+K) focuses and selects the
  search input from anywhere; the listener lives in `ToolSearch`, which owns the input, and the browser's
  own address-bar search is suppressed for the chord.
- **The shuffle switch is gone; the arrow carries the state (owner redesign, 2026-11-17 — `reports/142`).** The
  toggle pill inside the Shuffle button was a second control saying what the button already said. The
  arrow now points right in grey when the authored order is showing and rotates 180° to a green
  left-pointing arrow when the seeded shuffle is on, with the rotation transitioned (and neutralised by
  the existing `prefers-reduced-motion` floor). `aria-pressed` still reports the state, so the control's
  contract did not move with its appearance.
- **The fifth catalogue label is `Encode`, not `Stylize` (owner redesign, 2026-11-17 — `reports/142`).** The seven
  tools in that group all turn an image into another encoding — ASCII, ANSI, pixel, emoji, line art,
  duotone, low-resolution — and the new pill row says so. The rename is data-wide (`ToolCategory` and
  `TOOL_CATEGORY_ORDER`, all seven catalogue entries, the category ledger and the related-tools rows),
  not a label painted over a stale value, so search for "encode" answers with the group. One measured
  consequence: `Image Compressor`'s description says *encoder quality*, so "encode" now returns eight
  results, with the category's seven ranked first — the search guard asserts that ordering rather than
  an exact set, and says why.
- **`/storage-model` reads as a dashboard, not a list (owner redesign, 2026-11-17 — `reports/142`).** The main content is
  now a back link and a brand heading, a full-width **OS & Browser Storage** card (a `role="meter"` bar
  against `navigator.storage.estimate()`, the measured "X in CimaGen's storage" sentence, a two-step
  `Clear cache to free space`, the persistence request and a `Why is this here?` link that opens the
  notes), then **Models and Runtimes** as two columns — runtimes/detectors beside the eight upscalers —
  and **Utilities & Language** as a three-card row (OCR runtime, English, Indonesian). The notes are a
  collapsed disclosure. Structural contract kept: each capability is still an `li` with its name as a
  heading and the "also pulls", "fetched outside CimaGen" and state sentences on the visible row, so
  download-byte honesty, delete-leaves-shared-runtime, orphan accounting and unseeable rows behave as
  before. Two deliberate deviations are recorded in the report: the bar is a **meter** (storage usage
  has no "done", and `JobProgress` keeps ownership of job progress), and there is no **Update** button
  (the vault holds one version per file, so "update" would re-download identical bytes).

### Changed

**Baseline — the Gen 2 migration.**

- Single route registry (`src/app/routes.ts`): every tool route is now
  declared once and lazy-loads its feature barrel.
- All 29 tools moved from flat `src/pages` + scattered utils/hooks into
  typed feature slices (`src/features/<slug>/`), converted in five gated
  waves; the app shell, content catalogs and SEO config followed
  (`src/app`, `src/shared`, `src/content`, `src/config`).
- PaperWriter route fix: a mistyped route/loader pairing could land users
  on a 404; corrected during the shared-Contracts wave.
- Import specifiers are explicit project-wide (`.js` for TS modules,
  `.tsx` for React components).

**Since the baseline.**

- **Four duplication claims, three of them about different products (`PG-18`, P2).** The row said
  *3 EXIF parsers, device framing twice, text-on-image six ways, icon generation split by platform*.
  Measured at the call sites, the first is the metadata tool's own **three-option selector**
  (`metadataMethods.ts:22/:35/:48`) dispatched by one `switch (method)`
  (`metadataExtractor.ts:78`) with no merge anywhere — folding it would delete two of three user
  modes; the "device framings" are a canvas `drawRoundedRect` (`htmlToCanvas.ts:70-73`) versus two
  stock device **photographs** used as a bezel (`AppIconPreviewCard.tsx:59/:67`); and the "split icon
  generation" is a JSZip platform manifest versus a single ICO container
  (`icoConverter.ts:59` `16 * images.length`). Executing the row as written would have removed three
  working features. The fourth claim was the right symptom at the wrong size: **16** files drew
  canvas text, most of them different jobs (two wrap by character count, three map cells, one lays
  text on an arc), and exactly **two** shipped the same three limbs — word wrap against
  `measureText`, the `letterSpacing` compensation Canvas2D does not apply, and a per-character
  stroke-then-fill draw with a manual alignment shift. That pair folded onto the existing
  `shared/lib/canvasUtils.ts` (four exports; +120/−0 there, −89 and −67 in the two features), keeping
  both shipped counting bases rather than unifying them, because unifying UTF-16 units and code points
  would move pixels on an emoji-bearing line for no reported defect. Identity proved twice — a 14-case
  matrix run against verbatim copies of both pre-fold functions through a content-varying fake
  context, and byte-identical artifacts from the built app (meme 16,845 B, watermark 10,103 B, same
  SHA-256 before and after). `tests/unit/duplicated-capabilities.test.ts` (18 tests, 7 arms, 3 planted
  mutants) pins the one-owner arms, the three-mode selector, the two framings and the two containers,
  and the honest residual: **14** feature files still draw their own text. The fold also moved
  `docs/dependency-load.md`'s figures, so they were re-measured — 118 assets unchanged, every library
  chunk identical to the byte, total **−6,367 B** — and the one rounded number in that exact-number
  table (`html2canvas.esm` 196,000) corrected to its real **201,041**. No route, option, copy or
  dependency changed; see `reports/118` for the three rejected folds and for a delegated census that
  had to be thrown out because its line numbers pointed at nothing.
- **The export-format list has one author again, and the guard that missed it now cannot
  (`PG-38` / `EV-166`, P2).** `tests/unit/export-formats.test.ts` hunted a private copy of the
  `[format, label]` list by matching the literal run `["png","PNG"], ["jpg","JPG"],
  ["webp","WEBP"]`. Two features had written those same three pairs in their own order —
  `image-compressor` as `jpg, webp, png` and `lowres-generator` as `jpg, png, webp` — so the
  single-source arm reported green while the duplication it exists to prevent sat in the tree
  (`reports/104` §8). The census now extracts every pair list and compares it to the owner **as a
  set**, which is what a list of formats is; the two reorderings stay in the file as fixtures that
  must be caught, beside the ones that must not be (a four-format list that merely contains the
  three, a two-format list, and the option-object shape a select takes). Both features fold onto
  the shared pairs through `imageExportFormatsInOrder()`, which is given only the **order** and
  hands back the owner's own tuples by reference — so no button moved, and that is asserted at the
  surface as well as in source: `/image-compressor` reads `JPG / WEBP / PNG` and
  `/lowres-generator` reads `JPG / PNG / WEBP`. Driving the reorder (the compressor's row emitted
  as `WEBP / PNG / JPG`) turned the new arm red while all eight older arms in that spec stayed
  green — every one of them asks for a button *by name*, so none of them could see the row
  reorder. The residual is named rather than folded past: two sites offer the same three formats
  as `{ value, label }` options (`bluearchive-logo`'s select, whose options carry a per-option
  description the tuple list has no room for, and the watermark batch panel's inline options), both
  already in the owner's order, and folding either would need an options-shaped owner with a single
  author — pinned at two, so a third is a decision rather than drift.
- **A failed export stops promising a file it will never send (`PG-37`, P2).** The export verb said
  `Exporting...` when it started and `Download started: <file>` when it delivered — and said nothing at all
  when it did not. Driving the built app with the browser's own null verdict on `canvas.toBlob` (the same
  induction that already proves the failure banner), **4 of 4** encode failures left the live region stranded
  on `Exporting...` (`/image-to-ansi-art`, `/image-compressor`, `/ico-converter`, `/image-resizer`), each
  alongside a correct `role="alert"` sentence — so a screen-reader user heard an honest error and a promise
  that contradicted it, and kept waiting. The closer is at the owner that opened the sentence:
  `liveAnnouncer.retireIfCurrent` withdraws a message **only while it is still the current one** (compared
  against the sentence as authored, since the store's zero-width repeat is its own private encoding), and
  `useExportSingleFlight.end()` calls it when nothing else is in flight — so the success path, which has
  already named the file, is inert, and a second format still encoding is never spoken for by a silence. **No
  fifth sentence was added**: the failure already has an owner, the assertive banner, and the polite region
  owes only the withdrawal. This also closes the `EV-167` premise that opened the row, which was wrong on both
  legs — `/image-compressor` and `/image-resizer` are not silent (they speak twice per export and are the only
  two of four driven `JobProgress` routes announcing the *export* verb), and no `JobProgress` surface
  announces its stage text, which is the coalescing policy `reports/93` measured as **EV-159** holding, not two
  missing clones; the prescribed `JobProgress`-announces-its-own-stage fix was refused, because per-item ticks
  like `Resizing 1 of 3` would reach a user as one utterance of whichever tick landed last. One handler moved
  to keep the new contract readable: `/lowres-generator` emitted from a `canvas.toBlob` callback that released
  the flight *before* handing the blob over, and is folded to a single deliver → release → clear exit. **Measured
  honestly:** that reorder has no observable surface difference today — a clear and an announce inside one task
  coalesce under `useSyncExternalStore`, and the mutant survived the browser suite — so the ordering is pinned in
  source across the **28** claim windows that also hand over a file, as contract conformance rather than a fix.
  Guards: 5 store arms (including *retire must not mute the verb for the next operation*), 3 ownership arms, and
  a browser arm that fails, retires, then succeeds — the healthy retry is what distinguishes a retired sentence
  from a muted one. Residual, named rather than folded in: `/html-to-image` is one of five features outside the
  funnel, so its export start was never announced and a failed encode leaves it reading *another verb's* sentence.

- **`/ico-converter` gives you one `.ico` with every size you selected, not one file per size (`PG-33`, P2).**
  The row asked which of the two shapes the product promises; the answer was in the artifact the page already
  advertises. `IcoConverterPage.tsx:30`, `src/content/tools.ts:132`, the README row and the SEO title
  ("Favicon Generator") all say *"`.ico` format with multiple sizes"*, and driving the built app said otherwise:
  one click handed over **6 files**, and every one of them parsed to `ICONDIR.count === 1` — six single-resolution
  icons, 266 + 442 + 1,670 + 2,211 + 4,865 + 11,005 = **20,459 bytes**, paced 84–99 ms apart, last file at
  **+725 ms**, and **7** live-region mutations (`Exporting...` then six `Download started:` sentences that
  superseded each other inside 460 ms). Meanwhile `convertToIco(canvas, sizes)` — which writes a multi-entry
  container and whose *default parameter is the six-size list* — had exactly one call site in `src`, always with a
  one-element array, so the branch the copy describes was unreachable from any UI. It was measured by importing the
  shipped module in a real browser: **20,429 bytes in one file**, `count = 6`, entries ascending, tiling with no gap
  or overlap, each payload's PNG IHDR matching its directory entry, the 256 width encoded as `0`, encoded in 212 ms —
  i.e. the same six rasters 30 bytes *smaller*, in the container the format has a directory field *for*. One click
  now yields `text-image.ico` and a **2**-sentence announce stream. Under HD-03 ("Toolkit first… prefer the utility")
  the single file is the utility path — six loose icons force the user to discard five or re-merge them elsewhere,
  and the "give me a set of files" job already has an owner: `/app-icon-generator` exports a ZIP. **Refused:** a
  one-file/N-files control, which would be a new promise and a new settings row with no second user (§32). What broke
  with the artifact had to be re-measured, not edited around: `ico-converter.spec.ts`'s title arm now asserts
  `count === 6` and the entry list instead of six single-entry files, and gains two arms — a **real browser decodes
  the container** (the downloaded bytes go through Chromium's own image stack, so the claim is not this repo's writer
  agreeing with this repo's parser) and **the container carries exactly the sizes the panel previews**.
  `ico-export-single-flight.spec.ts` keeps its guard because the same-task double click survives the fold: planting
  `if (false && !flight.tryBegin())` and rebuilding fails it with `settled after 2 download(s): text-image.ico,
  text-image.ico`. `announce-coverage` moved from `downloadCount: 6` to `1`, and the export card's plural *"Download
  ICOs"* — a label computed from a metadata *array index* — became the always-singular *"Download ICO"*, which is the
  kind of index coupling `export-card-single-source` and the rendered caption census re-pinned with it.
  **Residual, recorded not fixed:** `/paperwriter-creator`'s *Download All* still loops N files with the same 80 ms
  pacing (`usePaperWriterCreator.ts:124-135`) and is deliberately untouched — handwritten pages have no single-image
  container, so that is the same *shape*, not the same defect. Gates: tsc×2 clean, lint 0e/**89w** (unchanged), unit
  **622/58**, the ICO specs **8/8**, full browser suite **529/529** (4.4 m, exit 0; the +2 are the new arms).
  `reports/114`.

- **The statistic frame now fits the image it is drawn on (`PG-34`, P2).** The renderer was ported from
  `statistic_frame.py` with a fixed 108 px design written at `height − blockHeight − 50`, which assumes the tall
  canvases that script was run against. On a 128 px input the top line's block starts at **y = −116**, so the export
  was byte-identical whatever you typed (`c8ca5db0` before and after the edit) and the tool reported nothing.
  Measuring the fix found the other axis failing too, and failing on the case this repository's own spec calls the
  working one: the default bottom line, `SUCCESSFULLY UPLOADED!`, is **1030 px** wide with letter spacing, so on an
  840×566 upload the ink ran `x 0..832` — cut at both edges, in a file that looked clean. The fix is one function,
  `fitScale()`, and a `ctx.scale()` around the overlay: the layout arithmetic below it stays design-space and
  untouched, and because the scale is `Math.min(1, …)` it only ever shrinks, so an image large enough for the design
  (1226×288 for the default text) still gets the byte-exact 108 px layout it always had. `EDGE_GUTTER` (24 design px)
  keeps the white panel clear of the image edge, which is what makes "nothing is cut off" an assertion rather than a
  hope. **Measured on the built app** (`.scratch/pg34-sweep.mjs`, 13 shapes from 128×128 to 1400×900, portrait and
  landscape): every painted box strictly inside the canvas, and typing changed the artifact on all 13; the vertical
  extent is 234 px at 1400×900 — exactly the unscaled two-panel design, the proof the fit stood down — and 160 px at
  840×566, i.e. scale 0.685. The new spec test uploads `small-image.png` (128×128, and no pixel whose
  three channels all sit above 128)
  and reads the paint bounds back through `paintedBounds`, added to `tests/helpers/artifact.ts` because a checksum
  cannot tell a clipped drawing from a correct one. Non-vacuity: forcing the scale to 1 fails the new test with
  `the frame is cut off at the left edge`, while the route's two pre-existing tests stay green under the same revert —
  which is the measure of what the old assertions could not see. Declined on the way: the panel sits ~24 design px
  right of centre because the original centres on the text box and advances with the spaced width; that is the Python
  template's own arithmetic, cosmetic, and moving it would change the layout at scale 1 for no lost pixels.
  Gates: tsc×2 clean, lint 0 errors/**89 warnings** (unchanged), unit **607/57**, full browser suite **491/491**.

- **An enabled export button now means the picture is already on the canvas (`PG-35`, P1).** The nine Gen-1 gag
  creators gated their export card on *input* state (`disabled: !imageSrc`) while the download canvas was painted
  120–220 ms later behind a `setTimeout` debounce plus an async decode, so the first click after a change
  downloaded the **previous** frame — and because the filename is computed from React state at click time, what
  arrived was the old picture under the new name (`reports/109` §3). The fix is the flag the hooks already carried:
  `setIsRendering(true)` moves out of the timer callback into the scheduling effect, so it covers the debounce window
  as well as the paint; `exportCard.disabled` gains it (`!imageSrc || isRendering`, and `pokemon-card-creator`'s gate
  also gains the `!templates.length` its effect already refused on); and `bluearchive-logo`, whose export card is a
  component rather than a hook object, threads it through as a `disabled` prop that covers **Copy** as honestly as
  Download — both buttons read the same canvas. Guarding the flag's *exit* is not decoration: an effect-raised flag
  whose render bails on a null canvas ref would never come down, leaving a permanently disabled button and a spinning
  overlay, which is worse than the stale frame it prevents. Second half, one new type — `RenderTicket` in
  `shared/lib/canvasUtils.ts` — a per-attempt `{ active }` the effect revokes in its own cleanup, so a render the user
  superseded mid-decode neither clears the flag (reopening the button over an unfinished frame) nor writes its pixels
  over the newer ones. `paperwriter`'s catch is inside that check because its artifact is `pages` state: a superseded
  failure's `setPages([])` used to be able to land after the newer note succeeded and disable the export with nothing
  wrong on screen. `bluearchive-logo` needed no ticket — its `let active` closure was the in-repo shape this phase
  copied, alongside `useImageAdjust`'s synchronous raise and `disabled: !hasCanvas || isAdjusting`.
  **Measured on the built app** (`.scratch/pg35-gate.mjs`, 9 routes × 2 cases, 54/54): the export gate closed for every
  one of the 18 mutations and reopened in **153–242 ms**, and a click on the first 5 ms poll that found it enabled
  produced the settled artifact in all 18 — including the three pairs `reports/109` had measured *together*
  (`HELLO WORLD dc13b060` vs `TOTALLY DIFFERENT cbe7d93f`; `phlogo_LEFT 761 px 3c6591a1` vs `ZZZZ 776 px a15e78cb`;
  `PIKACHU 37f6d1e2` vs `SQUIRTLE 74b4ff1f`) now coming apart, with `duotone Original` returning a real 128×128 instead
  of the browser's 300×150 and `wasted` returning the upload's own 1000×673 rather than the square's 1000×1000. The
  overlap case — mutate, wait 200 ms so the superseded render is genuinely in flight, mutate again, click on the first
  enable — landed on the last frame on all nine and on neither earlier one.
  **The claim is now tested through the button, not around it.** The nine `PG-31` specs dropped their
  canvas-signature plumbing: `expect(pngButton).toBeEnabled()` is the settle signal, and a new
  `expectRepaintGate` helper asserts the control goes dark on the change and lights only on the finished frame, so a
  gate regression fails an *artifact* assertion instead of hiding inside a wait. `waitForNewRender` survives for the two
  routes the gate deliberately does not cover, and `waitForRenderQuiet` — whose only users were these nine — is deleted.
  Enforcement is a census, not a list: `tests/unit/render-debounce-gate.test.ts` (**6** arms) walks all of
  `src/features` and joins by shape (a `useState(false)` busy flag whose setter an effect writes, in a feature that also
  downloads), finding **21** features — **10** gated (the nine plus `image-adjust`, whose membership proves the detector
  reads code rather than names) and **11** named exemptions that each have to keep earning one of two structural proofs:
  seven gate on a *produced value* (`svgOutput`, `hasPixelArt`, …) and four re-derive the artifact at export
  (`removeBackground`, `renderMeme`, …) like `advanced-cropper` scales at export time — which is why the guard also
  refuses to let `advanced-cropper` acquire a render-flag gate, the one route whose first click was honest from the
  start. A planted pre-fix snippet proves both arms fire. Gates: tsc×2 clean, lint 0e/**89w** (from **82w**: seven
  `react-hooks/set-state-in-effect` warnings this fix *requires* — the flag must be raised in the effect body, which is
  exactly what that rule discourages, and `useImageAdjust.ts` already paid it; the alternative placement is the shipped
  defect), unit **607/57** (+6), full browser suite **490/490** (4.5 m). One earlier run of the same build lost
  `reliability/reset-defaults` once and passed it on retry — the load-sensitivity family **PG-25** already owns, not a
  new mechanism (`reports/110`).

- **Every caption in the app names the control it describes (`PG-36`, P2).** `reports/109` §4 opened this as
  "fifteen form captions on seven routes"; measuring the app instead of the nine cards someone was writing specs for
  found **46** unattached `<label>` sites in **29** files — **69** rendered instances across 32 routes, plus **48**
  controls exposed to assistive tech with no caption at all. The row also credited `CreatorInput`/`CreatorTextField`
  with associating their labels: neither exists, and the real shared owners (`ColorField`/`NumberField`/`RangeField`)
  were already correct. The highest-leverage site was the one the row could not see from the creator cards —
  `shared/ui/CreatorSelect.tsx` renders its caption as text next to a `<button>` trigger, which a `<label>` cannot
  attach to, so every route that uses the shared select inherited an unnamed control. It now carries
  `aria-labelledby={[caption, value]}`, which is what a native `<select>` under a caption announces (Chromium reads
  `Format PNG`). The other 30 files attach the caption by what the control *is*: `htmlFor`+`id` for a labelable field,
  `useId()` where the component renders once per item (meme's layer and sticker editors — a literal id collides the
  moment a meme has two stickers), `<span id>` + `aria-labelledby` for a captioned set of toggle buttons, `aria-label`
  where there is no visible caption, and a name for the two `<fieldset>`s that were used as disabled-scope wrappers
  with no `<legend>` to own them. **No new owner** — §32 refuses a `TextField` when every caption already had one, it
  just was not attached. Enforcement is a rendered census, not a regex, because the question is what the browser
  associates and not what the file spells (`ColorField.tsx` contains the string `<label>` in prose):
  `tests/tools/caption-association.spec.ts` (**36** tests) imports `appRoutes` (pinned 33, so a route that exists gets
  asked), runs one three-arm census per route — dead `<label>`, caption-less control, nameless group — and holds all
  three at **0** on every route. It pins its own sight: **≥130** captions, **≥133** controls, **≥17** groups app-wide,
  three routes named `EMPTY_ON_PURPOSE`, and a planted pre-fix trio (bare caption, placeholder-only input, unnamed
  `role=group`) that all three arms must report. That pin is what caught the guard's first version reading **32 empty
  shells** — `main` and `main.childElementCount > 0` both fire before the lazy feature chunk mounts, so an unread app
  looks exactly like a fixed one; the mount signal is now the `h1` every tool page paints through `ToolPageLayout`.
  **The second half of the row is what turns it into a claim:** 20 specs now reach their fields by name instead of
  `nth()`/placeholder, which is how the suite found three real consequences of the fix — `watermark.spec.ts` opened
  its Format and Scale selects "by the label they currently show", and after the rename that text matches the
  *closed* listbox's `pointer-events-none` option instead of the trigger (retried until timeout); `shared-color-field`
  reached the select through a `<label>` that is a `<span>` now; and `getByLabel` matches any element whose
  `aria-labelledby` contains a node with that text, so `Custom width` names both the trigger ("Viewport preset Custom
  width") and the number field — role-scoped. All three were re-measured green, and a spec that used to pass by
  filling the wrong field now cannot. Gates: tsc×2 clean, lint 0e/**89w** (unchanged), unit **607/57**, new guard
  **36/36**, full browser suite **527/527** (4.9 m, zero flaky — the +36 are this guard's arms).

- **A control the page hid from the eye was still a tab stop, and an enabled export was serving the previous picture
  (`PG-25`, declared P3 — it held two P1s).** The row opened as *"the suite's page boot is load-sensitive"*. Costing
  the boot says it is not: **1,884** contended boots p50 **379 ms** / max **627 ms**, per-route first paint max **436
  ms**, and **695** browser contexts in 120 s with **0** connection refusals — what the suite actually pays is ~**5.9**
  TIME_WAIT sockets per boot, which is `localhost` plus a fresh context, not the app. Three things come out of that
  bucket. **(1)** A closed `CreatorSelect` panel is `opacity-0 pointer-events-none`, and the keyboard honours neither:
  **136** invisible tab stops measured on the built app — **135** select options across the 16 routes that render a
  select (21 on `/image-to-pixel` alone) plus the home page's hidden "Back to top". `role="listbox"` exists in exactly
  **one** file, so one `inert` on that owner and one on the back-to-top button buy them all back; the count is now
  **0**, pinned as the mobile floor's new sixth claim on 33 routes × 2 widths with a **two-limb mutant** (an injected
  `opacity:0` button must be reported, the same button inside `inert` must not — a one-limb guard would defend the
  opposite of the fix). The trigger also gained `aria-expanded`/`aria-controls`, so the disclosure state is announced.
  **(2)** `/html-to-image` disabled its export on `!capturedCanvas` — and during the tool's own 260 ms debounce that
  value **is the previous document**. Measured on the pre-fix build: **16/16** clicks at fill+0/100/200/300 ms
  exported the replaced document, every one with the button already enabled, each raster 1568×1028 with zero red
  pixels where its centre should have been `#ff0000`. It now raises `isRendering` synchronously in the scheduling
  effect (before the `setTimeout`, so the flag covers the window and not just the paint) and puts it in the gate:
  **28/28** fresh across fill+0…2000 ms, button enabled **0/4** in exactly the windows that were stale. The durable
  half is a new spec arm — after a markup change the PNG button must go *disabled*, then enabled, then the artifact
  must carry ≥90,000 pixels of the new block and **zero** of the old. It is the first assertion in that file that can
  see the window: its existing settle signal polls the preview canvas's *dimensions*, and both documents paint
  1568×1028. **(3)** PG-35's six "gates on a produced value" exemptions were measured rather than assumed, and a
  produced value is not a fresh one: upload A, upload B, click the instant the control answers → **A's artifact
  18/18**, zero fresh, control enabled on arrival 18/18 (`lowres-face-photo.png` carrying `lowres-text-image.png`'s
  bytes, `face-photo.svg` carrying text-image's SVG). Six P1s on six live routes, opened as **PG-39** with the table
  attached instead of six product fixes riding along inside a test row. `#166`'s panel-transform race closes as
  measured-and-not-reproducible: the panel scales `95 → 100` from `origin-top`, so its top edge travels **0.00 px**,
  and a `force: true` click at open+0/20/40/80/120/200/400 ms committed the tapped value **6/6** at every window on
  three routes, zero wrong-target — and the `inert` fix did not take the animation away (closed reads `opacity 0,
  inert true`, rest reads `opacity 1, inert false`, transitions registered between). Gates: tsc×2 clean, lint
  0e/**89w** (unchanged), unit **672** (membership moved exempt → gated; the count did not), browser **500** (532 →
  500: the width matrix now boots each route once — legitimate because the resized floor is *byte-equal* to a fresh
  boot on **33/33** routes — and the new gate arm is +1). One run in three lost `/ico-converter`'s boot poll with an
  almost-empty `main` and was green either side of it; locally `retries: 0`, so that transient turns the gate red.
  Recorded as a residual — a retry policy is an owner decision about what a red gate means, not something to slip in.

- **Thirteen hand-written cuts of the same string now have one owner (`PG-32`, P3).** The row said "four identical
  private `getBaseFilename`s and a shared owner that does it a fifth way"; measured on `1d2ca55`'s blobs it is **13**
  files with **13** strip expressions — **5** of them hidden inside a feature-local helper (`getBaseFilename` ×4 plus
  `baseName` ×1 in `resizeBatch`, whose different name made it invisible to an identifier census) and **8** inline —
  split across **2** regex spellings (`/\.[^/.]+$/` ×8, `/\.[^.]+$/` ×5, the owner among the loose five) and carrying
  **9** fallback sites over **7** distinct words, where the row counted **5**: it missed the two ternaries that fire on
  an empty *filename* (`duotone`, `statistic-frame`) and the two that fall back *before* stripping (`wasted-creator`,
  `batchWatermark`). Same failure class PG-30 recorded about itself — an identifier-shaped census on a regex-shaped
  family under-counts by construction. The fold is behaviour-preserving and that was checked before it was claimed:
  both spellings are in the guard as executable functions, equal over a 12-name corpus of what these sites actually
  receive (`.png → ""`, `archive.tar.gz → "archive.tar"`, `noext → noext`, `"" → ""`), diverging on exactly one class
  — `photo.pn/g`, where the loose form cuts from the *first* dot — and no site can receive it, because every one is
  handed a bare `File.name` or a filename this app built. The **strict** pattern is the one kept because it is the one
  that cannot reach into a path (`stripExtension("dir/photo.png") === "dir/photo"`), so the fold holds even if a name
  ever does grow a separator. One exported `stripExtension()` in `shared/lib/exportImage.ts` — the module **12** of the
  13 files already import, and the thirteenth is imported by one that does, so no new chunk edge appears — with the
  regex's reason written in its docblock and `downloadCanvas` calling it instead of hand-writing the loose fifth. The
  **9 fallback words stay each feature's own** (HD-07's scope: they are the names a user sees in a download), now as
  **11** visible expressions because the two-artifact features repeat their word where a helper used to hide it; the
  owner's body is pinned fallback-free. `metadataFormatting`'s `split(".").pop()` is named as an exemption, not hidden
  from the census: it derives the *extension* — the inverse job, one caller, and a `getExtension()` owner would be an
  abstraction with one user (§32). The guard walks `src` by code shape, pins the population (12 consumer files, **14**
  feature sites, **1** owner site), proves its own non-vacuity on 7 verbatim pre-fold snippets and refuses 4 unrelated
  `replace` calls, and a mutant battery killed 5/5 planted re-duplicates with an inert control staying green — one leg
  first reported **NOT RUN** because its two-line anchor never matched the file's CRLF, which is not a pass and the
  script says so. No user-visible behaviour moved on any route, so no browser leg was written for this fold: the suite
  is a regression gate here, not a proof of new behaviour. Gates: tsc×2 clean, lint 0e/**89w** (held), unit **683**
  (+11 arms, 61 files), browser **506/506** in one clean run (4.7 m, zero reds, zero retries). `reports/121`.

- **Nine features hand-wrote the same five canvas statements, and the census found the copy that differs by pixels
  (`IN-03` item 3, P3).** Re-derived from `41128cf`'s blobs rather than from the row's wording: the whole-surface 1:1
  blit — resize `target` from `source`, take its 2D context, clear it, draw at the origin — was written out **9** times
  over 9 features as *the same text*, differing only in a comment, in brace style around one `return`, and in whether
  the local context is `ctx` or `context`; the aspect-fit downscale was written out **2** times identically
  (`face-blur`, `image-upscaler`), where the two bodies differ in exactly one token because `ctx2d(canvas)` *is*
  `canvas.getContext("2d")!`. Both now live once in `shared/lib/canvasUtils.ts`, and "behaviour-preserving" is an
  executed equality rather than a claim about intent: the ledger holds all **11** frozen pre-fold bodies verbatim,
  strips comments, inlines that one-liner, unifies the two context names and the two `if` spellings, then compares each
  against the owner's **whole** contract — so the fold cannot pass by dropping the guard or by checking the context
  instead of asserting it. Two arrived differences were kept, not tidied: the owner takes its context with
  `getContext("2d")!` because all nine copies note that the `!` freezes the pre-migration `TypeError` (routing them
  through the throwing `getContext2d` would swap the error type, a behaviour change no cleanup owns), and the redundant
  `clearRect` after the resize stays because nine features shipped it and deleting it makes the owner promise something
  they never did. What did *not* fold is pinned by name, not left to the next reader: **11** further blit sites in
  **10** files split into checked-context copies that return where this throws (`4`), creator editors whose guard lives
  outside the blit (`3`), sites that size from an `HTMLImageElement` rather than a canvas (`3` in `2` files), and
  `reduceColorDepth`; and of the **3** aspect-fit authors only the owner asks for `imageSmoothingQuality = "high"` —
  `background-remover`'s and `watermark-tool`'s copies never set either smoothing line, so they resample at the context
  default and unifying them would move pixels, which is a product decision this row does not make. Two residuals shipped
  under the owner's own name and were renamed to what they do — `drawCanvasSurfaceIfContext` (**2** definitions, **4**
  call sites) and `fitCanvasToMaxDimensionDefaultSmoothing` (**1** definition, **4** call sites) — identifier-only
  edits, because "one owner"
  has to survive a grep. `html-to-image` is the one feature that gains a module dependency (**8** of the 9 already
  imported it), and no chunk appeared or disappeared: measured over both builds, **116** JS chunks either way,
  3,793,700 B → **3,792,374 B**. The row's other half — a shared processing-queue hook — is declined on its own numbers:
  per-item status has exactly **1** consumer and the two existing queues still disagree on append-vs-replace and
  sequential-vs-`Promise.all`, and §32 refuses an abstraction with one user. The guard is **15** arms (shape census,
  population pins for 9 importers/**15** calls and 4 importers/**4** calls, a partition check, op-log arms for statement
  order and the short-circuit, non-vacuity refused on 2 checked-context and 4 unrelated snippets), and its battery killed
  **11/11** mutations — including a re-added copy whose operands are renamed, which no text diff can see — with both
  inert legs green and every restore sha-verified. Gates: tsc×2 clean, lint 0e/**89w** (held), unit **698** (+15 arms,
  62 files), browser **506/506** in one clean run (4.7 m, zero reds, zero retries). `reports/122`.

- **The six routes that handed back the previous picture on a fast click now wait for the render that made the
  artifact (`PG-39`, P1).** PG-25 opened this row by measuring PG-35's *named exemptions* instead of trusting them:
  upload A, upload B, click the export the instant it answers → **A's artifact 18/18**, fresh **0/18**, control enabled
  on arrival **18/18**, first answer **76–111 ms** — `/svg-converter`, `/image-to-ascii`, `/image-to-ansi-art`,
  `/image-to-emoji-mosaic`, `/image-to-pixel`, `/lowres-generator`, with `lowres-face-photo.png` carrying
  `lowres-text-image.png`'s sha. **The gate expression was never the defect.** `lowres-generator` and
  `/svg-converter` already had the busy flag in their gate (the latter through `SvgExportCard`), and four others read
  a produced value that was honest about *existing* and silent about *when* — which is why the guard has two arms and
  why placement was the thing that shipped broken. Per route: raise the flag when production is **scheduled**, before
  the `setTimeout`, keep the guard-path clear, keep the per-invocation token that drops a superseded run's pixels
  (`let active` ×5, the bump-to-supersede `runId` ×1), and put the flag in the control — `isProcessing` through
  `exportCard` into **13** `disabled` sites across four cards. Cancel rather than requeue on all six: the newest
  settings always schedule their own run, so the last writer is by construction the current input, and a queue would
  cost a per-feature owner with nothing to own (§32). Measured after: the same six arms refuse a mid-flight click and
  the next artifact is the new one — one artifact assertion per route, because the guard still cannot see the
  production time of a value (svg's is the parsed document's layer count, pixel/lowres the raster fingerprint, the
  three text tools the on-screen grid against the downloaded bytes). `setError(null)` moved with the flag on the five
  `useEffect` renderers — the error clears when a render is scheduled, not when it starts, the same two-write hoist
  `/html-to-image` shipped in PG-25 (`useHtmlRenderer.ts:51-52`); svg's stays where it was. The guard gates **17**
  features and exempts **4**, from the same **21**: the population did not move, six crossed out of the exemption
  column, and `gate-needle` was deleted as a *proof* rather than kept as a preference. **PG-40 fell out of the first
  suite:** `/image-to-pixel` lost its
  single-flight row **1/1** because `previewScale` is both derived from the artifact and a dependency of the effect
  that produces it, so an upload runs the whole pipeline twice — measured open 256 ms, closed 271–455 ms — and the
  triple click lands in a window where the gate is shut over an artifact that is already correct. The harness now
  waits for a gate that is open *and stays open* 300 ms, which is its own readiness signal and not a weaker gate
  claim; the double pass is PG-40's to fix. Gates: tsc×2 clean, lint 0e/**89w** (unchanged), unit **672**, browser
  **506** (+6 — one artifact arm per route).

- **One artifact is painted once, at its own zoom.** PG-40, the row the bullet above opened. `previewScale` was a
  `useMemo` over `pixelArt` *and* a dependency of the effect that calls `setPixelArt`, so every new artifact ran the
  whole pipeline twice — once at the fallback **8**, once at the settled zoom. Measured on the built app with a 4 ms
  sampler: an upload painted `64×64` and then `144×144` **191 ms** later; replacing the image painted `1350×882`
  (the new 75×49 grid drawn at the *old* zoom 18 — a 9× oversized canvas) before `450×294`, **313 of 614 ms** spent on
  a frame nothing ever showed. The gate opened between the two for **4–6 ms** in two runs and never opened in a third,
  which is why a `requestAnimationFrame` sampler missed it entirely and reported "0 transitions". The zoom is now read
  off the artifact that just arrived (`Math.max(result.width, result.height)`) and is out of the dep array. Nothing
  about the picture changed: the settled rasters are byte-identical pre/post (`5862f35a`, `dbdb119c`, `661f19c2`) and
  so is the exported PNG (`ed7e5bc4`, 338 B) — the export never read `previewScale`, only `pixelArt` and
  `settings.outputScale`, which is what made the second pass pure waste. Settle is **256→201 ms** for an upload and
  **614→301 ms** for a replacement. Guarded by a **6-arm** ledger on the shipped hook (dep array is exactly
  `[backgroundValue, imageSrc, settings]`; `createPixelArt` before the zoom before `renderPixelArtCanvas`; one
  artifact = one `createPixelArt` + one `sourceToCanvas`; the clamp parsed out of the source and *executed*, so
  `8×8→144` and `75×49→450×294` are the shipped formula's own answers, not the spec's; the frozen pre-fix `useMemo`
  refused) plus a browser leg that asserts the **paint sequence**, proven red on a rebuild of the pre-fix hook
  (**1 failed, 3 passed**, received `+ "64x64,64x64"`). Two residuals stated rather than smoothed: the 4 ms
  open-window itself is asserted nowhere, and `previewMeta.previewScale` is still carried to the card and unread.
  Gates: tsc×2 clean, lint 0e/**89w** (held), unit **704/63**, browser **507/507** in one clean run (4.5 m),
  **−25 B** over an unchanged **116** chunks. `reports/123`.

- **Four ways of saying "how big is this file", and the two that were the same sentence.** PG-41, the row
  `reports/104` §4 opened as a promise and never filed. `resizeBatch.ts`'s `bytesLabel` and
  `CompressorPreviewCard.tsx`'s `formatBytes` were **byte-identical bodies** reading the same `file.size`, and they
  survived four phases of cleanup because the docblock argued that *"a shared formatter would silently rewrite three
  existing screens"* — which is true of two of those three and was never re-checked against the pair standing in front
  of it. Measured on the built app, 3 fixtures × 4 routes, before cutting anything: `/image-compressor` and
  `/image-resizer` print `1.41 MB` / `38.6 KB` / `18.7 KB` for the same file, `/metadata-viewer` prints
  `1.4 MB` / `39 KB` / `19 KB`, and `/watermark-tool` prints `1.4 MB` / `38.6 KB` — already identical in the KB band and
  **one character** from the owner in the MB band (`.toFixed(1)` against `.toFixed(2)`). So the fold is cut exactly to
  the agreement: the pair went onto `shared/lib/fileValidation.ts`'s `bytesLabel` with **0** visible text change, and the
  two divergences stay where they are, named and pinned, because choosing `1.41 MB` over `1.4 MB` is copy (HD-07) and
  not a cleanup (§32 — no behaviour change riding along with a fold). Guarded by an **8-arm** ledger that censuses `src`
  by *shape* — a `: string` function that compares against 1024 *and* emits two or more byte units, so it sees
  `formatBytes`, `bytesLabel` and both `formatFileSize`s without consulting a name list, and refuses the whole-KB
  `kilobytes`, which is **executed** as an exclusion instead of argued — pinning the population at **3** files,
  re-proving the owner's body statement-for-statement against each body it deleted, counting **7** call sites in **3**
  importers so a partial fold cannot read as done, and refusing both pre-fold spellings it exists to catch; plus a
  **4-arm** browser leg that reads the two tools' rendered text and requires the *same string*, and requires
  `/metadata-viewer` to still disagree. Mutation battery **4/4 red** with sha-verified restores (a 14th copy re-planted
  → 2 arms; the owner's KB decimal drifting → 2 arms; an exemption equalised without a copy decision → 1 arm; one folded
  tool printing its own MB → both browser agreement arms), control green on both suites, touched-file digests unchanged.
  **The battery found two things about itself:** its first draft `continue`d past a failed build and skipped its own
  restore, leaving the plant in `CompressorPreviewCard.tsx` — where the guard's consumer-count and null-convention arms
  caught it on a tree that reported "restored"; and `vite build` alone does not rewrite `robots.txt`/`sitemap.xml`, so
  that run's dist lost two `smoke/seo-artifacts` arms that have nothing to do with bytes. Both are now structural:
  restore in `finally`, digest-check the whole touched set, and build with `npm run build` before any browser gate.
  `docs/testing.md`'s spec census moved 55 → 56 with the new tool spec, which `tests/unit/docs-claims.test.ts` refused
  until the doc said so. Gates: tsc×2 = 0; lint **0e/89w** (held); unit **704 → 709** (+8 arms, −3 for the queue's
  deleted `bytesLabel` table, **64** files); browser **511/511** in one clean run (4.5 m, exit 0 — the run before it lost
  `image-adjust.spec.ts:367`, which is green alone **9/9** in 8 s and is the contention PG-25 already carries rather than
  a byte story); **−86 B** over an unchanged **116** chunks (CSS untouched at
  58,838 B). `reports/124`.

- **Five surfaces that were still fading their disabled export buttons now grey them, and the last card that
  rendered its metadata four-across renders it two-across.** PG-29's docblock claims no card hand-writes the
  disabled fade again; **5** did, byte-identical (`face-blur`'s and `image-upscaler`'s result-details cards,
  `meme-generator`'s toolbar, `watermark-tool`'s batch panel and editor header), so a disabled download read
  differently on 5 of 31 routes than on the other 26. They survived because the guard counted file *names*
  (`*ExportCard.tsx`), and `reports/105` §2 mis-described the card guard's matching blind spot as the same
  thing: that one scanned all of `src` and missed two clones only because it looks for the *word* "Export" and
  both cards head themselves "Result Details". Two different mechanisms, so two different fixes — the button
  scan now walks all of `src/features` rather than a curated list, which is the structural part, and it
  immediately returned **4** controls that wear the export tone but are not export actions (meme's Add Text
  Layer, Add Sticker, Open Layer Image, watermark's Reset). Those are folded **not** at all: they're classified
  into an exemption list the guard asserts at length 4, so a fifth one fails until someone names it and says
  why. `face-blur` and `image-upscaler` also hand-wrote the shell's exact box, so they went onto
  `CreatorExportCardShell` in the same change — a grey button inside an unowned box is still an unowned box —
  with **0 new props** and **0 edits to either owner**. Two visual consequences, both previously decided and
  arriving late: disabled export controls turn solid grey instead of half-fading, and the upscaler's metadata
  grid loses its `md:grid-cols-4` (the card guard had exempted that file by name as "not an export card";
  folding it empties the exemption, and PG-09 had already measured 4-up was never the intent — every route was
  2-up at 390px). `background-remover`'s metadata grid stays hand-written: the repeated part there is a grid,
  not a card, and exporting a `MetadataCell` for two remaining users buys a new abstraction with one file.
  Handlers, labels, accessible names and disabled *conditions* are unchanged on all five; the image-upscaler's
  second grid stayed a shell child because `resultSummary` already holds a `Model` row, so merging the two
  would reorder what the card *says* — content, not chrome. Ledgers re-pinned by measurement (adopters 28→33,
  open 49→55, secondary 8→9, exemptions 4). Verified by driving the built app: `/face-blur` and
  `/watermark-tool` disabled controls computed `rgb(28,30,38)` on `rgb(107,110,117)` at **opacity 1**, meme's
  format buttons computed primary-600/white after a real upload, and the upscaler card rendered 4 cells in 2
  tracks. That pass also corrected the claim it was checking: the meme toolbar does not exist at rest — the
  page is a template gallery until an image loads — so a probe that only opens the URL reports nothing. Gates:
  tsc×2 clean, lint 0e/**82w** (unchanged), unit **598/55**, the two export guards **33** passed, full browser
  suite **465/465**.

- **The export button stopped being hand-written twenty-five times.** PG-09 folded the export card's *chrome*
  and deliberately left the button, "because a button inside the payload would have needed its own census of
  enabled/disabled colour states per route." `reports/102` ran that census and found the roadmap's three-shapes-
  across-24-cards undercounted by one surface (`background-remover`'s output panel carries the tone too) plus three
  accidental mechanisms: five cards authored a 2px `px-4 py-2.5` drift nobody specified; label colour was driven two
  ways (the `text-white` class, and — in `bluearchive-logo` — the identical white as an inline `style`); disabled was
  driven two ways (`ocr`/`metadata`/`pdf` hand-recomputed the grey-fill/tertiary-label **pair**, everyone else just
  faded with `disabled:opacity-50`). Eight tertiary copy actions sat beside the accent downloads in five cards, two
  carrying a stray `border`, and two cards had grown private one-file owners. One shared `ExportActionButton` now
  holds the family, and every one of its three props is a measured count — `tone` (two values, 8 secondary sites),
  `size` (two values, the 3 converter CTAs), `fullWidth` (4 sites) — with the **disabled pair as the owner's own
  behaviour**, the roadmap's literal remedy, not a prop added to preserve the accident. The drift is folded, not
  promoted: `py-2.5` → `md`, `text-white` → owner `color`, the two borders → `border-none`. Two deltas reach pixels
  and are named rather than smoothed — the five drifted cards render 2px shorter, and every disabled primary is now a
  solid grey control instead of a half-faded accent (the `h-11 → h-10` colour-phase precedent); labels, accessible
  names, enabled/disabled *conditions* and card chrome are unchanged everywhere. The guard pins all 25 surfaces to
  their measured open/secondary/lg/fullWidth counts (46/8/3/4), refuses any raw `<button>` wearing the export tone
  (with verbatim pre-fold snippets and a planted survivor proving it fires), and pins the owner contract; a browser
  arm drives the real surfaces — `/advanced-cropper`'s disabled button is grey at **opacity 1** and flips to
  accent/white on a genuine upload, `/app-icon-generator`'s CTA fills its card, `/color-palette-extractor` shows
  both tones with different computed fills in one view. Gates: tsc×2 clean, lint 0e/**81w**, unit **532/51** (+7),
  shared-export-button **3/3**, full suite **420/420**.

- **The hex box beside a colour swatch stopped taking whatever you typed.** `reports/96`
  counted three hand-written `#rrggbb` inputs and none owned the value it stored: the two in
  `app-icon-generator` (`backgroundColor`, `badgeColor`) wrote the raw keystroke into state with **no
  validation at all** — `#f`, `#12`, `#gggggg` were all legitimate colours until the renderer disagreed, and
  it is the *state*, not the swatch paint `ColorField` normalises, that export reads; `thumbnail-creator`'s box
  guarded the shape (`/^#[0-9a-fA-F]{0,6}$/`) so garbage never landed, but committed nothing on blur and let an
  incomplete `#12` sit in state anyway. The remedy is a commit rule owned by whoever holds the value — the text
  box, **not another prop on the colour owner** — so it mirrors the numeric owner's draft model: typing a complete
  hex commits live so previews keep moving, an in-progress or invalid draft is never snapped over mid-word, and blur
  either normalises a real hex (`#abc` → `#aabbcc`, `#FF8800` → lowercase `#ff8800`) or discards the draft back to the
  last committed colour. One shared `HexColorInput` now holds all three, and the three boxes gain an accessible name
  (`aria-label`) they never had. The guard proves the fold — every `<ColorField>` block refuses a hand-written text
  child, the `{0,6}` anti-pattern is gone from `src`, the owner is the sole definer of `normalizeHexColor`, and a
  non-vacuity arm plants a survivor the counter must catch — and a browser arm drives `thumbnail-creator`'s swatch as
  a committed-state oracle: an incomplete `#12` and `#gggggg` never move the swatch and blur reverts them, `#00ff00`
  commits before any blur, `#abc` normalises on blur and `#FF8800` settles to lowercase. Gates: tsc×2 clean, lint
  0e/**81w**, unit **525/50** (+24), shared-hex-color-input **5/5**, full suite below.

- **The cropper's reset stopped lying about how much it undoes.** `advanced-cropper` shipped a button labelled
  `Reset` *inside* its settings card (`CropToolbar`, between the Scale-Multiplier slider and the checkboxes) that
  `reports/94` §4 drove and found restores only **6 of the 15** keys — zoom/rotation/offset/flips yes, Scale
  Multiplier and a toggled checkbox no. PG-05 had exempted it on the theory that the toolbar container scoped the
  word; PG-27 records that theory fails because the toolbar sits *in the panel*. The honest remedy was the label,
  not the behaviour: widening it would have silently started resetting aspect ratio, crop shape, output width and
  the checkboxes — the feature expansion PG-05 declined in this card, on the product's busiest tool. So the control
  is renamed **`Reset view`** with a tooltip naming the six keys it actually returns, icon and wiring untouched. It
  is the same principle PG-26 shipped one commit earlier — a scoped reset says its scope instead of borrowing the
  generic word. The guard flipped to match: the bare word's census drops **three owners → two** (sample markup,
  watermark layers), the exemption now states the scoped name, and the browser arm first proves *no* bare `Reset`
  lives in the cropper card, then shows `Reset view` honouring its own label. Deliberately not claimed: the
  fifteen-key object still has no whole-panel way back — that is an open question, and PG-27 only removes a lie
  from a label. Gates: tsc×2 clean, lint 0e/**81w**, unit **514/49**, reset-defaults **6/6**, full suite below.

- **`bluearchive-logo` got a way back for its knobs that cannot eat its words.** PG-05 shipped a `Reset` to
  eleven panels and *exempted* this one by name: two of its five settings fields are the user's typed text
  (`leftText`/`rightText`), so a whole-panel reset would have deleted content — a refusal `reports/94` §4 recorded
  and pinned as a source literal. That was the right no, the wrong resting state: the three real parameters still
  had no edge home, and the exemption arm risked rotting into a hiding place (the failure that very guard warns
  about). The fix is a **split, not a button**: `useResettableSettings` now owns only `decorationOffsetX/Y` +
  `transparentMode`, the text fields stay two plain `useState` written per-field and never in the resettable object,
  and the `Reset` sits in a new `Layout` group beside exactly the controls it restores. The shared control gained one
  **optional `title`** so a scoped reset can say what it covers instead of overclaiming "this panel's settings" —
  PG-27's half-reset hazard stopped from the other side — while its visible `Reset` label stays single-owned
  (PG-05's arm 2). The guard flipped: `bluearchive-logo` leaves `EXEMPT`, joins `adoptingFeatures` (**eleven → twelve**),
  and a new arm requires the resettable defaults' keys to be *exactly* the three tunables — fold a text field in and
  it goes red. A browser arm drives it live: typing does not light the button, toggling transparency does, and the
  reset returns the checkbox **while leaving the typed words on screen**. It also caught its own regression — the
  split briefly left the render effect reading a per-render `settings` object, so `exhaustive-deps` rose **81 → 82**
  warnings and the debounce would have re-armed on unrelated renders; reading the locals put lint back on the
  **81** baseline. Gates: tsc×2 clean, lint 0e/**81w**, unit **514/49** (+1), scoped browser arm green, full suite below.

- **The thumbnail page now sells the tool it actually is.** The completed-render pass (**8** creators, **17**
  controls, every one honoured) found exactly one real defect and it was not a renderer: `thumbnail-creator`'s
  SEO copy promised "YouTube … custom … thumbnails … effects … high quality" while the measured tool is a
  single centred title over a solid background colour at 800×400 PNG — no photo intake, no filters. Per owner
  decision this is a copy fix only, renderer untouched. `title`/`description`/`keywords` rewritten to the honest
  shape, the on-page sentence left as the one author of its own wording, and the `seo-single-source` guard kept
  green because each new string lives in exactly one file (`config/seo-pages.json`). Gates: tsc×2 clean, lint
  0e/81w, unit **513/49**, SEO browser smoke **3/3**, build exit 0.

- **Every export card in the product is one file's box now — and the fold needed no new prop.** The
  rendered census (**24** routes driven, one card per feature) found **24** export cards, of which **8**
  hand-rolled the same card the `shared/ui/CreatorExportCardShell.tsx` owner already ships: **23** headed
  "Export", **23** carried a four-cell metadata grid, **20** used the `grid-cols-2` class while **4** used
  a local `grid-cols-2 md:grid-cols-4`, and **22** sat in the owner's shadowed `p-5` box while **2** used a
  flat `p-4`. The 4-up grid was the crux and it dissolved under measurement: the *same* four items those
  four cards show 4-up, twenty other cards already show 2-up, **every route was already 2-up at 390px**, so
  folding is a recorded delta — one extra metadata row at desktop, mobile unmoved — not a widened API. The
  result was decided before any code: **0 new props, 0 edits to the owner.** `html-to-image` kept its own
  caption through the previously-unused `title` prop (adoption **0/16 → 1/24**), and no card's wording was
  reworded — that is HD-07's call, not this fold's. Eight cards folded across eight files, **net −306
  lines**; the re-read diff — **14 of 66** browser observations changed, and every one of them chrome —
  is what makes "the fold moved the box, not the payload" a measurement rather than a claim. `image-to-ansi-art`
  gained a metadata row (2 → 3 at desktop) as its one visual change. Refused rather than overlooked: the export
  **button** is not owned — three shapes measured **16 / 5 / 3**, `ocr-reader` and `metadata-viewer` already
  extracting private `ExportButton`/`ActionButton` components, which is exactly why this is a row (**PG-29**)
  with numbers in it and not a prop invented here; the flat `p-4` box retired to **zero** cards; and the
  `md:grid-cols-4` shape survives in exactly one place that is not an export card (`image-upscaler`'s
  result-details card). The pass also caught its own measurement: `/html-to-image` renders its built-in
  document unprompted, so its format buttons flip `disabled → enabled` with no user gesture, and **both**
  census reads had sampled that mid-render — the pin that encoded the race is what the first full run
  refused (**1 of 411**), fixed by an explicit settle + poll, and recorded as **PG-25's second mechanism**
  (a route that renders itself has no "at rest" to sample). Enforcement is the usual two layers:
  `export-card-single-source.test.ts` (**11** arms) refuses any card re-authoring the owner's chrome,
  pins all **24** card paths by `toEqual`, checks one shell per card with a non-empty payload, verifies
  each card's title/description/metadata from the opening tag only, matches adoption to the measured
  census, and runs its own block extractor against two cards so a broken detector cannot pass on an empty
  list; `shared-export-card.spec.ts` (**30** arms) proves at the browser that all **24** boxes are the
  owner's (`rounded-xl border p-5 space-y-4`, a real shadow, **2** grid tracks at 1280 and at 390) with
  each card's own captions and buttons — five of them after a real upload. Gates: `tsc` ×2 = 0, lint 0e/
  **81w** held, unit **513 / 49 files** (was 502 / 48: +11 arms in one new file), browser **411 / 411**
  (was 381: +30 arms). Census, `reports/97` (**roadmap PG-09**).

- **Every colour swatch in the product now has a name, and one file owns the family.** The rendered
  census (**12** routes driven, one click per step) found **19** `type="color"` inputs across **12** files in **12**
  features and **0** of them programmatically associated with a caption: **13** carried an unattached
  sibling `<label>`, background-remover's **3** carried no caption at all, and Chromium named
  **18 of 18** measured identities from their own value — `- textbox: "#ffffff"`,
  `- textbox [disabled]: "#5c7cfa"` — so assistive tech read nineteen colour controls as hexadecimal
  numbers. The row's own numbers did not survive measurement either: **8** swatches sit in the DOM at
  rest (not 7), **4** of those are disabled by watermark's `<fieldset disabled={!imageSrc}>`, and an
  upload creates **0** — it *enables* the same four, so the recorded "4 → 0 on upload" was never a
  reachability story. **10-11** appear on exactly one click and **0** behind a processing result.
  `shared/ui/ColorField.tsx` is now the only file in `src` that writes one, shaped like the field
  owners that already exist, and every limb is census-derived: `label`/`useId` (18), `fallback`
  (**4** sites declare a non-default, the rest take the `#000000` the browser already paints),
  `disabled` (**1**), `hint` (**1**), `children` (**2** — app-icon's swatch-plus-hex-box row keeps its
  own arm, because a `w-full` swatch beside a `flex-1` text box is not the same control).
  `getColorInputValue` is deleted rather than re-exported: watermark's four call sites became four
  props, and meme's `??` / `||` guards folded with them, so the swatch and the fallback it declares
  can no longer disagree. Eighteen sites folded in eleven files; **five `h-11` swatches joined the
  eleven `h-10` ones** (a 1 px spread no source could justify — a real visual change on five routes),
  background-remover's three gained text they never had, and watermark's four now *dim* while the
  fieldset disables them. `thumbnail-creator` is the one enumerated exemption: its "Color Palette"
  caption heads a group whose first child is a preset grid, so naming it in place beat inventing a
  sentence. Refused rather than overlooked: a `fallback` for the unguarded companion hex boxes (they
  write their draft raw into state — recorded as **PG-28**, with the probe as its evidence) and a third
  swatch shape for the chip-styled thumbnail. Enforcement is the usual two layers:
  `color-field-single-source.test.ts` (**13** arms) pins the census with `toEqual` so a 20th hand-written
  input and an unargued second exemption both fail, counts all **18** sites per file so none can be
  deleted instead of migrated, re-verifies each site's caption, state expression and write target
  (watermark's "Accent / Border" must still write `accentColor` **and** `borderColor` **and**
  `stampColor`), refuses the retired `h-11` shape and a pass-through wrapper, and runs its own block
  extractor against two cards so a broken extractor cannot pass on an empty list;
  `shared-color-field.spec.ts` (**4** arms) proves at the browser what no grep can — that the name
  reaches the accessibility tree — across the four measured shapes: gate (`1 → 0`), two swatches in one
  row (`getByRole("textbox", { name: "Stroke Color" })` = **1**), caption addition (`0 → 1 → 2`) and
  fieldset-disabled names surviving an upload (`4 disabled → 4 enabled`). Writing that leg produced
  **PG-25** evidence rather than a fix here: a `CreatorSelect`'s panel stays mounted
  (`opacity-0`, `pointer-events-none`), so its selected option's text resolves to **2** buttons and the
  trigger has to be scoped by its own caption. Gates: `tsc` ×2 = 0, lint 0e/**81w** held, unit
  **502 / 48 files** (was 489 / 47: +13 arms in one new file), browser **381 / 381** (was 377: +4 arms).
  Census, `reports/96` (**roadmap PG-21 + PG-24**).

- **Pasting a screenshot is an intake now, on all 22 routes that take an image.** The product wrote to
  the clipboard from **8** places (next entry) and read from it **nowhere**, so a person holding a
  screenshot had to save it to disk first — a drop reached the validator, a paste reached nothing. The
  census is of the intake shape rather
  than of one identifier: **24** `useImageFileInput` instances across **22** features, of which **22**
  now open a door and **2** stay picker-only by measurement — background-remover's replacement image
  and the meme *layer* — because the listener mounts per enabled instance and a second door in one
  feature reads one paste twice. `shared/lib/pasteImage.ts` owns the read: it takes the same
  `clipboardData.files` shape a drop carries and asks one further question — was the page asking for
  text? — so Ctrl+V inside an `input`/`textarea`/`select` or a contenteditable keeps its own paste.
  `useImageFileInput`'s opt-in `acceptPaste` (default `false`) mounts the single window listener and
  routes the file through the *same* `selectFile` a drop uses, so validation, the size cap and the
  rejection sentence stay with the intake and the door speaks no sentence of its own. Refused rather
  than overlooked: `navigator.clipboard.read()` (a permission prompt and a required gesture would make
  paste a different interaction from drop), `clipboardData.items` (a second shape for the same file),
  and widening the dropzone wording — `pdf-converter` shares `DROPZONE_TITLE` and has no door, and the
  sentence is byte-pinned by the terminology guard. Enforcement: `paste-single-source.test.ts`
  (**20** arms) derives the census, pins one enabled instance per file, refuses a message constant in
  the reader, demands that the browser census name exactly these routes, and pins both guards in the
  handler; `paste-image.spec.ts` (**27** arms) dispatches a real `ClipboardEvent` at each route and
  reads the event's own `defaultPrevented`, with the contrasts that keep those arms honest — a focused
  field refuses what an unfocused page takes, and an unmounted tool refuses again. Battery: **8
  mutants, 8 kills**, each restored byte-for-byte. Two owe owner §8 a sentence. **M4** (a second door
  in one feature) first killed *nothing* because a failed `vite build` left the previous bundle in
  place while `generateSEO.js` rewrote the very file the freshness guard stats — re-measured on a clean
  `dist` it died on exactly the two meme arms. **M8** (a listener never removed) left the whole unit
  layer green and was killed by one browser arm, which is the reason that arm exists. Gates: `tsc` ×2 =
  0, lint 0e/**81w** held, unit **489 / 47 files**, browser **377 / 377** on the committed tree — one
  earlier whole-suite run lost exactly one arm (`svg-converter.spec.ts:236`: its `input[type="file"]`
  never attached inside 15 s), which is green alone and is **PG-25**'s load-sensitive boot rather than a
  result to be reported as "376 + a flake". Census and battery, `reports/95` (**roadmap PG-06**).

- **"Copied" and "copying failed" now come from one file, and each claim keeps its own sentence.** The
  roadmap counted **7** clipboard-out implementations; reading the **8** call sites rather than the
  count is what found the defect — **2** of them (`/image-to-ascii`, `/image-to-ansi-art`) awaited the
  write with no catch at all, because the file's only `catch` belonged to the download path, so a
  refused copy failed silently; `/bluearchive-logo` preferred the thrown `DOMException`'s own message,
  so users read the browser's word "denied"; `/ocr-reader` had one sentence naming the wrong artifact
  for Copy JSON. Six authored failure sentences, two silent sites, zero owners.
  `shared/lib/clipboard.ts` is now the only file in `src` that touches the API, and it answers in
  outcomes — `copied | failed | unavailable` — rather than throwing, because at the surface a thrown
  refusal is either an uncaught error or a sentence the caller forgot to write. `useClipboardCopy`
  owns the confirmation window and lets each surface name its own control key, so **4** adopters keep
  their own timings; those overrides are authored, not drift, which is why one global window was
  refused. `bluearchive-logo`'s private clipboard helper became a blob builder — a failed encode and a
  refused write are different claims and now say different things — and `useMetadataCopy.ts` is gone.
  Also refused: a fifth live-region sentence (PG-23 owns four). Enforcement is the usual two layers:
  `clipboard-single-source.test.ts` (**16** arms) pins the census, the two sentences, the outcome
  mapping against a stubbed `navigator` and the eight adopters; `clipboard-copy.spec.ts` (**6** arms)
  drives refusals, absent writers and real successes at the browser, where only the browser can show
  that the confirmation is a *state* and not a permanent label. Battery: **7 mutants, 7 kills**, one of
  them honest — sentence drift is caught by a unit byte-pin only, since nothing at the browser surface
  distinguishes one canonical sentence from another canonical-looking one. Gates: `tsc` ×2 = 0, lint
  0e/**81w** held, unit **469 / 46 files** (453 / 45 before it: +16 arms in one new file); its **6**
  browser arms are green in the phase's final whole-suite run (**377 / 377**), which is the build this
  entry reports on.
  Record: commit `c005dea` and its two guards (**roadmap PG-22**).

- **Every parameter panel can now go back to its defaults.** The roadmap claimed defaults existed as data in
  exactly **1** feature; a census of the shape rather than of one identifier found **13**
  `DEFAULT_*_SETTINGS` objects holding **142** fields, **4 … 17** per panel, and **0** of the **14**
  settings-owning features able to restore them. Every control wrote *into* its defaults object and nothing
  wrote back out, so the missing thing was the edge, not the data. The cost was measured at the surface
  before the design: on `/image-to-line-art`, nudging all **10** sliders moved the panel from
  `98, 56, 98, 1, 1, 1, 1.15, 1, 0.4, 0` to `99, 57, 99, 1.05, 2, 1.05, 1.2, 2, 0.5, 1` — and **uploading a
  new image left it exactly there**, because the parameters are not tied to the image; a user wanting a known
  starting point had to reload and lose the file too. Two owners now carry it: `useResettableSettings`
  (`resetSettings` = `setSettings(defaults)`, `isDirty` = the same shallow compare) and
  `ResetSettingsButton` (one owner for the word), adopted by **11** features — and **11** hand-written
  `updateSetting` spread-and-cast duplicates deleted with them, so the fold removed copies as well as adding
  the edge. `isDirty` is contractual: the live region has four sentences and this phase **refused a fifth**, so
  the button's enabled state is the only feedback that there was something to undo — which also means a panel
  already clean cannot be reset, and the control can never be a lie. The boundary is the **settings object,
  not the panel**: a vision model's tier, face-blur's per-face flags and background-remover's replacement
  image are beside it and are honestly untouched, while line-art's view model *wraps* the reset because its
  quick-mode chip would otherwise keep claiming "Sketch" over default values. Three settings-owning features
  are exempt, each by measurement rather than preference: `advanced-cropper` already renders a `Reset` in the
  same card that restores **6 of the 15 keys** of that very settings object — driven, Rotate `3→0` and Zoom
  `1.15→1` came back while Scale Multiplier `2.5` and a toggled checkbox did not (**PG-27**) —,
  `html-to-image` spreads **13** fields over **16** `useState` calls in two hooks, and
  `bluearchive-logo` keeps **authored text** in two of its five fields, where a reset would delete content
  (**PG-26**). Enforcement is layered: `reset-single-source.test.ts` (**13** arms) derives the census, re-verifies
  every exemption's stated reason, pins the **three** pre-existing scoped `Reset` controls so a fourth cannot
  invent a second meaning for the word, refuses a `setSettings(DEFAULT_…)` bypass — while pinning
  `image-to-ascii`'s surviving multi-key writer as *not* a licence — and refuses an owner that loses either
  half; `reset-defaults.spec.ts` (**5** arms) drives all eleven routes clean → dirty → clicked → back to the
  mount state. Battery: **9 mutants, 9 kills**, restored byte-for-byte and hash-verified; owner §8 applied
  honestly to two of them — `M2b`/`M3` add dead code, so they are kills of the *source-inventory* arms and
  change no observable behaviour, while the seven behavioural mutants (M1, M2, M4a/b/c, M5, M6) each name the
  arm they die on. Gates: `tsc` ×2 = 0, lint 0e/**81w** held, unit **453 / 45 files** (was 440 / 44), browser
  **344 / 344** on the final build (was 339). Census, `reports/94` (**roadmap PG-05**).

- **Every tool now says when its job is over, and says it once.** A screen reader on **16 of 23** driven
  routes was left holding `Processing...` after the job had provably finished — export controls enabled,
  `aria-busy` released, no progressbar in the DOM — because the owner that speaks that sentence had only one
  edge: `useAnnounceStatus` announced when the busy flag rose and had nothing to say when it fell. Not 16
  bugs: **26 call sites, every one passing the literal `Processing...`**, so the completion sentence did not
  exist as a construct anywhere and the fix was one file at the owner. The hook now owns both edges and
  speaks `Processing complete.` once the flag has stayed down for 600 ms. Coalescing arrived as a
  measurement, not a refinement — re-probing the same surface first found **12 slider value changes
  producing 12 live-region mutations**, so a naive closer would have doubled how often the app interrupts
  the user for one drag; a fall now opens a settle window that the next rise cancels, and the same 10-nudge
  burst measures **2 mutations**. `/face-blur`, the variant that claimed work while the tool was actually
  waiting for a click, was driven rather than argued and needed no third verb. Refused: a `clear()` on the
  store (quieter, and still mute about the event the user asked about), edits to the 26 feature sites, and
  presenting the chosen 600 ms as if it had been measured. Enforcement: `announce-ownership.test.ts` pins
  **four** sentences and refuses a feature that copies the closer; `a11y-floor.test.ts`'s "idle mount stays
  silent" arm had pinned the hook's *entire body* as one regex and was split into the two facts it actually
  claims; `announce-coverage.spec.ts` now reads the region's **final** state, which no source inspection can
  show. Four-leg battery, and its most useful result condemned its own first draft: the burst assertion
  originally pressed keys back-to-back, which never lets the flag fall between rises, so it stayed green
  against a deliberately un-coalesced hook — re-spaced at 300 ms the same mutant produces **10 start
  sentences** and dies. Census, fix, `docs/architecture.md` and the battery: `reports/93` (**EV-157**,
  **EV-159**, roadmap **PG-23**).

- **Screen-reader users now hear every export arrive, and six tools stopped
  swallowing their own progress.** The item read "five features never call
  `useAnnounceStatus`". Measuring the built app — driving each route and recording
  every text the live region held — found something the import census could not
  see: silence belongs to a **verb**, not to a feature. Three sentences exist and
  each has one owner (`Processing...`, `Exporting...`,
  `Download started: <filename>`), and a tool could be loud about one and mute
  about the next: `/lowres-generator` announced the export start and then handed
  over the file without naming it, while `/ico-converter` said *nothing at all*
  across six downloads. Seven features had hand-rolled
  `document.createElement("a")` — eight working lines that opted out of the
  announcement the shared helper performs — and two more kept a private re-entry
  ref that the shared single-flight exists to replace. All nine bypasses are now
  folded onto the owners, `/svg-converter` and `/metadata-viewer` gained the
  processing sentence their spinners had been painting silently, and
  `/pdf-converter` lost one: its preview announced the **export** flag, so once
  the funnel spoke, the same stage was reported twice in one task and the second
  message masked the first. Two refusals came out of the same measurement. A
  synchronous export does not get `Exporting...` — `svg`'s button shows the
  conversion flag, so claiming a wait there would lie — and that rule is now in
  `docs/architecture.md`. And 26 sites flatly saying `Processing...` while their
  visible labels read `Converting to SVG…` or `Reading with EXIF…` is a
  terminology question, not an announce one, so it is recorded and left alone.
  Enforcement is layered by what each layer can see —
  `tests/unit/announce-ownership.test.ts` refuses a new anchor, a feature with no
  owner, an async export without the funnel and a fourth sentence;
  `tests/tools/announce-coverage.spec.ts` drives the routes and reads the region,
  the only way to catch an owner that exists but never fires. Census, migration,
  and a ten-leg battery (which caught this phase's own ledger matching an import
  instead of a call, then passing its own deletion) in `reports/88`.

- **Two upload pickers stopped accepting files the rest of the app rejects, and a deleted
  watermark can be re-picked.** `background-remover`'s replacement-background input took a
  20 MiB + 1 byte image that the input next to it refused, and `watermark-tool`'s
  image-layer input ran **no check at all** — a `text/plain` file became a layer. Both are
  now instances of the shared single-image chooser that already has 24 call sites in the
  product, so they reject with the product's two sentences (`Image is too large. Please use
  an image under 20 MB.`, `Please select a valid image file.`) while the replacement picker
  keeps its own wording for a non-image. The layer input also gained the element reset every
  other picker has, so choosing the same watermark file again after deleting its layer works
  instead of doing nothing. **This is deliberately stricter**: the census found no product
  reason for the difference — both pickers already offered the identical seven-format list,
  and both pages already advertised "max 20 MB" in their own copy, so the clones were the
  thing contradicting the app. Measurement and the class-A decision: `reports/85`; the fold,
  its three behaviour changes and a six-leg mutation battery with an inert control:
  `reports/86`.

- **The phone screens are now measured, not assumed.** Every tool page is driven at
  390×844 and 768×1024 against the built app, and what that census found was not a page
  that scrolls sideways — it was **text and targets getting no room**. Three things
  changed for a user. (1) **Small controls are gone**: every slider, every `Back` link,
  the `Load sample` / `Reset` pair, the aspect-ratio checkbox's label and the watermark
  layer's lock/delete icons now meet the 24×24 CSS px WCAG 2.5.8 minimum; the sliders
  alone were **226** sub-24 targets owned by one shared control, so one class fixed all
  69 of them. (2) **Your own filename is readable**: the terminal-style preview headers
  and the PDF page queue dropped their control group to a second line on a phone, which
  is the difference between **23 px** — about two characters — and the whole name.
  (3) **Option descriptions are no longer cut mid-word**: the seven two-column grids that
  carry prose collapse to one column below 640 px (**107 → 263 px** of description), while
  the 49 that pair short labels or number fields deliberately stayed two-up. The watermark
  layer row also gained an accessible name, after adding labels to its icon buttons turned
  out to fold *into* the row's own name and make the row unfindable. What stayed as it
  was: prose links inside a sentence (the standard's Inline exception), the 1×1 hidden file
  inputs, the four canvas previews that scroll on purpose, and `CreatorSelect`'s
  description line — the desktop rail gives it **145 px**, *worse* than a phone's 263, so
  it is an open item and not a mobile fix. Evidence: `tests/tools/mobile-foundation.spec.ts`
  (65 tests, instrument calibrated against injected breaks, every leg asserting it really
  saw controls), a five-arm mutation battery — deleting the slider class alone takes down
  **32 route legs** with **118** violations, and deleting one file's `Back` class takes down
  exactly that route's two legs — and gates at typecheck 0, lint 0 errors / 81 warnings
  held, unit **390**, browser **299/299**, with **0 chunks / +659 B** shipped.

- **One word per action, one spelling per claim** (`docs/terminology.md`). The interface
  vocabulary was inventoried before any word was declared canonical: an AST walk of 545
  `src` files against the parent commit's tree — 1,728 visible nodes, 120 on a button, 185
  on a labelled attribute — plus a targeted grep, because the walk's 60-character prose cap
  hides 5 of the app's 10 rejection sites. Six collisions had real counts behind them: 13
  hand-typed dropzone invitations, 8 hand-typed "which formats does this accept" lines
  (7 spelling `WEBP`, every one welding the size cap into the string), **six different
  sentences for "that is not an image" at ten sites — two of them enumerating different
  format lists that both contradict the file picker** — four file-writing buttons labelled
  `Export` next to twelve labelled `Download` for the same download call, three names for
  the export area, `Add Images` beside `Add images`, and four `…` characters against 43
  `...`. Each family now has one owner in `src/shared/lib/fileValidation.ts`, and the
  advertised format list is derived from the allow-list instead of typed beside it. Two
  joins are kept deliberately: `PNG, JPG, or WebP` where the user must choose,
  `PNG, JPG, WebP supported` where the app states what works — all eight original sites
  wrote the second as a comma list. Differences that are *not* drift are written down with
  their reasons: `Exporting...` names the operation while the button names the action,
  `Delete` destroys a stored record while `Remove` takes one off the screen, meme's and
  background-remover's qualified rejections name a different object on the same page, and
  the ICO chips keep `×` where prose-sized readouts use ` x `. Nothing was renamed globally,
  and **no format promise was widened**: the picker offers seven types while the copy
  advertises three at ten sites, six at one and seven at another, and proving that a GIF,
  BMP or SVG renders needs per-format uploads at the browser surface, which this repo has
  never done. Recorded as an open item instead of quietly corrected. Enforcement is
  `tests/unit/terminology-single-source.test.ts` (13 arms), with two joins the battery had
  to earn: a comment reciting the forbidden words keeps the suite green, and so does
  `style={{ width: "Download" }}` inside a real button — the first draft of the census read
  a CSS value as a size label, which is exactly how a wording gate goes quiet. Nineteen
  mutation arms: fourteen kills, four green controls, and two arms that came back green
  because the spec they were run against never looks at that string (`tests/tools/watermark.spec.ts`
  asserts labels, the announcement lives in `a11y-floor.spec.ts`, and the "for the layer."
  sentence has no browser assertion anywhere). Gates: typecheck 0 ×2, lint 0 errors / 81
  warnings held, unit 389, browser 233/233, one chunk unchanged and −578 bytes shipped.

- The SVG converter's **Preserve aspect ratio** checkbox is now **Fit to Width/Height**. It never
  controlled aspect ratio: the generated document carries no `preserveAspectRatio` attribute in
  either state, so the browser applies its own default uniform fit and the artwork is never
  stretched — measured by rendering the real files, where typing `5000` × `700` for an
  840 × 566 source paints a 1040 × 700 image centred inside that box, and only a hand-written
  `preserveAspectRatio="none"` produces a distortion. What the switch actually decides is which size
  the document declares: on, the Width and Height you typed, each axis on its own; off, the source
  image's own pixels, with both fields ignored. Every exported file from the same settings is
  byte-for-byte what it was before — the rename changes what the interface promises, not what the
  tool produces. Its tests now pin both halves: the declared box follows the switch in each
  direction, and neither state may emit an aspect-ratio attribute.
- The SVG converter's Width and Height boxes are the last inline numeric fields in the family to
  move onto the shared control. They are announced by their labels now, and they stay unbounded:
  the card never declared a range, so none was invented. The change a user can actually see is in
  the file. Clearing a box used to write a literal `0` into the size, which the converter refused
  and answered with the source image's own dimensions — the exported SVG resized itself to the
  picture while the box displayed a number nobody had typed. It now keeps the size you last chose,
  and the tests read that back out of the generated document's own `width`/`height` attributes
  rather than trusting the field. Typing `0` still behaves differently from clearing the box, and
  both directions are pinned: a size that parses but describes no pixels falls back to the source,
  a draft that does not parse never reaches the state at all. Unlike the four batches before it,
  this one does move pixels — the pair picks up the border, text size and light-theme fill every
  other input on the page already has — `14px` text on a borderless `#f1f3f5` fill became `16px`
  text on a bordered `#ffffff` one, in a box 6 px taller. That was put to the owner as a question
  before editing and answered "adopt the standard look" (`f458109`).
- The advanced cropper's Output Width box is the fourth inline numeric field to move onto the
  shared control. It is now announced by its label and it enforces the `256`–`3000` range it
  always advertised (a typed `3500` used to reach the exporter). The change a user can actually
  see is in the file: clearing the box used to write a hidden `1200` into the crop, so the
  download came back at a width nobody had typed. It now keeps the last width you chose, and
  the tests read that back out of the exported PNG's own header rather than trusting the box.
  Nothing about the control's appearance moved — the migrated field and the deleted markup were
  compared property by property in the running app and came out identical (`b16e738`).
- The emoji-mosaic tool's Columns and Rows boxes are the third inline numeric pair to move
  onto the shared control. They name themselves, they enforce the `8`–`120` range the card
  already advertised (a width of `500` used to reach the renderer), and clearing one no
  longer rewrites it to a hidden `8` — the card's live `Grid` summary keeps reporting the
  mosaic you have, not the number the field invented. While `Preserve aspect ratio` is on,
  the Rows box is still locked and the summary still reads `auto`, exactly as before: that
  limb is now checked in both directions, so the lock can neither fall off silently nor
  leak onto the field that should stay live (`177957b`).
- The HTML-to-image tool's Custom width and Custom height boxes — the pair that only
  appears once you choose a custom viewport — are now the third consumer of the shared
  numeric control. They are announced by their labels, they enforce the range they
  declare when you leave the field (a width of `3000` used to reach the renderer), and
  clearing one no longer rewrites it to a hidden `1280` or `900`. Each dimension keeps
  its own ceiling, and the capture still follows the number as you type it — the export
  card's `Viewport` row reports the size the capture actually rendered at, which is now
  pinned by a test rather than assumed (`2df1499`).
- A busy machine could make that same tool export a picture of its own frame with
  nothing in it. The document was handed to the renderer while it was still being
  parsed, after a fixed 80 ms wait that was a guess rather than a barrier, so the raster
  came back the correct size and empty. It now waits for the document to finish parsing,
  resolves immediately when the document is already there, and still cannot stall a
  capture if a frame never reports (`5ebaed1`).
- The ASCII art tool's Size Width, Size Height, Scale X and Scale Y boxes are the first
  inline numeric fields to move onto the shared control. Their labels now name them, the
  `min`/`max` each box already declares is enforced when you leave the field (typing a
  width of `3` used to reach the renderer, because a number input never clamps what you
  type), and clearing a box no longer snaps it to a hidden fallback — the value you had
  stays until you enter a new one. The preview keeps following the number as you type it,
  so nothing waits for the field to lose focus (`88948e5`).
- The BlueArchive logo's X/Y offset fields now behave as one shared numeric control: each
  is announced by its own label, the declared range is enforced when you leave the field
  instead of only decorating the spinner arrows, and clearing the field no longer rewrites
  it — the previous value returns when you move away. A value you are still typing
  (`-3` on the way to `-30`) is not rewritten mid-keystroke. Three inline numeric fields
  still keep their old behaviour, one feature per batch (`b947424`, `88948e5`, `2df1499`,
  `177957b`).
- Every slider in the fourteen tools that render a labelled range row is now
  announced: the fourteen per-feature `*RangeField.tsx` clones collapsed into one
  shared control, and none of the clones ever associated their `<label>` with their
  `<input>`, so assistive tech reported a nameless slider — the label was a visual
  sibling only. The shared control pairs them by id, reads out the formatted value
  (`3 mm`, `42%`) instead of the raw number, and links each hint as the control's
  accessible description. Pixels, output size and every other visible behaviour are
  unchanged (`24e9d92`).
- Eighteen sliders that were still hand-written inside settings cards now use that same
  shared control: the app icon generator's Image Scale, the SVG converter's Colors,
  Smoothing and Detail, and the watermark tool's image-layer Scale, Opacity and
  Rotation plus all eight of its text/template drawer — Font Size, Opacity, Rotation,
  Tile Spacing, Border Thickness, Distress Level, Density and Icon Size — and the last
  three: the editor's Position X and Position Y and the export panel's Quality. Before, their
  `<label>` sat over the input with nothing linking
  them, so assistive tech reported a nameless slider — measured directly, a search for a
  slider named "Colors" found nothing at all, not even through the text the card wrote as
  `Colors: 8`. And the number you were setting was never shown as a value of its own: it
  was either absent or welded into the label sentence. Each of these now announces itself
  and reads its value beside the label; where the card used to write `Colors: 8`, the
  label says `Colors` and `8` reads in its own place. The watermark drawers were a mixed
  shape and are described as one: the image layer wrapped the input inside its label, so
  its three sliders already had names and already moved correctly — what they never had
  was the number on screen, and now Scale reads `1`, Opacity reads `1` and Rotation reads
  `0` beside their labels, following every drag. The text drawer carried both shapes in
  one file, and measuring it rather than assuming from the drawer next door is what
  found the two real defects: Font Size and Opacity sat beside their labels with nothing
  joining them, so a search for a slider named "Font Size" returned nothing, while
  Rotation and Tile Spacing beside them were already named. All eight lacked the number.
  Ranges, steps, defaults and every exported artifact are unchanged — the SVG the
  converter emits still has the layer count Colors
  sets, the vertex total Smoothing controls and the contour floor Detail chooses, the icon
  still scales by the exact pixel geometry the slider names, and the image layer's values
  were re-measured against the exported PNG it moves. In the text drawer the same check
  moved the glyph for Font Size and the tile grid for Tile Spacing; for Border Thickness,
  Distress Level, Density and Icon Size it moved nothing, because the stamp and social
  renderers never read those four values — that gap predates this change and is recorded
  as a follow-up rather than quietly claimed as a fix. The last three sat outside both
  drawers, and they were not the same defect: the export panel's Quality was the final
  slider of the eighteen that nothing could name — its label was a visual neighbour of
  the input with nothing joining them — and it is now announced and reads `0.92` beside
  its label, while the editor's Position X and Position Y already answered to their names
  and never showed a number at all. All three now display their value and follow every
  drag, and the position pair still refuses to move while the layer is locked, because
  what disables them is the fieldset around them rather than anything on the control.
  Quality's number is not decoration: the same pixels exported as JPG at `0.5` and at `1`
  are two files of different sizes — the only surface where this value is observable at
  all, since PNG ignores it. One pre-existing wrongness is left wrong on purpose: on
  Position X and Y, keyboarding to the range's minimum (`Home`) leaves the displayed number
  at `0.5` while the watermark itself moves to the edge, because the control's fallback
  swallows a legal zero. It predates this change, is recorded as a follow-up, and is now
  pinned by a test instead of being quietly corrected inside a refactor. Every slider in
  the product is on the shared control.
- The tool list no longer re-rolls on every visit: shuffle is a seeded,
  deterministic replay persisted locally, so keyboard and screen-reader order is
  stable and the opt-out survives a remount (`a957d55`).
- The image upscaler reports progress its own pipeline measures — a determinate
  bar exists only while the library supplies a fraction, and the stages before
  and after it, which carry no number at all, render indeterminate rather than
  inheriting or inventing one (`6ae8d28`).
- The SVG converter's Detail slider became a real control: it sets the tracer's
  contour-retention floor. The default reproduces the previous artifact exactly,
  so existing output is unchanged (`6a0e61c`).
- Export handlers reject same-task re-entry, so a double-click no longer stacks
  full-resolution pipelines or silently loses the second artifact (`c1ceb82`,
  `f13b14b`, `d1b70d2`, `01ce402`, `cfc26a5`, `6117b40`).
- A rejected edit-history write used to stay invisible: the entry appeared on
  screen while storage had refused it. Writes now go through one persist step
  outside the state updaters, and a total failure warns in the History panel the
  eight creator tools share (`a3be5b1`).
- The same pass put the thumbnail preview back at native sharpness on scaled
  displays (the backing store, not the export canvas, now carries the pixel
  ratio), made the SVG converter's busy state actually paint by yielding two
  frames before tracing, and replaced face blur's bare "0 detected" with an
  explanation once detection has finished (`a3be5b1`).
- Deleting every watermark layer made an image upload a silent no-op; it now
  lands on a fresh layer (`30c46d2`).
- A failed text encode in the html / ansi / ascii tools surfaces in that tool's
  error banner instead of an unhandled rejection the page never showed
  (`e9b02d6`).
- The 29 per-tool error banners collapsed into one shared component with a single
  `role="alert"` behaviour (`cd28bad`).
- Metadata Viewer reads the raw EXIF segment in the browser, which it previously
  could not because `exif-reader` expects a Node `Buffer` surface (`8f1aa9d`),
  and renders an unvalued tag as the placeholder rather than the word
  "undefined" (`4fa5740`).
- The SVG converter keeps a degenerate size out of the emitted document instead of
  writing `width="0"` (`9c58f80`).
- One canonical URL per route: the runtime head, the prerendered stubs and the
  sitemap agree, and `og:image` points at a real shipped file per page
  (`ccabe60`).
- Prerender stubs derive from the route registry under a two-way drift guard that
  fails the build (`f61be65`).
- Repeated implementation moved to single owners: fifteen export-format lists
  (`fde4b02`), six before/after reveal sliders (`bcc75ad`), the per-format export
  flag (`56477bb`), SEO page metadata (`9152f93`), file-input handling
  (`07bf232`), and the palette extractor onto the shared request worker
  (`615f77f`).
- The 1,274-line watermark editor page split into seven responsibility-driven
  components; state ownership stayed in its hook and the JSX moved verbatim, so
  the change is presentation-only and the suite above froze the behavior
  (`81dc83b`).
- The 26 tools that each hand-wrote their own page layout now share one shell
  (`src/shared/ui/ToolPageLayout.tsx`): the width cap, the grid frame, the
  sidebar's card stacking and the status banner's position existed in 26 copies,
  while the column tracks themselves varied across eleven definitions and stayed
  per-page as the shell's widest prop. Nothing moved on screen — all 145
  route×viewport geometry records agree with the pre-change build to 0.01 px,
  except one class token that measurement had already shown to be inert — and the
  three pages whose shell genuinely differs (advanced cropper, meme generator,
  watermark editor) deliberately kept their own.
- The four places that hand-wrote the single-file image picker now call the
  shared one (`src/shared/hooks/useImageFileInput.ts`, `ff774cd`): validation, the size
  check, the data-URL read and the input reset existed as four copies across the
  advanced cropper, meme generator and metadata viewer, for 98 lines out. What
  each site decides on purpose stayed with the site, as props — the metadata
  viewer keeps its looser type test so EXIF still reaches TIFF, HEIC and AVIF,
  the meme layer upload keeps its 15 MB limit, and both meme pickers keep their
  own sentence for a rejected file. One message did change for users: the meme
  generator's two invented "Template image is too large" / "Layer image is too
  large" variants now read the wording the rest of the product already used. Two
  further hand-written pickers were left alone deliberately, because folding
  either would start rejecting a file the app accepts today.
- The watermark tool's **Add images** button now adds to the batch instead of
  replacing it (`useWatermarkEditor.ts`, `457040b`). It carried a Plus icon above
  a line counting `N uploaded images`, and its handler discarded every upload
  before it — so a second pick shrank the queue, and the ZIP with it, to the last
  selection. Append is decided by which file input the user opened rather than by
  a flag that outlives a cancelled dialog, and the preview's own picker still
  replaces on purpose: this tool has no per-image remove control, so setting the
  batch again is the only way back to a smaller one. Both of those pickers now
  clear their input element afterwards, which the preview one never did —
  harmless while every pick replaced, and a button that stops responding the
  moment appends exist, because re-choosing the same set of files fires no change
  event at all.
- The watermark tool's export **Scale** select now changes the size of what you
  download from a batch (`useWatermarkEditor.ts` + `editorLayerUtils.ts`,
  `5efd772`). It always applied to a single export and never once to the ZIP,
  because the batch export built its own option list — format, quality, prefix —
  and the multiplier was simply not in it. Choosing 4x produced a ZIP at 1x, and
  the only way to notice was to open it. One helper now sizes the finished
  composite for both paths, so they cannot disagree about what 2x means, and 1x
  returns the untouched canvas — the reason the default download is still
  byte-for-byte the file it was before this existed. The control had no test at
  all beforehand; it now has two that read the downloaded artifact's own PNG
  header, one for each path.
- The app-icon tool's **App Name** now reaches the ZIP you download
  (`appIconGenerator.ts` + `useAppIconGenerator.ts`, `47f7786`). The field has always
  been there and had nowhere to go: the export was handed scale, background and the
  Android file name, and the app name was not in that list — so it moved the phone
  mockup and no file in the package. It now writes
  `android/values/strings.xml`, the one place a launcher label lives, in a folder this
  bundle already ships; iOS is deliberately untouched because an asset catalog has no
  display-name slot. Two things come with giving a text field a destination. The value
  is escaped for two parsers rather than one — `aapt` rejects a raw quote or backslash
  and reads a leading `@` as a resource reference, and XML then owns `&`, `<` and `>` —
  and **a blank name writes no file at all**, so an empty or spaces-only field still
  produces exactly the package this tool shipped before rather than overwriting
  someone's real app name with nothing. The field's initial value was the literal
  `[App Name]`, which is a placeholder wearing a value's clothes: visible on the
  mockup, and now that the name lands in a project it would have been compiled in as a
  label. The hint moved to the `placeholder` attribute the rest of the product uses,
  and the export summary shows `-` for "no label will be written".
- **Two controls the mask measurements refused, and four sentences rewritten against what the tiers do.** Gen 2.x Q0 (`8213d51`).
  `/face-blur`'s **"Detection Sensitivity"** was a *minimum-confidence cut-off*, so raising it removed faces while the label promised
  the opposite; it is "Minimum face confidence" now, with the direction in the hint and the no-faces message naming the control it
  tells you to move. `/background-remover` showed an **Edge Tolerance** slider on the one pipeline (`deeplab-single`) that has no
  colour-distance term to scale — measured: **0 of 2,799,616** alpha pixels moved — and the control is hidden there rather than wired,
  because `ExtractMaskOptions` has no `edgeTolerance` field at all. The same page recommended a 21-class Pascal VOC model for
  "products" and promised "Cleaner edges" / "Highest local quality" from two refine tiers that measurably keep **92 %** of a frame
  translucent; the registry and footer copy now say what was measured, with the refused phrases held out by a ledger in
  `tests/unit/background-remover-claims.test.ts`. The four-tier × two-fixture matrix that decides the default is recorded inside
  `getDefaultTier()` **with the flip deliberately left to the consent gate**: Balanced is the right default (close-up: 60.8 % opaque
  against Fast's 7.4 %), and flipping it while the model still loaded on mount would have fetched the WASM set because a page was
  *opened*. `/image-upscaler` caches its full-resolution pass across export formats — **39.9 s per extra format** measured — announces
  the reuse, and the result card tells the user the first export re-runs at full resolution; QB-5's guard proves no inference ran on
  the second format from the pipeline's own stage lines, not from a stopwatch. Gates: tsc×2 = 0, lint 0e/89w, unit 713/65,
  browser **514/514**, +1,482 B JS (`reports/127`).
- **A tier that was charging 2–4× inference for boxes it already had, replaced by a tile scan chosen on a matrix.** Gen 2.x Q2
  QS-1 + QS-2 (`dbe4ca2`). `/face-blur`'s Quality and Heavy tiers upscaled the frame and ran BlazeFace over the enlargement;
  measured at the product cut-off (0.35) across 7 labelled fixtures (29 faces present) and the 46-image `public/images` corpus,
  `single`, `ms-quality` and `ms-heavy` return **the same 8/29** with identical per-fixture counts — re-detecting an upscaled
  fixed-input model cannot produce a face the scale-1 pass missed, so the two tiers' extra passes bought nothing. What does find
  small faces is *tiling*, and the shipped tiers now run the whole frame ∪ a grid (`planTiles` → `cropCanvas` → detect →
  `mapTileDetection` → merge): Balanced 2×2, Quality 4×4 (`mediapipe-tiled`, "Tile-scan BlazeFace"), Heavy 4×4 at 25 % overlap plus
  the browser detector. Capped recall **8/29 → 15/29 → 29/29 → 29/29** at 29/50/74 ms median. The grid came out of the matrix rather
  than a preference: 2×2 cannot reach the group photo at all (1 box against 14 faces), and overlap adds no recall on this corpus while
  doubling the box count — so it lives only on Heavy, where the copy says the boxes come from more than one pass. Heavy's plan is
  **25 tiles, not 30**, because a far-edge tile is shifted flush instead of appended when it lands within 16 px of the previous one;
  rescanning a sliver sees the face it just saw. The union is load-bearing in a way no tier name shows: over the 12 whole-frame boxes
  scoring ≥0.50, a tiles-only 4×4 pass **misses 4 outright and fails to re-find 7 at ≥0.50** (at 25 % overlap both counts are 1), which
  is why the frame pass runs first and is never discarded, and why `mergeFaceDetections` keeps the higher score *and that box's
  geometry* (`3_faces`: 0.914 whole-frame against 0.528 for the best of its 16 tiles). Recall was not free and the cost is disclosed
  where it is paid: the default tier's boxes on the unlabeled corpus went **14 → 40**, `tests/fixtures/text-image.png` — a screenshot
  of text — now yields a 0.373 box, and the empty-result spec moved to a fixture that measures 0 boxes on all three tiers with the
  reason written into its header instead of the alternative: raising the cut-off, which the same run forbids, since the text box sits
  *between* real faces at 0.358 and 0.401. Quality carries `warning: "Catches more faces and more near-misses — check the boxes before
  exporting."` `strategy: "mediapipe-multiscale"`, `detectionScales` and the orphaned `scaleCanvas` are gone from `src`. Guards:
  `tests/unit/face-blur-tiling.test.ts` (16 — back-map arithmetic, a box that must leave its tile, in-frame for every tile × every box,
  the flush-shift dedupe, tier copy held to the grid the registry actually runs) and the browser leg that switches Balanced → Quality on
  a one-face photo and requires the first box to move **under 2 percentage points**, which is the only test that catches a back-map that
  blurs the wrong part of the photo. Gates: tsc×2 = 0, lint 0e/90w, unit **789/68**, browser **524/524**, build 3992 modules / 34 stubs,
  six mutants M1–M6 all killed (M5 survived the test as first written, which asserted the merged *score* while the mutant replaced the
  *box* — the assertion had to follow the tier's claim). One load-dependent `tests/tools/upscaler.spec.ts` race (DEC-Q4-1's modal opening
  under a `CreatorSelect` click at 6 workers) is recorded open rather than fixed inside Q2's test layer (`reports/131`,
  investigation 01 §J).
- **A cutout halo that was the blur, not the upscale — and a guided fix priced down from 2.2 s to a boundary band.** Gen 2.x Q2
  QS-3 (`reports/132`). `/background-remover`'s mask is computed at native ≈512 px and upscaled 4–8×; investigation 02 §D–E H1
  had confirmed the ceiling but refused to guess an edge-quality metric, so QS-3's own gate was to define one first. It did, with two
  arms: a synthetic fixture whose exact alpha is countable by construction (isolating what post-processing *destroys*), and a real-photo
  arm that byte-compares its reconstruction to the shipped `removeBackground()` before trusting any candidate. Boundary-ambiguity
  (`nBand`, composited alpha in 12–242) is the yardstick. Two intuitions died on it: blurring the mask *at native before* upscaling gives
  `halo 68.1` — identical to blurring after, so ordering is a dead end — and the shipped `feather/4` Gaussian is itself the halo and the
  edge-creep (guided + that blur = 67.7 ≈ shipped 68.1, creep 0.81 % vs 0.69 %). The fix is a nearest seed (no invented grey) refined by a
  colour-guided joint-bilateral pass, but full-frame guided costs **2241 ms at the 12.1 Mpx export** — not a button click. Restricting the
  window to the boundary band (interior pixels have a uniform neighbourhood and return their own value) is the same edge at **261 ms, ~8×
  cheaper**. Guided only pays with a shrunk post-blur, so the feather divisor drops `/4 → /8` under guided, chosen on a three-fixture curve:
  at the *unchanged* f/4, guided is neutral-to-*worse* than shipped on two of three fixtures (blurring an already-correct edge just re-adds
  ambiguity). Decontamination — the roadmap's colour half — was measured (+0.7–1 s, and it edits output *colour*, a larger regression
  surface than alpha) and deferred rather than bundled on one reference-free metric. Guards: `tests/unit/mask-guided-refine.test.ts` (8,
  pure typed-array — the vitest env is `node`, no canvas), 2 mutants killed, and M2 *survived first* because all three `resizeMaskNearest`
  fixtures were square, which forced the non-square aspect test that catches a width/height confusion. Gates: tsc×2 = 0, lint 0e/90w, unit
  **797/69**, build 34 stubs; browser **523/524**, the one failure the same `reports/131` §7.2 upscaler load race (passes standalone,
  imports none of the changed modules).

- **The export row lit every sibling, not the button you pressed (`R6-2`, P2).** Dogfooding found
  that clicking one format (say PNG) drove the other two into their own loading state across
  `/face-blur`, `/advanced-cropper`, `/background-remover`, `/image-compressor` and
  `/image-resizer`, while `/wasted-creator` and `/statistic-frame-creator` already behaved
  correctly. Two mechanisms, one symptom. The three heavy ML tools kept a hand-rolled single
  `isExporting` boolean, so a `disabled={isExporting}` and a spinner keyed on that boolean lit the
  whole row; the two batch tools were already per-format in *state* but swapped every sibling's
  **label** off one run-wide flag (`isCompressing ? "Compressing..."`, `isRunning ? "Resizing..."`).
  Both folded onto the primitive the thirteen already-correct tools use: the state half is
  `usePerFormatExportFlag`, the ref half stays `useExportSingleFlight`, and the B13 order
  (read the state flag → `flight.tryBegin` → `beginExport`; in the exit, `flight.end` →
  `endExport`) is preserved. The spinner and the label now read `exportingFormats[format]`, so only
  the clicked format lights. A deliberate delta is kept: the heavy tools still run **one** export at
  a time on the global `EXPORT_ALL` key (their sibling disable still reads `isAnyExporting`), because
  a second concurrent full-res segmentation is a cost those tools never took on; the batch tools keep
  their newest-click-wins row disable. Guards: `tests/unit/per-format-export-flag.test.ts` grew from
  sixteen to nineteen declaring sites and gained a card-side arm proving each outlier's spinner and
  label are keyed on the clicked format — with the pre-fix shapes planted so the negative arms are
  detectors, not vacuums. Gates: build 34 stubs; tsc×2 = 0; lint 0e/90w; unit **838/838**; browser
  **530/531**, the one failure the same `reports/131` §7.2 upscaler load race — `/image-upscaler`
  imports none of the changed modules.

- **The −/+ step control reaches the sliders that need it (`R6-1`, P2).** Q5-4 shipped the
  control on `/face-blur`; dogfooding asked for the same second door on the numeric sliders the
  owner named across sixteen tools — `/pdf-converter` margin, `/svg-converter` colours/smoothing/
  detail, `/app-icon-generator` image scale, `/html-to-image` scale/delay/padding, `/image-upscaler`
  detail/sharpen/noise, `/image-adjust` all five channels, `/advanced-cropper` rotate/zoom/scale,
  `/watermark-tool` font/opacity/rotation/spacing/position/quality, `/background-remover`
  threshold/feather, `/color-palette-extractor` colours/sample-size, `/lowres-generator`
  degradation, and the `/image-to-ascii`, `/image-to-pixel`, `/image-to-emoji-mosaic`,
  `/image-to-line-art` and `/image-to-ansi-art` render controls. Fifty-five call-sites opted in
  (image-adjust maps one control over its five channels). It stayed a pure opt-in: the shared
  `RangeField` was not touched, so the fourteen-fixture equivalence fold and the step-controls
  unit ledger are byte-identical and green, and no feature-local control reappeared. Each slider
  was audited rather than blanket-covered — the switch went on where a precise touch value earns
  it (0–255 thresholds, 0.01–0.05 fractional grids, wide integer ranges), and off the unnamed
  neighbours (cropper polygon sides, background-remover edge-tolerance/background-blur, the
  watermark image-layer's scale/opacity/rotation, stamp border/distress/density), so a grid
  `grid-cols-2` row keeps both partners on the same affordance. The one real consequence is DOM:
  once the track is flanked by buttons its value readout is no longer the input's sibling, so four
  browser specs (`shared-range-field`, `svg-converter`, `watermark`, and the lowres hint leg) had
  their readout locator repointed from a sibling walk to the nearest preceding span — the
  assertion (the readout shows the value) is unchanged — and `/background-remover`'s
  `getByLabel("Mask Feather")` became an exact `getByRole("slider", …)` because the new
  "Decrease/Increase Mask Feather" buttons make the substring form resolve to three nodes. Gates:
  build 34 stubs, tsc×2 = 0, lint 0e/90w, unit **838/838**, browser **530/531** — the lone failure
  is again `reports/131` §7.2, the model-consent `fixed inset-0` overlay intercepting the Upscale
  Method dropdown option click (it fails standalone too, and sits on a path R6-1 never touches:
  the Detail/Sharpen/Noise sliders the diff added to that page are not part of that flow).

### Performance

**Since the baseline.**

- Face-blur defers its model load until the feature is used (`a6898ca`).
- The upscaler rasterizes the model tensor directly, dropping a base64
  round-trip on the output path (`93723f9`).
- Per-run object URLs are revoked in the low-resolution and JPEG pipelines
  (`d31a80b`).
- Heavy libraries are gated out of the eager route-loading path by a test
  (`594cb00`).
- CDN model-load failures are recoverable, and OCR language data is pinned to a
  fixed version rather than floating on the package version (`4859284`).

### Security

**Baseline — the Gen 2 migration.**

- Metadata Viewer GPS map is consent-gated (SEC-006): OpenStreetMap tiles
  previously loaded whenever a photo carried GPS EXIF, sending the exact
  coordinates and the visitor's IP to tile servers. The map now mounts only
  after an explicit "Show map" click, with a notice stating what loading
  entails.
- HTML capture URL sanitization (SEC-004): the html-to-image document
  builder now keeps only `http:`, `https:`, `data:` and `blob:` schemes
  after normalization; `javascript:`, `file:` and other schemes have the
  attribute, srcset entry or style `url()` removed instead of rewritten.
  `data:`/`blob:` embedding of local assets is unaffected.
- SVG converter preview (SEC-005): generated SVG now renders as an inert
  `<img src="data:image/svg+xml,…">` instead of injected inline markup, so
  embedded scripts in a converted preview cannot execute. Downloaded SVG
  output is unchanged.
- Palette worker failure handling (SEC-010): the color-palette-extractor
  worker client now handles worker crashes — a failing worker reports an
  error, clears the processing state, and is rebuilt on the next request
  instead of leaving the tool stuck forever.

**Since the baseline.**

- html-to-image judges a URL's scheme before prefixing `https://`, so the
  allow-list is applied to the value that is actually used (`9af8a05`).
- **No model asset transfers without a click.** DEC-Q4-1 (Gen 2.x Q1): every model fetch — MediaPipe WASM/`.tflite`, ESRGAN shards,
  tesseract worker/core/`traineddata` — now requires an explicit Download confirmation naming the model and its approximate size.
  Nothing is requested because a route was opened, a tool rendered, or a worker initialised; the cold routes are asserted at the
  network layer to make **zero** model requests (`tests/unit/model-consent-gate.test.ts`, browser legs in `tests/tools/`).
  Consent is per browser session and never persisted, and the disclosure is derived from what this device can actually run, so the
  number a user agrees to is the number that moves. Same-origin assets that ship with the app still ship with the app; the upscaler
  and OCR weights remain jsDelivr-hosted and are now consented rather than silently fetched (`bb677a6`, `reports/128`).

### Documentation

**Baseline — the Gen 2 migration.**

- README rewritten around the Gen 2 reality; offline wording corrected —
  client-side privacy and offline capability are documented as separate
  claims, with the CDN-dependent tools named.

**Since the baseline.**

- **Offline stopped being one claim, and `Download` stopped being one word.**
  QL-1..QL-4 changed what the app does with a model byte and four documents kept
  describing what it used to do. `docs/offline.md` asserted the app has "*no*
  offline infrastructure"; that is now split honestly — bytes CimaGen persists
  itself in `src/shared/model/modelVault.ts`, served with **no request at all**,
  versus an app shell that is still cache luck (no service worker, no manifest) —
  and the exception table became consent-aware, which is where the MediaPipe
  distinction earns its keep: their runtime and weights are same-origin vault
  files, so they are not third-party exceptions at all, while the WASM *loader*
  arrives by `<script src>` and is served from the HTTP cache instead. The
  "28 of 32" count and its 4-row table stayed true rather than being re-derived
  to something more flattering. `README.md`'s "enhanced mode downloads model
  weights on first use" is the same falsified sentence at the front door.
  `docs/terminology.md` records that `Download` now has three objects — deliver an
  artifact, consent to a byte, re-fetch a stored model — and that none of them was
  folded into the others, because the census rule is one word per *action*; it
  also records why `/storage-model` says `Remove` where the history panel says
  `Delete`, which is the redownload button beside it. A corrected sentence is
  worth one visit, so `tests/unit/docs-claims.test.ts` gains a `REFUSED` ledger
  naming the three sentences a phase measured false, each with the measurement
  that killed it, matched on emphasis-stripped text so the plain retyping of a
  claim cannot pass where its marked-up original failed — and the fixture feeds
  the detector all three, because a ledger that matches nothing is not a guard.
  The phase's other finding was in the test layer: `tests/tools/upscaler.spec.ts`
  timed out on a `CreatorSelect` option that was **covered by nothing** — the
  consent watcher answers DEC-Q4-1 by pressing a button outside the select, and an
  outside mousedown is what closes an open panel, while `toBeVisible()` calls an
  `opacity-0 pointer-events-none` subtree visible and so could not see it. The
  step now follows the consented run instead of racing it, and `aria-expanded`
  carries the assertion; two mutants each die on their own named message rather
  than on a downstream timeout, and the rule is written into `docs/testing.md`
  because it binds future specs, not one file. Gates: tsc×2 = 0, lint 0e/90w, unit
  **773/67**, browser **523/523**, build 34 stubs, no `src/` change
  (`6f95de3`, `842dea4`, `reports/130`).

- **The word "supported" now has three meanings, and they are written down.** The
  vocabulary census left one question open: the picker offers seven MIME types while the
  copy advertises three (×10), six (×1) or seven names (×1). Nothing was widened. What
  changed is that the two sentences wider than the trio are now measured *at their own
  routes* — `lowres-generator`'s six, including the claim a format list cannot express
  (its export canvas is readable, not tainted: an SVG can draw and still poison every
  export), and `metadata-viewer`'s seven names, five of which are now backed by a real
  file: `probe.tiff`, hand-encoded from constants, yields 24 EXIF fields with `Make` and
  `Model` read back **by name** from the exported JSON. HEIC and AVIF stay named but
  unmeasured — this repo has no HEVC or AV1 coder, and a hand-built container would only
  prove that a file written to match a specification parses as itself. `JPG` vs `JPEG` is
  recorded as a decision rather than merged, because unifying them rewrites ten visible
  sentences for a distinction no single page shows. One genuine gap came out of the
  measurement and is **not** fixed by editing copy: a TIFF's metadata reads while Chromium
  cannot draw it, so the preview is empty and the page says nothing (**EV-147**).
  Enforcement is `tests/unit/format-claim-sites.test.ts`, whose wide-site inventory is
  derived from the components rather than listed, so a third unmeasured promise fails a
  test instead of shipping a sentence (`reports/87`).

- Browser testing documented for contributors, alongside the Gen 2.x roadmap
  record (`98b7a91`, `7ac7cbf`).

- **The documents were corrected from measurement, then made unable to rot.**
  `README.md` and six files under `docs/` contradicted work the queue had already
  closed: the catalogue was described at 29 tools where `src/app/routes.ts` measures
  33 routes / **32 tools**, `docs/offline.md` promised "25 of 29" tools make no
  third-party request, `docs/testing.md` said 18 of 30 tools own a spec (all 32 do
  since PG-31) and that no CI workflow runs the suite (the Pages deploy has gated on
  it since `1b7f2ff`), and `docs/development.md` still told a contributor to keep a
  fourth copy of the SEO metadata in a file that has not held one since `9152f93`.
  `docs/architecture.md` gained the shared-layer owner table (**15** owners, each
  naming the guard that refuses a hand-roll) with its counts re-measured — 15
  parameter panels, 2 reset exemptions, 27 export cards. Writing that table found a
  description this phase had itself written from the component's *name* rather than
  its code: `ToolPageLayout` was credited with a title block and a related-tools row
  it does not render; it is now described as the two-column shell it is, and
  `RelatedToolsCard` has its own row. Four test locators that walked from a `<label>`
  to a sibling control were deleted rather than re-documented, since PG-36 attached
  every caption (`app-icon.spec.ts`'s comment claiming an unassociated label turned
  out to be false: `AppIconSettingsCard.tsx:77-85` carries `htmlFor`).
  The four audits keep their dated findings and gain supersession blocks naming the
  commit that closed each item (`07bf232`, `615f77f`, `e6da385`, `9152f93`,
  `146cb73`/`7a3211c`/`1b7f2ff`), while the still-open debt is restated with fresh
  numbers (watermark 574 + 418 lines, main chunk 1,102,870 B, 0 errors / 89 warnings,
  `git tag` = 0). Correcting a number heals it once, so the phase's product is
  `tests/unit/docs-claims.test.ts` (15 arms): it **derives** every claim it judges —
  from the registry, the catalogue, `readdirSync`, `docs/offline.md`'s own exception
  table and `deploy.yml` — over `README.md` plus every `docs/*.md` (scope derived, so
  a new document inherits the questions), refuses dead paths and ghost test names,
  refuses any count that is not the measured one unless it is exempt **by name** as a
  historical figure, and proves itself against the stale shapes it replaced. It
  cannot prove a *sentence* about behaviour is true, and says so
  (`reports/113`).

- **The dependency-load row's own premises were measured, and two did not survive (`IN-09`).** It
  asked for an inventory "before any new runtime dependency is even discussed" and arrived carrying
  three numbers. **"38 direct"** is `dependencies` + `devDependencies` (23 + 15); 23 can reach a
  browser, and the page shell is the static closure of `src/app/main.tsx` — **7 files, 5 packages**
  (react, react-dom, react-router-dom, react-helmet-async, lucide-react at 2 KiB eager).
  **"`manualChunks` unset"** is true and is *not* an unmet remedy: Rollup's default split already
  keeps each heavy library in exactly one route chunk (tfjs 1,102,870 B, jspdf 404,929 B,
  leaflet + 2 EXIF parsers 389,563 B, konva 313,697 B, html2canvas 196,000 B), so hand-written
  chunks would move bytes *between* files rather than *off* a route that does not need them — closed
  as measured, not implemented. **"2/3 of shipped bytes are models"** is 66.2 % of `dist/` and **0 %
  of a page load**: driving all **33** routes on the built app put the dominant unconditional cost at
  the **6 `@font-face` rules in `src/index.css` — 2,246,612 B on every route**, 85–86 % of a
  2,540–2,575 KiB tool-route load, one 1,534,428 B display face being 68 % of it — while model bytes
  move only when a job runs. Measured job deltas: `/face-blur` 11,914 KiB first-party, `/ocr-reader`
  4,272 KiB CDN, `/image-upscaler` 3,598 KiB, and `/background-remover` **0** (its default tier is a
  heuristic worker with `localAssetPath: null`). Worker traffic needed `context.on("response")` —
  a page-session CDP `Network.enable` does not see dedicated-worker requests, and the first pass
  under-reported OCR by 4.2 MB. `docs/dependency-load.md` is the inventory, the three questions a new
  dependency must answer, and the four cheapest known wins **named rather than taken** (a cleanup
  does not carry a behaviour change): **no product code changed**. Enforcement is
  `tests/unit/dependency-load.test.ts` — 9 derived arms plus an 8-mutant battery — covering the
  dependency split, the shell closure, the single owner of all **three** EXIF parsers (PG-18's input
  fact), the two files that pin a package CDN plus the consent-gated tile host, the font and model
  ledgers against their byte totals, and `manualChunks` still being unset. Gates: tsc×2 clean, lint
  0e/89w (baseline unchanged), unit 654/59, full browser suite 532/532 (`reports/117`).

### Removed

**Baseline — the Gen 2 migration.**

- Dead Gen-1 compatibility shims and orphan modules.
- `allowJs` from the compiler config — no JavaScript implementation files
  remain under `src/` (the two Web Workers are TypeScript worker entries
  compiled by Vite).

**Since the baseline.**

- Metadata Viewer's second TXT exporter, which no call site could reach
  (`f49b9e6`).
- PDF Converter's `compressImage()`, a `canvas → blob → Image → canvas` round-trip that reproduced the JPEG encode
  already performed inline at `pdfConverter.ts:151` — **0 references across `src`, `tests` and `scripts`**. The audit row
  beside it claimed an "unreachable quality control", and re-measuring found **no such control exists**: `quality` is an
  option defaulted to `0.92` and `PdfSettingsCard` offers only page size, orientation, layout, margin and background.
  Fixing that claim as written would have meant inventing a size/quality knob the product never promised, so the knob was
  not added and only the dead encoder went (`reports/107`).
- The MediaPipe `_module` WASM variant — `vision_wasm_module_internal.js` (8,840 lines) and `.wasm` (11,510,771 B), **11,834,288 B**
  shipped to every visitor. QL-6: the name is unreachable, because the library only forms it when the loader is called with a second
  argument and `src/shared/lib/mediapipeVision.ts` calls `forVisionTasks(wasmRoot)` with one. Deleting the pair re-hashes and re-points
  the whole directory unit atomically (`models/mediapipe/wasm.34e54aef`, 6 references), and `scripts/hashPublicAssets.js` refuses a
  zero-reference unit, so the deletion cannot silently orphan the manifest; the built output now carries
  `models/mediapipe/wasm.34e54aef` (`reports/128`).

### Migration Notes

- No stored user data changed shape: the edit-history localStorage key
  (`imggen_history_<toolId>`) and entry format are unchanged.
- One new localStorage key since the baseline: `home-shuffle` holds the home
  page's shuffle seed, or the string `"off"` once the visitor opts out. It is
  display state only — clearing it costs nothing but the chosen order.
- The owner redesign added a second display-only key: `home-recent-tools` holds
  `{ recent, pinned }` tool ids for the homepage quick-access strip (at most three
  recent ids and three pins, pins in the order they were set). Clearing it empties the strip and
  nothing else; no image, history entry or model byte lives there.
- Two keys back the model vault now (`bb677a6`), and neither holds anything a user could lose
  that the app cannot rebuild: `cimagen-models-v1` (Cache Storage) keeps the confirmed model files
  keyed by absolute URL, and `cimagen-model-vault-v1` (localStorage) is the ledger that records which
  bytes are here and what they cost. Clearing either costs a re-download, never work. Model consent
  itself is **not** persisted — it lives in a session map, so a fresh tab asks again instead of
  inheriting an answer it was never given.
- `public/models/mediapipe/wasm/` lost its `_module` pair; the hashed directory unit is
  re-pointed at build time, so nothing to migrate unless a page pins an old filename.
- No routes were added or removed in 2.0.0 (except the new tool above);
  URLs keep working.
- Contributors: file locations moved — see
  [docs/architecture.md](docs/architecture.md). Internal audit archives
  (`audits/`, `_legacy/`) are gitignored and not part of the public repo.
