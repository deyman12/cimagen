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
├── config/                 # seo-pages.json (the metadata source), seo.ts (its SPA reader)
├── content/                # tools.ts (homepage catalog), memeTemplates.ts
├── features/<slug>/        # one directory per tool (50 slices)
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
  every tool its own lazy chunk.
- **Three registries, one join**: a tool exists in `src/app/routes.ts` (path +
  loader), `src/content/tools.ts` (`href` + card) and `src/config/seo-pages.json`
  (metadata row), joined on the path. `scripts/generateSEO.js` refuses the build
  (exit 1, inside `npm run build` and so ahead of every browser test) when any of
  the three disagree in either direction; the home route is the catalogue's only
  omission, and that exemption is derived from `/` rather than listed. The gate
  cannot police an edit to its own exemption, so `tests/unit/registry-drift.test.ts`
  re-runs the script's shipped matchers against the imported data and stands behind
  it. Adding a tool means adding all three rows; adding only two breaks the build.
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
├── model/       # modelTypes.ts (shared vision-model descriptors) and the
│                # lifecycle subsystem: modelAssets.ts (the download manifest),
│                # modelGate.ts (consent + the fetch interceptor),
│                # modelVault.ts (Cache Storage), modelInventory.ts (the report)
├── types/       # toolTypes.ts (homepage catalog contract)
├── ui/          # Header, Footer, HistoryPanel, SEO, creator UI kit, …
└── workers/     # protocol.ts + createRequestWorker.ts (request/response plumbing)
```

`shared/ui/CreatorTopBar.tsx` and the `Creator*` components form the common
editor chrome reused by the "creator" tools.

The rest of the layer is a set of **owners**: one file decides a shape the
features used to each re-author, and a guard refuses a hand-roll. This table is
the current census of that contract — `tests/unit/docs-claims.test.ts` checks
every path in it exists, and each guard names its own sites:

| Owner | What it decides | Refusal |
| --- | --- | --- |
| `shared/ui/RangeField.tsx` | a slider row: caption `for` the input, value readout, commit on change | `range-field-single-source.test.ts` |
| `shared/ui/NumberField.tsx` | a typed numeric field with its own caption and bounds | `number-field-contract.test.ts` |
| `shared/ui/Toggle.tsx`, `shared/ui/CreatorCheckbox.tsx` | the two switch-shaped controls and their labels | `toggle-single-source.test.ts`, `checkbox-single-source.test.ts` |
| `shared/ui/ColorField.tsx`, `shared/ui/HexColorInput.tsx` | a swatch's accessible name, its invalid-value fallback, and when a hex draft commits | `color-field-single-source.test.ts`, `hex-draft-single-source.test.ts` |
| `shared/ui/ErrorBanner.tsx` | how a failure is stated on a tool page | `error-banner-single-source.test.ts` |
| `shared/ui/JobProgress.tsx` | a batch job's progress line | `job-progress-single-source.test.ts` |
| `shared/ui/CreatorExportCardShell.tsx` | the export card's chrome: box, heading, caption, metadata grid | `export-card-single-source.test.ts` |
| `shared/ui/ExportActionButton.tsx` | the export button inside that chrome | `export-button-single-source.test.ts` |
| `shared/ui/ToolPageLayout.tsx` | the two-column page shell: padding, grid columns, gap, sidebar stacking, the error slot | `tool-page-layout-single-source.test.ts` |
| `shared/ui/RelatedToolsCard.tsx` | the opt-in discovery card — five authored edges, nothing guessed (`src/content/toolRelationships.ts`) | `related-tools-ledger.test.ts` (+ `tests/smoke/related-tools.spec.ts` for visibility) |
| `shared/hooks/useImageFileInput.ts` + `shared/lib/pasteImage.ts` + `shared/lib/fileValidation.ts` | the intake door: pick, drop, paste, validate, reject in one sentence | `file-input-single-source.test.ts`, `paste-single-source.test.ts` |
| `shared/hooks/useClipboardCopy.ts` + `shared/lib/clipboard.ts` | the only hands on `navigator.clipboard`, answering in outcomes | `clipboard-single-source.test.ts` |
| `shared/hooks/useResettableSettings.ts` + `shared/ui/ResetSettingsButton.tsx` | what "reset to defaults" means and the word for it | `reset-single-source.test.ts` |
| `shared/hooks/useAnnounceStatus.ts` + `shared/hooks/useExportSingleFlight.ts` + `shared/lib/exportImage.ts` | which four sentences the live region may speak, and when they stop | `announce-ownership.test.ts` |
| `shared/lib/exportTypes.ts` + `shared/lib/fileTypes.ts` | which format a tool may claim, and the label that claim wears | `format-claim-sites.test.ts`, `terminology-single-source.test.ts` |
| `shared/model/modelAssets.ts` + `shared/model/modelGate.ts` + `shared/model/modelVault.ts` | every model's identity, measured size and host; that no byte moves before a consented request; where the bytes land | `model-consent-gate.test.ts`, `model-inventory.test.ts` (+ `tests/tools/storage-model.spec.ts` against the real vault and wire) |

A caption is not an owner's job — it is a contract on every control. PG-36
attached the app's 46 detached captions at their sites (31 files, no new
component, because nothing was there to share) and
`tests/tools/caption-association.spec.ts` now asks every route three questions
of the rendered accessibility tree: is a `<label>` attached to nothing, is a
control uncaptioned, is a named group unnamed. It is a default-state census; see
[testing.md](testing.md).

## Announcements

One app-shell live region (`shared/ui/StatusAnnouncer.tsx`, a `role="status"`
`aria-live="polite"` node) is the only thing that speaks to a screen reader.
Producers call `shared/lib/liveAnnouncer.ts#announce()`; the store alternates a
zero-width suffix so a repeated sentence still mutates the region.

