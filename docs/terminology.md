# Canonical terminology

Stage 1 item 9 (IN-11, HD-07). One word per action, one spelling per claim.

This file is the **artefact**; the enforcement is
`tests/unit/terminology-single-source.test.ts`, and the measurements behind every
row are `reports/81` (census) and `reports/82` (application). Nothing here is a
style preference: each rule names the count that produced it, and each deliberate
difference names the reason it survives.

## How the census was taken

`src` was walked with the TypeScript compiler API (545 files), not with a
keyword list, so JSX text, `aria-label`/`placeholder`/`title`/`alt`/`label`
props and string literals *rendered as element text* are visible, while
comments, CSS values, object properties and call arguments are not. That
position rule matters: the first draft treated "any string inside a `<button>`"
as vocabulary, and it reported `Header.tsx`'s `left: "2px"` as a size label —
a census that can be satisfied by a style value cannot police wording.

Measured at `HEAD` (`a140a46`) with the final extractor: **1,728 visible nodes
across 545 files, 120 of them on a button**, 185 on a labelled attribute. After
this phase: **1,720 / 120 / 178** — the node count fell by exactly the eight
hand-typed dropzone sentences the owners replaced, and the button surface did
not move, because no button was added or removed. `reports/81` is the census,
`reports/82` is the application and the evidence.

**Filter limits, stated.** Prose-shaped literals are capped at 60 characters, so
`useBackgroundRemover.ts:151` (64) is invisible to the walk: the ledger counts
**two** qualified rejection sentences where the tree holds **three**. The third
is pinned by reading that file's source directly
(`file-input-single-source.test.ts`), not by pretending the census saw it. Raising
the cap instead would pull hand-written copy from the SEO/OG generators into the
same set and make every "no other site types this sentence" arm mean less.

## The vocabulary

| Action | Canonical | Measured before | Where it lives |
| --- | --- | --- | --- |
| Give the app a file | *dropzone*: `Click to upload or drag and drop` | **13 sites typed it** — 10 bare (6 as a `title` prop, 4 as body text) and 3 wrapped in a sentence | `DROPZONE_TITLE`, `DROPZONE_CLICK_HINT` |
| Say what a dropzone accepts | `PNG, JPG, WebP supported (max 20 MB)` | 8 hand-typed copies; 7 spelled the format `WEBP`, every one welded the cap into the string (`max 20MB`) | `uploadFormatsHint()` |
| Reject a file that is not an image | `Please select a valid image file.` | **5 spellings in 2 different contents** — `(PNG, JPG, or WEBP)` ×2, `(JPEG, PNG, WebP, GIF, BMP, or SVG)` ×4, no list ×2, plus two noun-qualified | `INVALID_IMAGE_MESSAGE` |
| Reject a file over the cap | `Image is too large. Please use an image under <N> MB.` | one template with `<N>MB`, one hand-copied at a call site | `fileTooLargeMessage()` |
| Name a batch rejection | `<file>: Invalid image format. Only <list> are allowed.` | the list hand-typed with `and`, so it could drift from the allow-list | `ACCEPTED_IMAGE_FORMATS`, derived from `VALID_IMAGE_MIME_TYPES` |
| Write a file to the device | `Download <ARTIFACT>` | 12 buttons said `Download …`, **3 said `Export …`** for the same `downloadCanvas`/`downloadBlob` call | watermark header, batch panel, page CTA |
| Put a value on the clipboard | `Copy <ARTIFACT>` | already consistent (7 wordings) | unchanged |
| Say a copy was refused | `Clipboard access failed. Please try again.` | **6 authored sentences across 8 sites, and 2 sites that said nothing** — `/image-to-ascii` and `/image-to-ansi-art` awaited the write with no catch, so a denial was an uncaught `NotAllowedError` behind a still button; `/bluearchive-logo` had a sentence but preferred `copyError.message`, so the user read the browser's word `denied`; OCR's one sentence named the wrong artifact for Copy JSON | `CLIPBOARD_COPY_FAILED_MESSAGE` |
| Say this browser has no clipboard at all | `Clipboard access is not available in this browser.` | 2 spellings (`Clipboard is not available…`, `Clipboard image export is not available…`) and 6 sites with neither this nor the sentence above | `CLIPBOARD_UNAVAILABLE_MESSAGE` |
| Name the area that holds those | `Export` | shell default was `Export / Download` (16 pages), OCR overrode it to `Copy / Export / Download`, cropper hand-wrote `Export / Download` | `CreatorExportCardShell` default |
| Put more items in the queue | `Add <object>`, sentence case | `Add Images` ×1 vs `Add images` ×1 — one action, two casings | `PdfResultToolbar` |
| Take one item out | `Remove` / `Remove <object>` | 12× `Replace`, 2× `Remove` + 3 qualified names: already one word | unchanged |
| Return to defaults | `Reset` | 3× `Reset`, no competitor | unchanged |
| Empty a selection | `Clear` / `Clear <object>` | `Clear`, `Clear selections`, `Clear all` — one verb, the object named where the screen needs it | unchanged |
| Work is happening | `<Verb>ing...` with three ASCII dots | 43 nodes wrote `...`, **4 wrote `U+2026 …`** | ico, svg, app-icon, ico preview |
| A size pair | `<w> x <h>`, unit after the pair with a space | `x` ×6, `×` ×2, and one `Output: 1280 x 720px` where the unit hung off the second number | thumbnail card |

