# Browser Test Infrastructure & Phase 23 Automation

- **Phase:** 01
- **Date:** 2026-09-27
- **Status:** COMPLETE
- **Previous Phase:** — (first report in this series; prior phases predate `reports/`)
- **Next Phase:** 2.0.0 release operation (explicitly out of scope for this phase)

## Objective

Build CimaGen's first automated browser regression suite: Playwright against
the **production preview build** (not the dev server), converting the Phase 23
manual validation matrix into repeatable tests — route smoke, critical tool
flows, security regressions (SEC-004/005/006/010), worker crash recovery,
persistence and negative paths — with reusable helpers and deterministic
fixtures.

## Scope

In: `tests/` tree (config, helpers, fixtures, smoke/tools/security/workers/
persistence specs), npm test scripts, one justified product fix (SEC-010
recovery), testing documentation, this phase report.

Out (per the phase's DO-NOT list): git remote, `v2.0.0` tag, push, GitHub
Release, release state, TypeScript/Gen 2 architecture reopening, WatermarkTool
refactor, broad shared-component refactors, new features, UI redesign,
true-offline roadmap, CI workflow creation, release operation.

## Work completed

- Playwright infrastructure: `tests/playwright.config.ts` (system Chrome via
  `PW_CHANNEL`, `vite preview --port 4611 --strictPort`, baseURL under the
  real `/cimagen/` base path, trace retain-on-failure), `tests/tsconfig.json`
  wired into `npm run typecheck`, global-setup identity guard, npm scripts
  `test` / `test:headed` / `test:ui` with `pretest` build.
- Helpers: `app.ts` (FIXTURES, `trackErrors`/`realErrors` benign-noise
  filter), `upload.ts` (filechooser-first with 5s timeout + `setInputFiles`
  fallthrough for Chrome's async `showPicker()` rejection),
  `downloads.ts` (Playwright download API; extension + non-zero size + magic
  bytes for PNG/JPG/WEBP/ZIP/PDF/ICO; no machine-specific directories).
- Deterministic committed fixtures: `small-image.png`, `text-image.png`,
  `face-photo.png` (real face — anime deliberately excluded as the only
  fixture), `gps-image.jpg` (known GPS EXIF), `invalid.txt`.
- Route smoke driven from the `src/app/routes.ts` registry: 31 tests
  (30 routes render + home lists every registered tool route).
- Critical functional flows (8 specs): palette TXT/JSON exports,
  background-remover worker PNG, OCR TXT, upscaler enhanced path preserving
  the **real jsDelivr model download** (~40s), face-blur PNG/JPG/WEBP,
  app-icon ZIP, meme PNG, invalid-file rejection with UI still usable.
- Security regressions (3 specs): SEC-004 full-document paste sanitization
  observed via an `appendChild`/detach snapshot hook on the hidden capture
  iframe (fragment-paste behavior intentionally NOT tested — frozen product
  behavior per audits/maintenance/03); SEC-005 inert SVG `img` preview;
  SEC-006 GPS map consent gated by tile-request counting around "Show map".
- Worker recovery (SEC-010) + persistence: simulated worker crash proves
  actual recovery (rebuilt worker renders swatches, error clears, after the
  product fix); history entry survives reload, panel reopens, Restore
  repopulates the editor.
- Product fix: `useColorPaletteExtractor` extraction effect dropped a stale
  `!workerRef.current` guard that blocked rebuilds after a crash (see
  Bugs/regressions).
- Docs: new `docs/testing.md`; corrected the stale "there is no automated
  test suite yet" claim and the scripts/gates table in
  `docs/development.md`; `docs/README.md` index updated.

## Implementation summary

44 tests in 6 groups. The suite runs the built SPA exactly as GitHub Pages
serves it. Selectors follow role/name → label → visible text → semantic
attribute order, with two justified XPath fallbacks (palette range inputs and
the CreatorSelect trigger lack a label association). Chrome logs console
ERRORS ("Blocked script execution") when the sandboxed capture iframe refuses
embedded scripts — that is the SEC-004 defense working; the sec004 spec
filters that message locally with an explanatory comment.

## Browser/test validation results

Full-suite runs, all against the production preview build:

| Run | Result | Duration | Notes |
|-----|--------|----------|-------|
| 1 (iteration) | 6 failures | — | history strict-mode, sec004 console-error gate, sec006 DMS expectation, upload hang on showPicker, palette recovery (real defect), sec004 batch flake |
| 2 (iteration) | failures | — | sec004 flake persisted under batch parallelism |
| 3 | **44 passed** | 57.0s | after fixes + detach-time snapshot safety net + diagnostics |
| 4 | **44 passed** | 53.1s | stability repeat |
| 5 | **44 passed** | 52.9s | stability repeat |
| 6 (final) | **44 passed** | 56.1s | after the type-only `this: Node` fix in sec004 |

Final gates in sequence: `npm run typecheck` ✅ (after fix below), `npm run
lint` ✅ 0 errors (81-warning src baseline, 0 in tests), `npm run build` ✅
(via `pretest`), `npm run test` ✅ 44/44.

## Files added/modified

Added: `docs/testing.md`, `reports/01-browser-test-infrastructure.md`,
`tests/tools/{palette,background-remover,ocr,upscaler,face-blur,app-icon,meme,invalid-file}.spec.ts`,
`tests/security/{sec004-html-sanitization,sec005-svg-inert-preview,sec006-map-consent}.spec.ts`,
`tests/workers/palette-crash-recovery.spec.ts`,
`tests/persistence/history.spec.ts`.
(Infrastructure, smoke, helpers and fixtures were added earlier in this phase:
`tests/playwright.config.ts`, `tests/tsconfig.json`, `tests/helpers/*`,
`tests/fixtures/*`, `tests/smoke/routes.spec.ts`.)
Modified: `docs/development.md`, `docs/README.md`, `tests/helpers/upload.ts`,
`src/features/color-palette-extractor/hooks/useColorPaletteExtractor.ts`.

## Git commits

- `7a3211c` test: add Playwright browser-test infrastructure
- `4ec1b83` test: add route smoke coverage for all registered routes
- `ccc3c6f` fix(palette): drop stale worker guard so extraction rebuilds after a crash
- `a618abb` test: automate critical tool flows against the production build
- `90f3915` test: add security, worker-recovery and persistence regressions
- (docs commit containing this report: see history immediately after)

No remote was configured, no tag created, nothing pushed, no release state
touched — the release operation belongs to the next phase.

## Findings

- **SEC-010 recovery was broken end-to-end** (fixed): the spec demanded
  "prove recovery, not merely error display"; the error banner appeared but
  re-extraction never worked. Root cause was a `!workerRef.current` early
  return in the extraction effect contradicting the code's own SEC-010
  comment. Grep confirmed only palette had the stuck guard.
- **Chrome rejects `input.showPicker()` asynchronously** — the app's
  synchronous try/catch cannot see the rejection, so the chooser silently
  never opens; the upload helper must fall through to `setInputFiles`.
- SEC-006 fixture longitude round-trips through EXIF DMS rationals to
  `12.008333` (not the authored `12.008300`); assertions use the decoded
  value.
- The SEC-004 sanitizer strips `javascript:`/`file:` URIs and `<script>` but
  intentionally keeps `https:` and `data:` URIs — verified in the captured
  sanitized document.
- Closed CreatorSelect dropdowns keep options in the DOM (opacity-0), a
  strict-mode trap for `getByText`; documented in testing.md.
- `sec004` flaked only in early batch runs (parallel load prevented the
  append-hook from catching the transient iframe); detach-time snapshotting
  plus a `__sec004Appends` diagnostic counter added. Four consecutive green
  full-suite runs since; root cause not reproduced further, so it stays a
  **watch item**, not closed — diagnostics remain in place.
- One transient `npm run lint` invocation reported 127 warnings; every
  subsequent run (src, tests, combined) reports 81. Did not reproduce;
  recorded for honesty.
- A pre-compaction "typecheck clean" note was wrong: `sec004` had two TS2683
  errors from the detach instrumentation (`this` untyped in the
  appendChild/removeChild overrides). Caught by re-running the gate; fixed
  with `this: Node` parameters (type-only; spec re-run green).

## Bugs / regressions

- One product defect found and fixed: palette worker rebuild (above). Kept in
  a separate commit (`ccc3c6f`) from the testing infrastructure, as required.
- No other product regressions observed across 4 full green runs.
- `docs/development.md` previously claimed "there is no automated test suite
  yet" — stale, now corrected. The older audits/testing note "no
  Playwright/e2e" is superseded by this phase's user decision.

## Known limitations

- Functional depth covers 8 of 29 tools; the rest get smoke rendering only.
  This is **not** full end-to-end coverage.
- SEC-004 is tested on the full-document path only; unsanitized
  fragment/shell-wrapped pastes remain frozen behavior.
- Upscaler spec needs network (real jsDelivr weights).
- Single browser channel (Chromium family); no visual regression, no mobile,
  no CI workflow wired (structure documented for a future one).
- sec004 batch-parallel flake: mitigated and instrumented, root cause of the
  original misses not fully proven.

## Deferred work

- CI workflow consuming this suite (explicitly out of scope).
- Functional specs for the remaining 21 tools.
- SEC-004 fragment-paste hardening (product decision, then test).
- True-offline roadmap items that the upscaler/network-dependent specs
  would need before offline CI runs.
- 2.0.0 release operation (next phase).

## Documentation changes

- Added `docs/testing.md` (running, layout, fixtures, helper contracts,
  selector policy, intentional non-coverage, caveats).
- `docs/development.md`: scripts table corrected
  (`typecheck` covers tests, `lint` covers `src tests`, test scripts added),
  quality-gates section now includes `npm test` and links testing.md.
- `docs/README.md`: index row for testing.md.

## Final gates

Typecheck ✅ · Lint 0 errors ✅ · Build ✅ · 44/44 browser suite ✅ (three
consecutive full green runs plus the post-edit final run).

## Next phase

The 2.0.0 release operation (tag, changelog finalization, GitHub Pages
release) — deliberately not started here.