Four sentences exist, and each has exactly one owner. A feature does not choose
among them and does not write its own:

| The route performs | Sentence | Owner |
| --- | --- | --- |
| work the page paints as busy (`animate-spin`) | `Processing...` | `shared/hooks/useAnnounceStatus(flag, …)`, called where the flag is painted |
| that work ending | `Processing complete.` | the same hook — it owns both edges of the flag |
| an export that takes time | `Exporting...` | `shared/hooks/useExportSingleFlight` — `tryBegin()` announces as it claims, and `end()` **withdraws** that sentence if nothing has replaced it |
| a file handed to the browser | `Download started: <filename>` | `shared/lib/exportImage.ts#downloadBlob` |

The store keeps only the newest message. It has no general `clear()`, and exactly
one narrow withdrawal — `retireIfCurrent(message)`, which silences the region only
while `message` is still the newest sentence. That asymmetry is the point: a start
sentence with no end is a live region stuck on `Processing...` (or `Exporting...`)
after the operation is provably over — which is what 16 of 23 driven routes did
before PG-23 (`reports/92`), and what four routes still did on a failed export
before PG-37 (`reports/115`). A withdrawal is not a fifth sentence: the failure
itself belongs to the assertive `role="alert"` banner, and the polite region owes
nothing more than stopping its promise.

Stopping is therefore a **verb the owner speaks**, not something a feature opts
into: `useAnnounceStatus` says the closer once the flag has stayed down for
600 ms, and a flag that rises again in that window cancels the closer instead of
starting a second `Processing...`. That coalescing is not decoration. A preview
flag toggles per slider nudge — measured at 12 value changes and **12 live-region
mutations** on one route (`reports/93`) — so adding the closer without collapsing
the burst would have doubled how often the app interrupts the user.

The boundary is the **verb**, not the feature. IN-08 opened as "five features
never call `useAnnounceStatus`"; measuring the built app instead of the imports
(`reports/88`) found that a tool can be loud about one verb and mute about the
next — `lowres-generator` announced the export start and swallowed the filename,
while `ico-converter` announced nothing at all across six downloads. So the rule
is "reach the owner that speaks your verb", and the way to fail it is to bypass
it: a hand-rolled `document.createElement("a")` download works and says nothing,
which is why seven of them were folded into `downloadBlob`. PG-23 is the same
lesson from the other side: IN-08 fixed *which* verbs speak and could not fix
*when* they stop, because stopping was not a sentence anyone owned.

Two corollaries the same measurement produced:

- **A busy sentence must match a real wait.** `svg-converter`'s export button
  shows the *conversion* flag and its own export is synchronous, so it takes
  `Processing...` from the preview and must **not** claim `Exporting...`.
- **One stage, one sentence.** Two `announce()` calls in the same task leave the
  region showing only the last, so the first is not heard. `pdf-converter`
  announced its export flag from the preview card; once the funnel said
  `Exporting...`, that line reported the same stage twice and masked itself, so
  it was removed rather than kept for symmetry.

