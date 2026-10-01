# Development

## Requirements

- Node.js **>= 22** (enforced via `engines` in package.json; CI uses 22).
- npm (lockfile-based installs; CI runs `npm ci`).

## Scripts

| Command | Purpose |
|---------|---------|
| `npm run dev` | Vite dev server |
| `npm run dev:force` | Dev server with dependency re-optimization |
| `npm run build` | `vite build` + `node scripts/generateSEO.js` (prerendered per-route HTML stubs) |
| `npm run preview` | Serve the production `dist/` locally |
| `npm run typecheck` | `tsc --noEmit` for `src` and `tsc --noEmit -p tests` |
| `npm run lint` | `eslint src tests` |
| `npm run generate-seo` | Rerun the prerender script alone |
| `npm test` | Playwright browser suite (runs `npm run build` first via `pretest`) |
| `npm run test:headed` | Suite with a visible browser |
| `npm run test:ui` | Suite in Playwright UI mode |

Running the suite directly (`npx playwright test --config tests/…`, the form a
mutation battery or a quick check uses) skips `pretest`. Its global setup
refuses a `dist` older than the sources instead of reporting on it, so the
rebuild is not optional there either — see
[Browser Testing](testing.md#running).

The dev server serves the app under the `/cimagen/` base path configured in
`vite.config.js` (same as production GitHub Pages).

## Quality gates

Every change should leave these passing, as they do on `main`:

```bash
npm run typecheck   # 0 errors (src + tests projects)
npm run build       # exit 0, dist/ with 30 prerendered HTML stubs
npm run lint        # 0 errors (a baseline of non-blocking warnings exists)
npm test            # Playwright suite green against the production build
```

The browser suite lives in `tests/` and runs the built app under `vite
preview` — see [testing.md](testing.md) for what it covers and what it
deliberately does not.

## Adding a tool

1. Create `src/features/<slug>/` following the slice layout in
   [architecture.md](architecture.md): `index.ts` barrel, `<Name>Page.tsx`,
   `hooks/`, `components/`, `lib/`.
2. Register the route in `src/app/routes.ts` with a lazy loader pointing at
   the barrel.
3. Add the catalog entry to `src/content/tools.ts` (path must match the route).
4. Add the page's SEO metadata to `src/config/seo.ts` and a matching entry in
   `scripts/generateSEO.js` so the prerendered stub exists. (The prerender
   script currently keeps its own inline copy of the metadata — keep both in
   sync until they are unified.)
5. Reuse `shared/ui` chrome (`CreatorTopBar`, export cards, dropzones) where
   it fits, and `useEditHistory` if the tool benefits from history.

## Conventions

- Import specifiers are explicit: `.js` for TS modules, `.tsx` for React
  components (see architecture doc).
- New shared code goes under `src/shared/` only when a second feature
  actually consumes it.
- Behavior changes and refactors go in separate commits; frozen quirks found
  mid-change are preserved with a `NOTE` comment, not silently fixed.
- User-visible text and tool copy should match what the tool actually does —
  no aspirational claims (see the offline doc for the standard).
