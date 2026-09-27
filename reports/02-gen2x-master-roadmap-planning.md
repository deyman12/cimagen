# Gen 2.x Master Roadmap Planning

- **Phase:** 02
- **Date:** 2026-09-27
- **Status:** COMPLETE
- **Previous Phase:** Browser Test Infrastructure & Phase 23 Automation (`reports/01`)
- **Next Phase:** expected Track A: Performance & Runtime (plus the small B11 CI-gate prerequisite) — selected from the new roadmap, not started here

## Objective

Turn the accumulated audits, Gen 2 migration results, stabilization work,
current project tree and the new Playwright baseline into one canonical,
evidence-based Gen 2.x master roadmap. Planning only — no implementation.

## Evidence reviewed

- Current tree: `src/app|config|content|features|shared|types` (29 feature
  slices), `tests/`, `docs/`, `audits/`, `reports/`, `vite.config.js`,
  `tsconfig.json`, `.github/workflows/deploy.yml`, fresh `dist/` build at
  HEAD `98b7a91`.
- All 13 audit categories (~60 files), read via three targeted analysis
  passes with spot-verification of load-bearing claims against the current
  tree.
- `reports/01-browser-test-infrastructure.md` (44-test baseline, limitations).
- Prior consolidated audit synthesis (112 findings / 14 P0, all P0 closed)
  and a 20-item code-review pass — each item re-checked against the current
  TS tree (most were already fixed by the rewrite; the remainder are
  roadmap inputs B8/D2).

## Roadmap structure created

`audits/roadmap/02-gen2x-master-roadmap.md`:

- Executive summary; evidence-adjusted current-state table (DONE/PARTIAL/
  NEEDS-REMEASUREMENT/DEFERRED).
- Tracks A (Performance & Runtime, gated on fresh measurement A1),
  B (Structural debt — verified candidates only), C (Tool quality,
  risk-ranked, includes Vitest layer C2), D (UX/a11y), E (Offline ladder
  with the client-side ≠ offline distinction), F (deferred product ideas).
- Every item carries Priority / Dependency / Risk / Value / Scope / Status.
- Derived dependency graph; milestones M1–M7 with exit criteria; SemVer
  strategy with 2.0.0 as generation baseline; human-controlled release
  checkpoint definition.
- Historical-findings disposition table preserving traceability
  (FIXED / SUPERSEDED / STILL-VALID / NEEDS-REMEASUREMENT / REJECTED).

## Major conclusions

- Gen 2 foundation (architecture, TS, security, regression suite) is done
  and self-verified; remaining work is quality, not structure.
- Performance must start from re-measurement: several audit example numbers
  **failed verification** (no vendor-react chunk; "1.88 MB" face model is
  229 kB; upscaler split is 4.9 kB + 159 kB shared tfjs), while the core
  claims held (1.10 MB eager index chunk, ~33 MB triple-variant wasm,
  CDN-loaded models, no `manualChunks`).
- Test-before-refactor is enforced by sequencing: watermark functional
  tests (C1) precede its page decomposition (B1 — page verified still
  1,274 lines).
- The biggest previously-dropped cheap win is the a11y floor (D1): zero
  `focus-visible` / `prefers-reduced-motion` / `aria-live` occurrences in
  `src/` — verified by grep.

## Priority decisions (with reasons)

- **P0 B11** — CI currently runs lint/typecheck/build but **not** the
  44-test suite (verified in `deploy.yml`); without gating, the regression
  net protects nothing. Small scope, unblocks safe execution of everything.
- **P0 A1** — fresh perf baseline; optimizing on pre-migration numbers is
  guesswork (demonstrated by the failed verifications above).
- **P1s** — A2–A5, B2/B8, C1/C2, D1: highest measured-value-to-risk from
  verified evidence. Feature work and true offline are P3/decision-gated.

## Important dependencies

A1 → all Track A; C1(watermark) → B1; A3(wasm diet) → E4 caching decision;
B7/E2 overlap on SEO/stub generation; B2 absorbs D2 (hidden-input a11y).
Parallel-safe now: B8, B3, B4, B7, D1, C2.

## Files changed

- Added: `audits/roadmap/02-gen2x-master-roadmap.md` (canonical roadmap),
  `audits/roadmap/README.md` (index), this report.
- Modified: `audits/roadmap/01-consolidated-roadmap.md` — non-destructive
  "superseded as forward plan" pointer added; historical content unchanged.

## Validation performed

- Roadmap claims cross-checked against the tree (chunk sizes measured from
  the current `dist/`, config greps, workflow steps, watermark line count,
  a11y greps, clone counts).
- Consistency reviewed between `docs/` (testing/development/offline),
  audits, `reports/01` and the roadmap — no contradictions found
  (8/29 coverage, 44 tests, gates, offline wording all agree).
- DONE rows correspond to commits/verified artifacts; PLANNED rows are
  phrased as intent only; deferred items remain deferred.
- No product code modified, so app quality gates are unchanged from the
  green state recorded in `reports/01`.

## Deferred work

Everything in the roadmap's Tracks A–F remains execution work; the next
execution phase (expected Track A + B11) was deliberately **not** started.

## Final status

Planning phase complete. One canonical Gen 2.x roadmap exists at
`audits/roadmap/02-gen2x-master-roadmap.md`.

```text
No product implementation was performed.
No release operation was performed.
No Git remote was configured.
No tag was created.
Nothing was pushed.
```