Enforcement is layered by what each layer can see:
`tests/unit/announce-ownership.test.ts` refuses a new anchor, a feature with no
owner at all, an async export without the funnel, a fifth sentence, a feature that
copies the closer or withdraws a sentence itself, and a handler that releases the flight
before naming the file it delivered. `tests/tools/announce-coverage.spec.ts` drives the real
routes and reads the region, which is the only way to catch an owner that exists
but never fires — and the only way to see whether the region is left *on* a start
sentence, which no source read can tell you.

## Settings and their defaults

Fifteen parameter panels keep their tunables in one `DEFAULT_*_SETTINGS` object.
`shared/hooks/useResettableSettings.ts` is the only thing in the app that puts
those values back, and `shared/ui/ResetSettingsButton.tsx` the only thing that
says the word for it: `{ settings, setSettings, updateSetting, resetSettings,
isDirty }`. `updateSetting` is the single-key writer too — eight features had
their own copy of the same computed-key spread and its `as T` cast, which is now
in the owner once.

`isDirty` is load-bearing, not cosmetic. The live region has four sentences and
this phase refused a fifth, so the button's enabled state is the only feedback
saying "there was something to undo". That also fixes what the control means: a
panel that is already on its defaults cannot be reset, so the button cannot be a
lie.

The boundary is the **settings object**, not the panel. State that lives beside
it is untouched by a reset — a vision model's selected tier, face-blur's
per-face flags, background-remover's replacement image. Line-art is the one
panel where the view model wraps `onResetSettings`, because a quick mode lights
a chip that is not in the object and would otherwise keep claiming "Sketch" over
default values.

Two features own settings and deliberately have no such control, each for a
measured reason: `advanced-cropper` already renders a `Reset view` button in the
same card that restores **6 of the 15 keys** of its own settings object —
driven, Rotate `3→0` and Zoom `1.15→1` come back while Scale Multiplier `2.5` and
a toggled checkbox stay exactly where the user left them — so PG-27 fixed the
**word** rather than widening the behaviour: the control now says what it covers,
and a whole-object reset beside it would be a synonym for neither
(`reports/94` §4); `html-to-image` has one defaults object but its
thirteen settings fields live in sixteen separate `useState` calls across two
hooks, so there is no single setter to own.

A third panel is scoped rather than exempt. `bluearchive-logo` holds authored text
in two of its five fields, so PG-26 put only the three parameters in
`DEFAULT_BLUEARCHIVE_PARAM_SETTINGS` — the way back cannot delete what the user
typed, and `reset-single-source.test.ts` goes red if a future edit folds the text
in.

Enforcement is layered the same way the announce contract is:
`tests/unit/reset-single-source.test.ts` refuses a settings-owning feature with
no way back, a fourth hand-written `Reset` label, a `setSettings(DEFAULT_…)`
bypass and an owner that loses either half of its job.
`tests/tools/reset-defaults.spec.ts` drives the eleven panels that share its
table, plus `bluearchive-logo`'s scoped case, and reads each panel back, because
only the browser can see a control that exists, is enabled, and restores the
wrong things. The three panels that arrived after that table was written
(`image-compressor`, `image-resizer`, `image-adjust`) prove the same fact in
their own specs, so all **15** adopters are driven — twelve here, three there.

## Putting a value on the clipboard

`shared/lib/clipboard.ts` is the only file in the app that touches
`navigator.clipboard`, and `shared/hooks/useClipboardCopy.ts` the only thing any
feature uses it through. The lib returns an outcome — `copied`, `failed`,
`unavailable` — instead of throwing, because the eight pre-fold sites showed what
a thrown clipboard refusal becomes at the surface: two tools where the click
silently did nothing (an uncaught `NotAllowedError`), and one where the browser's
own exception text was printed to the user. The hook maps both failure outcomes
to one sentence each and hands it to the feature's existing error channel; the
copy control's own confirmation is `copiedKey`, named by the caller so a list of
copy buttons each confirms itself.

`resetMs` is the one deliberate knob: the confirmation window each tool arrived
with is preserved rather than averaged, because no measurement distinguishes
them (see `docs/terminology.md`).

Both layers are enforced: `tests/unit/clipboard-single-source.test.ts` refuses a
hand-written clipboard call, a hand-typed clipboard sentence, a private copy
timer and an owner that starts throwing again — and tests the outcome mapping
directly against a stubbed `navigator`, which is the platform boundary, not a
mock of the app's own logic. `tests/tools/clipboard-copy.spec.ts` drives real
refusals and real successes at the surface, because only the browser can show
that the artifact actually landed and that the alert says the one sentence.