## Two joins, on purpose

`joinFormatChoice()` writes a **choice** (`PNG, JPG, or WebP`) and is used where
the user has to pick one — the batch rejection. `uploadFormatsHint()` writes a
**list** (`PNG, JPG, WebP`) and is used where the sentence states what is
supported, not what to choose. All 8 pre-fold sites wrote the list with commas
and no conjunction, so the fold keeps that and the ledger pins both shapes
(`terminology-single-source.test.ts`, "a format list is joined one way").

## Deliberate differences — written down with the reason

- **`Exporting...` stays** in `useExportSingleFlight`. A button says
  `Download`, the announcement says `Exporting...`, and `exportImage.ts` then
  announces `Download started: <file>`. That is two stages of one operation
  (produce it, then deliver it), not two names for one thing. It is also what
  `tests/unit/a11y-floor.test.ts:36` observes as an ordered pair.
- **Meme's two qualified sentences stay** (`... for the template.`,
  `... for the layer.`). They name a different object on the same screen, and
  the fold's own ledger (`file-input-single-source.test.ts`) pins them as
  deliberate props, not drift.
- **Background removal says `... for the replacement background.`** It is the
  second image on the page; naming the object is the difference between a
  usable error and a guess. It now extends the canonical sentence rather than
  replacing it.
- **`Delete` in the history panel is not renamed to `Remove`.** It destroys a
  stored record, not the image on screen; the panel's `Clear all` empties the
  whole list. Both objects differ from every `Remove` site.
- **Low-resolution advertises the validator's full set, most tools advertise
  three formats.** The lists are data passed to the same builder now; they were
  not unified into one claim, because the claim's *truth* is a separate
  question (below).

## What this phase refused to do

- **No global case normalisation.** Multi-word button labels split 19 title-case
  / 18 sentence-case / 16 format-token (`Download TXT`, `Copy PNG`). Only one
  pair actually collided on the same action (`Add Images` / `Add images`), so
  only that one was fixed. Flipping 37 other labels is a redesign of the app's
  voice with no measured defect behind it.
- **No dimension-separator war.** `×` survives in the two ICO size chips, ` x `
  is canonical everywhere a pair is read as prose (`1440 x 900`) because that is
  what the shared `NumberField` readout and `html-to-image`'s metadata rows
  already emit and what ~15 test assertions address. Changing either side would
  be cosmetic.
- **No new prop, no new component.** `invalidMessage` already existed; this
  phase deleted four uses of it rather than adding a knob to keep them.
- **No broadened promise without runtime proof.** Nothing here widened a format
  list; what changed is that the two lists wider than the trio are now measured
  at their own routes. See the measured section below.
- **No fifth announced sentence.** The clipboard owner reports a refusal through
  the tool's own `role="alert"` banner, which already exists on every adopting
  page. The announcer has exactly four sentences (PG-23) and a copy refusal is
  not a job finishing; adding one there was refused, not forgotten.
- **No unified confirmation window.** The owner defaults to 1500 ms and four
  adopters still override it — three at 1800 (`ocr-reader`, `metadata-viewer`,
  `bluearchive-logo`) and one at 1400 (`image-to-ascii`) — which is exactly the
  spread they arrived with. Nothing distinguishes those numbers at the surface
  and no test pinned any of them, so folding them into one constant would be a
  behaviour change this phase did not measure. The knob stays explicit at those
  sites rather than pretending the spread is gone.
- **No sentence for the paste door.** The 24 intakes that now take a pasted image
  still say `Click to upload or drag and drop` / `PNG, JPG, WebP supported (max 20
  MB)`, not "or paste". Three measured reasons: `DROPZONE_TITLE` is shared with
  `pdf-converter`, a page with no paste door, so widening the constant would make
  it lie there; that exact sentence is addressed by 3 browser assertions and 4 unit
  pins, and the format half of it is the promise `reports/85`/`reports/87` proved
  format by format, not gesture by gesture; and forking the sentence per route
  would put a second paste promise in the app, which is what
  `paste-single-source.test.ts` refuses at the source instead of in the copy —
  `pasteImage.ts` exports no message at all.

## `Download` has three objects, and they are not three names for one thing

The table above canonicalised `Download <ARTIFACT>` for *write a file the app
made to the device*. The model lifecycle (roadmap 04 §2) added two more uses of
the same verb, and they were not folded into it — the census rule is one word per
**action**, and these are different actions that happen to share a browser
 affordance.

