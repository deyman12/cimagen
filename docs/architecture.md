# Architecture

## Shape

CimaGen is a route-based single-page application. Every route renders one
tool; all tools share an app shell, a UI layer, and processing contracts.
The active source tree is TypeScript-only (`.ts` / `.tsx`); the two Web
Worker entries are TypeScript modules compiled by Vite at build time.

```text
src/
├── app/                    # shell: entry, root component, route registry, providers
│   ├── main.tsx            # Vite entry (index.html script)
│   ├── App.tsx             # header/footer + Suspense + routes
│   ├── routes.ts           # single route registry (data-only module)
│   ├── HomePage.tsx        # tool index page
│   └── providers/          # ThemeContext
├── config/                 # seo.ts (page metadata used by the SPA)
├── content/                # tools.ts (homepage catalog), memeTemplates.ts
├── features/<slug>/        # one directory per tool (29 slices)
├── shared/                 # cross-feature code
├── types/                  # ambient declarations (browser.d.ts)
└── index.css               # Tailwind v4 + CSS-variable design tokens
```

## Feature slices

Each tool lives in `src/features/<slug>/` with a fixed layout:

```text
features/<slug>/
├── index.ts                # barrel: export { default } from "<Name>Page.tsx"
├── <Name>Page.tsx          # page composition, consumes the view model
├── hooks/*.ts              # state + behavior; exports the view-model type
├── components/*.tsx        # presentational cards/bars, typed off the view model
└── lib/*.ts                # pure processing logic (canvas, formats, models)
```

Conventions that hold across slices:

- **Route registry**: `src/app/routes.ts` is the only place routes are
  declared. Loaders are `() => import("../features/<slug>/index.js")`, giving
  every tool its own lazy chunk. Paths stay in sync with `src/content/tools.ts`.
- **View models**: the page-level hook returns grouped props
  (`previewCard`, `exportCard`, `historyPanel`, …). Components consume slices
  of it via `type XPreviewCardProps = XViewModel["previewCard"]`, so component
  props are derived, not hand-duplicated.
- **Specifiers**: `.js` extension for TS modules, `.tsx` for React components,
  explicit in every relative import (`allowImportingTsExtensions` is on).
  Files under `hooks/`, `components/`, `lib/` reach shared code as
  `../../../shared/...`; a page at the slice root uses `../../shared/...`.
- **Workers**: a feature that ships a Web Worker keeps the literal
  `new Worker(new URL("../worker.ts", import.meta.url), { type: "module" })`
  form inside the feature module — Vite statically rewrites that exact
  pattern. Message shapes are typed from `src/shared/workers/protocol.ts`.
  Today: color-palette-extractor and background-remover.

## Shared layer

```text
shared/
├── hooks/       # useEditHistory (typed by historyTypes.ts), useBeforeUnload
├── lib/         # canvas, export, file, font, MediaPipe helpers
├── model/       # modelTypes.ts (shared vision-model descriptors)
├── types/       # toolTypes.ts (homepage catalog contract)
├── ui/          # Header, Footer, HistoryPanel, SEO, creator UI kit, …
└── workers/     # protocol.ts + createRequestWorker.ts (request/response plumbing)
```

`shared/ui/CreatorTopBar.tsx` and the `Creator*` components form the common
editor chrome reused by the "creator" tools.

## Edit history

`useEditHistory(toolId)` persists up to 20 entries per tool under the
localStorage key `imggen_history_<toolId>` as JSON (`state` payload plus an
optional data-URL preview). The contract lives in
`src/shared/hooks/historyTypes.ts`; the panel (`shared/ui/HistoryPanel.tsx`)
treats `state` as opaque and only reads known label fields for display.

## TypeScript posture

`tsconfig.json`: `strict`, `noUncheckedIndexedAccess`, `noUnusedLocals`,
`noUnusedParameters`, `noFallthroughCasesInSwitch`; `allowJs` has been removed
(nowhere in `src` is JS). Out-of-bounds-prone pixel reads and dead-but-frozen
parameters are handled with localized, commented assertions rather than
weakening compiler settings or blanket `any`. Migration-era behavior freezes
and deferred refactors are recorded in code as `NOTE` comments and in
[CHANGELOG.md](../CHANGELOG.md) migration notes.
