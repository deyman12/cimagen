# Browser Testing

CimaGen has a Playwright regression suite that runs against the **production
build**, not the dev server. `npm test` builds `dist/` (via `pretest`), serves
it with `vite preview` on port 4611 under the real `/cimagen/` base path, and
drives a browser through it — the same artifact shape GitHub Pages serves.

## Running

| Command | Purpose |
|---------|---------|
| `npm test` | Full suite (builds first; ~1 minute) |
| `npm run test:headed` | Same, with a visible browser window |
| `npm run test:ui` | Playwright UI mode for authoring/debugging |
| `npx playwright test --config tests/playwright.config.ts <path>` | A single spec or folder |

Environment:

- `PW_CHANNEL` — browser channel. Default `chrome` (system Chrome, no
  download). Set `PW_CHANNEL=""` in CI to use Playwright's own Chromium
  (install it with `npx playwright install chromium`).
- `CI=1` — disables `reuseExistingServer`, 2 workers, 2 retries.

A detached `vite preview` already on port 4611 is reused locally; otherwise
the config starts its own (`--strictPort`).

Before the first test, `helpers/global-setup.ts` runs two checks:

- **Freshness** — `dist/index.html` must not be older than any build input
  (`src/`, `public/`, `scripts/`, the root `index.html`, `vite.config.js`,
  `tsconfig.json`, `package.json`). The suite drives the production build and
  `vite preview` reads `dist` from disk per request, so a build that predates
  the sources silently tests code that no longer exists. `npm test` rebuilds
  through `pretest`; `npx playwright test …` does not, and that is the path
  this check protects. A refusal is cleared by `npm run build`, not by editing
  the check: the specs reach the app through the config's own `baseURL`, so
  there is no "test a different server" mode for the guard to stand down in.
- **Identity** — the served HTML must unmistakably be CimaGen (title check), so
  a foreign app on the preview port cannot produce green-but-meaningless runs.

## Layout

```
tests/
  playwright.config.ts   # preview server, baseURL, traces, channels
  tsconfig.json          # checked by `npm run typecheck`
  fixtures/              # deterministic input images + invalid.txt
  helpers/               # app.ts, upload.ts, downloads.ts, global-setup.ts,
                         # distFreshness.ts
  smoke/                 # every registered route renders (4 specs)
  tools/                 # critical functional flows (23 specs)
  security/              # SEC-004 / SEC-005 / SEC-006 regressions
  reliability/           # export single-flight, output serialization, model-load recovery
  workers/               # SEC-010 worker crash -> recovery
  persistence/           # localStorage history survives reload
  perf/                  # lazy-loading: heavy runtimes stay off the eager path
  unit/                  # Vitest (node environment) — `npm run test:unit`
```

## Fixtures

`tests/fixtures/` holds committed, byte-stable inputs (no runtime image
generation, no network fetches for inputs):

| Fixture | Used for |
|---------|----------|
| `small-image.png` | generic upload (app-icon, meme, SVG preview, invalid-then-valid) |
| `text-image.png` | OCR recognition |
| `face-photo.png` | face-blur — a **real face** photo (face-api models are trained on real faces) |
| `gps-image.jpg` | SEC-006 — embeds known GPS EXIF (decodes to `40.500000, 12.008333` after DMS rational round-trip) |
| `invalid.txt` | negative path: rejected with an inline error, UI stays usable |

## Helper contracts

- `uploadImage(page, file, opts?)` — clicks the trigger button and answers the
  file chooser; falls back to `setInputFiles` on the hidden
  `input[type="file"]`. The fallback matters: Chrome can reject
  `input.showPicker()` **asynchronously**, which the app's synchronous
  try/catch cannot see, leaving the chooser never opened. The chooser wait is
  capped at 5s so the fallback always runs.
- `expectDownload(page, action, { extension })` — uses Playwright's download
  API (never machine-specific download folders), asserts the extension and
  non-zero size, plus magic bytes for known types (PNG/JPG/WEBP/ZIP/PDF/ICO);
  text formats (TXT/JSON) are size-checked only.
- `trackErrors(page)` + `realErrors(errors)` — collects page errors, console
  errors and HTTP >= 400 responses; `realErrors` filters a known-benign set
  (favicon 404s, React DevTools notice, ResizeObserver loop, root-path
  probes). Specs end with `expect(realErrors(errors)).toEqual([])`.

## Selector policy

Preferred order: `getByRole` + name → label → visible text → semantic
attributes (`title`, `data-*`) → test IDs. Two justified exceptions use
XPath, because the UI genuinely lacks an association:

- Palette range inputs (`Dominant Colors`, …) have a visual label but no
  `for`/`aria-labelledby` → located as
  `following::input[@type='range'][1]` after the label.
- The CreatorSelect dropdown trigger is a sibling of its label text →
  `following-sibling::button[1]`.

Closed CreatorSelect dropdowns keep their options in the DOM (opacity-0),
which trips Playwright strict mode; locate option buttons via
`[role="listbox"] button` and readout cards via `strong` text instead of
`getByText` on duplicated strings.

## What is intentionally NOT covered

- **Functional depth**: **18 of 30** tools get a dedicated end-to-end spec
  (`tests/tools/<tool>.spec.ts` — app-icon, background-remover, face-blur,
  html-to-image, ico-converter, image-compressor, image-to-ansi-art, image-to-ascii,
  image-to-emoji-mosaic, lowres-generator, meme, metadata-viewer, ocr,
  color-palette-extractor, pdf-converter, svg-converter, image-upscaler, watermark).
  The other twelve get a smoke test only (route renders, no console/HTTP errors),
  plus whatever a cross-route spec happens to drive (`format-matrix`, `paste-image`,
  `invalid-file`, `job-progress`, `reset-defaults`, `shared-*`, `mobile-foundation`
  each cover the same surface on many routes at once). A green suite is **not** full
  end-to-end coverage. The twelve un-covered routes are the nine Gen-1 creators and
  three stylisers — deliberately shallow by HD-06's ruling, which is exactly why they
  are not credited with depth they do not have.
- **SEC-004 fragment pastes**: fragments are shell-wrapped **unsanitized** —
  frozen pre-existing behavior (audits/maintenance/03). The spec covers the
  full-document path only and must not be broadened unless the product
  changes.
- Visual/screenshot regression, cross-browser matrix (Chromium channel only),
  mobile viewports, performance budgets.
- No CI workflow is wired to run the suite (structure documented here so a
  future workflow is mechanical).
- Watermark tool, BlueArchive logo generator and the art-transformation
  family beyond their smoke presence.

## Known caveats

- `tests/tools/upscaler.spec.ts` downloads real model weights from jsDelivr
  (that is the product path under test, not a mock) — it needs network and
  takes ~40s.
- `tests/security/sec004-html-sanitization.spec.ts` hooks
  `Node.prototype.appendChild` before app code runs to snapshot the hidden
  capture iframe (it is removed immediately after html2canvas reads it). It
  historically flaked under batch parallelism; a detach-time snapshot safety
  net plus a diagnostic counter (`__sec004Appends`) are in place. Chrome also
  logs "Blocked script execution" console **errors** while the sandboxed
  iframe refuses the embedded `<script>` — that message is the defense
  working and is filtered in that one spec.
- Tests must not be skipped to tame flakes; a flaky spec gets diagnostics
  first (see sec004 above).