## Taking a pasted image in

`shared/lib/pasteImage.ts` is the only file in the app that reads
`event.clipboardData`, and `useImageFileInput`'s opt-in `acceptPaste` is the only
place a `paste` listener is mounted. The lib answers two questions and nothing
else: which file did the user hand over, and was the page asking for text. The
file then goes down the same path a drop or a pick takes — same validator, same
size cap, same rejection sentence — because those are the intake's claims, not the
paste's, so the door adds no sentence of its own.

Two alternatives were refused rather than overlooked. `navigator.clipboard.read()`
turns "paste your image" into a permission prompt and needs a user gesture, so the
paste would not have been the same interaction as the drop. `clipboardData.items`
is a second shape for the same payload; the browser this repository measures
exposes the file on `clipboardData.files`, which is what a `drop` already carries,
so one reader serves both.

The door is open at 24 features (26 intake instances) and deliberately shut at
two intakes —
`background-remover`'s background layer and `meme-generator`'s extra image layer —
because the listener mounts once per enabled instance and a second door turns one
Ctrl+V into two uploads.

Both layers are enforced. `tests/unit/paste-single-source.test.ts` refuses a
hand-written paste handler, a second reader of the payload, a door that speaks its
own rejection sentence, and a feature that opts in twice or never; it also tests
the two predicates directly, including the pasted `text/plain` file, which the
reader hands on instead of filtering — rejecting it is the validator's job.
`tests/tools/paste-image.spec.ts` dispatches a real `ClipboardEvent` at each of the
24 doors and reads the event's own `defaultPrevented`, because a grep over 24 call
sites proves only the source text.

Three things only the browser layer can see. `document.activeElement` is the whole
signal for "the user was typing", so that arm is a contrast at one route — a paste
into the focused field is left alone, the same paste with nothing focused is taken
— since an arm measuring only the first half also passes on a page with no listener
at all. Leaving the tool is measured the same way, on a client-side trip home
rather than a reload, because only an unmount can show that the effect gave its
listener back. And the dispatch waits for the route's own hidden picker before
firing: `goto` resolves at "load", the lazily imported feature chunk mounts after
that, and a paste sent to a page whose intake has not mounted simply goes unread.

What no synthetic event carries is the system clipboard — the OS paste chain and
any permission prompt a real paste raises stay outside the suite. Everything after
the payload is read is the app's own path. (Census, refusals and the 8-mutant
battery: `reports/95`, **PG-06**; the write half is **PG-22**, `clipboard.ts`.)

## Choosing a colour

`shared/ui/ColorField.tsx` is the only file in `src` that renders
`input[type="color"]`, and it is the only thing that decides what an unparseable
colour value paints. The product's nineteen swatches were hand-written label-plus-input
pairs with **no** programmatic association of any kind — **0 of 19** had `htmlFor`, a
wrapping `label`, `aria-label` or `title`; **13** had an unattached sibling caption and
**3** had no caption at all — so Chromium named every one of them by its own value
(`- textbox: "#ffffff"`), which is a hexadecimal number where a sentence should be. The
owner exists for that name first and for the deduplication second.

Its API is census-derived, not designed: `label` + `useId` (**18** sites), `fallback`
(**4** declare a non-default; the rest take the `#000000` the browser already paints for
an invalid value, so the fallback is what the field already showed), `disabled` (**1**),
`hint` (**1**), and `children` (**2** — app-icon's swatch-plus-hex-box row keeps its own
arm, because a `w-full` swatch beside a `flex-1` text box is a different control). The
normaliser is exported because a *display* fact and a *state* fact must not be argued
about separately: `toColorInputValue` accepts `#rrggbb`, folds `rgb()/rgba()` to hex and
falls back for anything else, which is what let watermark's `getColorInputValue` be
**deleted** instead of re-exported — its four call sites became four props, and a swatch
can no longer disagree with the fallback it declares.

`thumbnail-creator`'s palette swatch is the single enumerated exemption, and the
guard's allow-list is exactly that one entry. It is exempt by measurement, not by
convenience: its caption heads a group whose first child is a preset grid, so the
label is already correct for the group — it is associated in place instead of being
handed invented copy.

