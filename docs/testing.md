# Browser Testing

CimaGen has a Playwright regression suite that runs against the **production
build**, not the dev server. `npm test` builds `dist/` (via `pretest`), serves
it with `vite preview` on port 4611 under the real `/cimagen/` base path, and
drives a browser through it — the same artifact shape GitHub Pages serves.

## Running

| Command | Purpose |
|---------|---------|
| `npm test` | Full suite (builds first; ~5 minutes, 6 workers) |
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
  helpers/               # app.ts, artifact.ts, controls.ts, downloads.ts,
                         # upload.ts, global-setup.ts, distFreshness.ts
  smoke/                 # every registered route renders (7 specs)
  tools/                 # one owning spec per tool, plus the surfaces (67 specs)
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
attributes (`title`, `data-*`) → test IDs.

**No control is located by walking to a sibling.** That was this file's
standing exception until PG-36 attached the app's captions: the palette
sliders had a visual label with no `for`, and a `CreatorSelect` trigger was a
button beside its caption text, so both were reached by
`following::input[@type='range'][1]` / `following-sibling::button[1]`. Every
labelable control now carries `htmlFor`/`id` (or `aria-labelledby` for the
button-shaped ones) and the rendered census
(`tests/tools/caption-association.spec.ts`) walks all 32 tool routes for the
three ways a caption can fail to attach, so those two locators are gone and a
detached caption fails an assertion instead of passing by DOM order.

XPath survives only where the target has no name to ask for — a value readout
beside its caption (`preceding-sibling::div/span`), a paragraph line in a
status card, the ancestor container a card is scoped by. That is structure, not
a missing association, and `tests/unit/docs-claims.test.ts` refuses a
label-walk for a control.

Two `CreatorSelect` behaviours the suite depends on:

- Its panel stays mounted while closed (`opacity-0`, `pointer-events-none`), so
  a page-wide option query resolves to an unclickable copy. Locate options
  inside `[role="listbox"]`, in the scope of the field that owns them.
- Its trigger's accessible name is **caption + value** (`"Format PNG"`), the way
  a native `<select>` under a caption is named. So `getByLabel("Format")` opens
  it, and a value-only `getByRole("button", { name: "PNG" })` reaches the closed
  option, not the trigger.

## Coverage

**Every tool has one spec whose subject is that tool** — 40 of 40, at
`tests/tools/<feature>.spec.ts`, pinned by
`tests/unit/tool-spec-coverage.test.ts`, which refuses a `src/features/<slug>`
that ships without an owner and an owner that never drives its own route. That
census replaced the **18 of 30** this file used to claim; the twelve tools that
then had only a smoke test are the nine Gen-1 creators and three stylisers, and
PG-31 gave each of them a spec that changes the tool's own parameter and reads
the answer out of the exported bytes (`tests/helpers/artifact.ts`).

Cross-route specs (`format-matrix`, `paste-image`, `invalid-file`,
`job-progress`, `reset-defaults`, `shared-*`, `mobile-foundation`,
`caption-association`) still cover one surface on many routes at once. A green
suite is **not** full end-to-end coverage, and ownership is not depth.

## What is intentionally NOT covered

- **Depth beyond the owning parameter.** An owning spec proves the tool's
  headline control changes its artifact. It does not prove every control of
  that tool does.
- **Pointer drags on canvas overlays.** `watermark-tool`'s layer repositioning
  and `advanced-cropper`'s crop drag are konva/overlay interactions no spec
  drives; their sliders and numeric fields are. `tests/tools/slider-drag.spec.ts`
  covers the pointer path on range controls only.
- **Post-interaction a11y.** `caption-association.spec.ts` is a default-state
  census; a control that appears only after an upload or after adding a layer is
  not re-asked there (those flows carry their own name assertions).
- **SEC-004 fragment pastes**: fragments are shell-wrapped **unsanitized** —
  frozen pre-existing behavior (audits/maintenance/03). The spec covers the
  full-document path only and must not be broadened unless the product
  changes.
- Visual/screenshot regression, cross-browser matrix (Chromium channel only),
- OS-level artefacts: the system file picker, the real system clipboard, and
  anything a synthetic `ClipboardEvent` cannot carry.
- Performance budgets.

The suite **is** wired to CI: `.github/workflows/deploy.yml` runs lint,
typecheck, build, installs Chromium and runs `npm test` before it uploads the
Pages artifact, so a red suite blocks the deploy rather than being discovered
after it.

## Known caveats

- `tests/tools/upscaler.spec.ts` downloads real model weights from jsDelivr
  (that is the product path under test, not a mock) — it needs network and
  takes ~35s. It reaches them through DEC-Q4-1's dialog rather than around it:
  `autoDownloadModels` presses the dialog's own **Download** button, so the
  suite asserts the consent happened instead of pre-granting it. That answer is
  a click outside any control the spec is using, and it closes an open
  `CreatorSelect` panel, so a spec must not exercise a dropdown while a job may
  still be asking — `upscaler.spec.ts` opens its panel only after the consented
  run completes.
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
