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
- **No broadened promise without runtime proof.** See the open item below.

## Open item this census created

`getImageAcceptAttribute()` publishes seven MIME types (`jpeg, jpg, png, webp,
gif, bmp, svg+xml`) to the OS picker and `isValidImage()` accepts all seven, yet
**ten** user-facing sentences advertise three formats (`uploadFormatsHint()` ×7
plus `DROPZONE_CLICK_HINT` ×3), **one** advertises six (`lowres-generator`, the
validator's own list) and **one** advertises seven (`metadata-viewer`, whose
picker is deliberately wider than the image allow-list because EXIF has to reach
TIFF/HEIC/AVIF). Both cannot be right. Aligning them is **not** a wording change:
making the dropzone claim `JPEG, PNG, WebP, GIF, BMP, or SVG` promises that a GIF
or an SVG renders, and no fixture, test or screenshot in this repo has ever
uploaded a GIF/BMP/SVG through a tool. So the claims are now spelled canonically
and their *content* is untouched. Proving it needs per-format fixtures driven at
the browser surface first — recorded as a follow-up, not silently assumed.