Both layers are enforced. `tests/unit/color-field-single-source.test.ts` pins the census
with `toEqual` so a 20th raw input and an unargued second exemption both fail, counts the
sites per file so none can be deleted rather than migrated, re-verifies every site's
caption, state expression and write target, and refuses the retired `h-11` shape, a
feature-local `ColorField.tsx` and a pass-through wrapper. `tests/tools/shared-color-field.spec.ts`
proves what no grep can — that the name reaches the accessibility tree — across the four
shapes the census found: a swatch that must *disappear* (cropper's transparent
background), two swatches in one row, three captions that did not exist before, and
names surviving watermark's `<fieldset disabled>` → enabled transition.

Two things this phase opened rather than absorbed: the companion **hex text boxes**
(app-icon ×2, thumbnail ×1) still write their draft raw into state, which is a commit
rule for whoever holds the value and not another prop on the colour owner (**PG-28**); and
a `CreatorSelect` panel stays mounted while hidden (`opacity-0`, `pointer-events-none`).
PG-36 named the trigger by `aria-labelledby` over its caption *and* its value — the way a
native `<select>` under a caption is announced — so the panel's own option text is a second,
unclickable copy in the DOM: a value-only query (`getByRole("button", { name: "PNG" })`)
resolves to the closed option, not the trigger. Tests open it by caption
(`getByLabel("Format")`) and reach options inside `[role="listbox"]` (**PG-25**, re-measured
in `reports/112`). (Census, the corrected rendered counts and the deliberate
deltas: `reports/96`, **PG-21 + PG-24**.)

## Choosing an export card

`shared/ui/CreatorExportCardShell.tsx` owns the export card's **chrome** and
nothing else: the `rounded-xl border p-5 space-y-4` box, the `<h2>` heading, the
optional caption, and the metadata grid. All **27** `*ExportCard.tsx` components
compose it — the 24 the fold measured, plus the three (compressor, resizer,
adjust) that were born in the shell. Eight of the 24 used to re-author that same
box, heading, caption and grid inline, in two box paddings and two grid classes,
and nothing refused a ninth.

The API is census-derived and deliberately not wider than the census. `title`
defaults to `"Export"` and has exactly **1** user of the 27 — `html-to-image`,
which keeps its own wording through the prop rather than by hand-writing an
`<h2>`.
`description` has **26** users; the exception is `advanced-cropper`, which never
had a caption, and the fold did not invent one for it. `metadata` has **26** users
and the empty arm is load-bearing for the same reason. The two shapes that
disagreed were measured before anyone was given a prop to keep them: the 4-up
metadata grid was **4** cards declaring `grid-cols-2 md:grid-cols-4` against **20**
declaring 2-up **for the same four items**, and all 24 were already 2-up at 390 —
mobile never had four columns anywhere in the family, so four-up was a local shape
and not an intent. It folded, and the change is recorded as a delta (one extra
metadata row at desktop) instead of absorbed as a `columns` prop. The same reasoning
retired the flat `p-4` box on two cards. Wording itself is **HD-07**'s, so no card's
text was rewritten here.

Everything inside the card stays the card's: button rows, the asset-issue notice
(`html-to-image`, between the grid and the buttons — which is why `{children}` is
last), and `bluearchive-logo`'s format explainer grid. **The export *button* is not
owned**: 16 cards write `px-4 py-2 rounded-lg`, 5 write `px-4 py-2.5 rounded-lg`
in six distinct class strings, 3 write a full-width `px-6 py-3 rounded-xl`
semibold control, and two features gave up and extracted a local
`ExportButton`/`ActionButton`. That is **PG-29**.

Both layers are enforced. `tests/unit/export-card-single-source.test.ts` pins the
census with `toEqual` — 27 cards, one shell each, per-card caption/heading/metadata
expression, the measured prop adoption (1 / 26 / 26), and the retired shapes — and
its hand-roll detector is proven against the verbatim pre-fold chrome, because a
refusal that matches nothing is indistinguishable from a clean product.
`tests/tools/shared-export-card.spec.ts` holds the rendered table for the 24 routes
that were re-chromed by the fold, at 1280 and 390: box class, computed padding and
shadow, heading, caption or its
absence, the four cell captions, **track count read from the browser's own CSSOM**,
and the full button list. The three cards born in the shell are not in that table —
there was no before to compare them against; they are pinned by the source census and
driven by their own tool specs. It also carries a warning about sampling a route that
renders itself: `html-to-image` paints its built-in document unprompted, so its
`disabled={!capturedCanvas}` is only stable *after* that lands — read early, the
route states the opposite of the truth (**PG-25**).

(Measurement, the three recorded deltas and the guard design: `reports/97`, **PG-09**.)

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