| Sense | What the click does | Label | Why it keeps the word |
| --- | --- | --- | --- |
| **Deliver an artifact** | writes a file the tab already produced | `Download <ARTIFACT>` | canonical, above |
| **Consent to a byte** | starts a third-party fetch of a model the app does not ship | `Download` in the consent dialog | it is the same user-visible outcome (the file appears on the device) with a network request and a Cancel in front of it; `reports/128` |
| **Re-fetch a stored model** | same fetch, from the surface that reports what is stored | `Download <bytes>` on `/storage-model` | DEC-Q4-1 needs identity + size + an explicit Download before a byte moves; on that page the row states the identity and the button states the size, so a dialog repeating both would only train the dismissal. This is the sense whose label **must** carry the transfer's bytes, not the row's — the button is the consent (`reports/129` §1) |

The third sense is also why `Remove` on `/storage-model` was not renamed to
`Delete`, even though the history panel's `Delete` is deliberately not renamed to
`Remove` (above). The two actions differ by exactly the thing that panel cannot
do: deleting a history record destroys it, while `Remove` here takes CimaGen's
copy out of the vault and the same row then offers to put it back. `Remove` is the
canonical "take one item out", and the redownload button next to it is the proof
that nothing was destroyed.

## The format sentence, measured

IN-11's census left this open and refused to close it on wording. It is now
settled at the browser surface: `reports/85` proved six formats through
`/color-palette-extractor`, `reports/87` proved them through `/lowres-generator`
and five of the seven names through `/metadata-viewer`.

**The twelve dropzone sentences are not all making the same promise, and the
difference is the reason none of them was widened.** Three kinds of claim wear
the words "supported":

| Kind | What it asserts | Who owns it | Sites | Proof |
| --- | --- | --- | --- | --- |
| **Product support** | this tool decodes, processes and exports this format | `uploadFormatsHint(list)` | 10 × `PNG, JPG, WebP` · 1 × six formats (`lowres-generator`) | per-route browser matrix; the six-format site is proved **at its own route**, not borrowed |
| **Acceptance** | the validator lets this file through the picker | `ACCEPTED_IMAGE_FORMATS`, derived from `VALID_IMAGE_MIME_TYPES` | 1 (`validateImageFiles`, live only in `pdf-converter`'s batch rejection) | true by construction: the list *is* the predicate's allow-list, and `terminology-single-source.test.ts` pins the derivation |
| **Container reach** | this feature reads a file the shared allow-list rejects | `METADATA_IMAGE_FORMATS` + `METADATA_IMAGE_ACCEPT_ATTRIBUTE` | 1 (`metadata-viewer`) | 5 of 7 names proved; **HEIC and AVIF are unmeasured** — see below |

So the ten three-format sentences and the one six-format sentence are not a
contradiction in one claim: the trio is an under-promise about product support,
the six-name line is the validator's boundary quoted as support, and only the
measurement decides whether those are the same statement for a given route.
After `reports/87` they are for `lowres-generator`, where all six pass decode →
degrade → readable canvas → export. The other ten keep the trio, because a
format that renders at one tool does not owe its promise to any other: each
widening still needs its own per-tool claim, and `§9` forbids reading one off a
MIME list.

### What measurement refused

- **HEIC and AVIF stay unmeasured.** Naming them is what the *picker* offers
  (`.heic,.heif,.avif` in that page's `accept`), and `exifr` parses those
  containers, but this repo can neither commit nor synthesise one: a HEIC needs
  an HEVC coder and an AVIF an AV1 coder, so a hand-built box would only prove
  that a file written to match a specification parses as itself. The names stay
  in the sentence — deleting a claim because it could not be tested would be an
  unmeasured change of the same kind that adding one would be — and they are
  recorded here as **not runtime-proved**, so no later phase reads the row as
  six-of-seven or seven-of-seven.
- **TIFF is proved, and the proof is narrower than the sentence.** The
  hand-encoded `probe.tiff` yields 24 fields with `Make`/`Model` read back by
  name from the exported JSON, so the tool's actual job works on a container the
  shared allow-list rejects. Its *preview* does not: Chromium has no TIFF image
  decoder, `naturalWidth` is `0`, and nothing on the page says so. Recorded as
  **EV-147**, not fixed here — the fix is a preview state, not a wording change.
- **One format, two spellings, deliberately.** `BASIC_IMAGE_FORMATS` says `JPG`
  and the derived `ACCEPTED_IMAGE_FORMATS` says `JPEG`. They are not on any
  single page together — the six-name list appears as a hint on
  `lowres-generator` and as a batch rejection in `pdf-converter`, the trio
  everywhere else — so unifying them would change ten visible sentences for a
  distinction no user can see on one screen, which is the same call
  `exportTypes.ts:25` records for the export labels ("consolidation must not
  change visible text"). Written down instead of renamed: `JPG` is
  file-extension spelling for a choice the user makes, `JPEG` is the MIME-derived
  name of the same format in a list generated from the allow-list.
