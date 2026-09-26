# Changelog

All notable changes to CimaGen are documented here. The project follows
[Semantic Versioning](https://semver.org/); see
[docs/release-process.md](docs/release-process.md).

## [2.0.0] — Unreleased (release candidate)

Gen 2: a full TypeScript migration and architecture recovery of the Gen 1
codebase. End-user behavior was deliberately frozen during the migration;
the few user-visible changes are listed under Changed/Security.

### Added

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

### Changed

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

### Security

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

### Documentation

- README rewritten around the Gen 2 reality; offline wording corrected —
  client-side privacy and offline capability are documented as separate
  claims, with the CDN-dependent tools named.

### Removed

- Dead Gen-1 compatibility shims and orphan modules.
- `allowJs` from the compiler config — no JavaScript implementation files
  remain under `src/` (the two Web Workers are TypeScript worker entries
  compiled by Vite).

### Migration Notes

- No stored user data changed shape: the edit-history localStorage key
  (`imggen_history_<toolId>`) and entry format are unchanged.
- No routes were added or removed in 2.0.0 (except the new tool above);
  URLs keep working.
- Contributors: file locations moved — see
  [docs/architecture.md](docs/architecture.md). Internal audit archives
  (`audits/`, `_legacy/`) are gitignored and not part of the public repo.
