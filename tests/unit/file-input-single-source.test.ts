import { readFileSync, readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Stage 1 item 5 (IN-03), batch S2: four hand-rolled copies of the single-file
 * picker sequence are folded onto `src/shared/hooks/useImageFileInput.ts`.
 *
 * `reports/70` is the census. The short version: the hook already had 18
 * consumers, and `advanced-cropper` (1 site), `meme-generator` (2) and
 * `metadata-viewer` (1) re-implemented its exact body — validate, size-check,
 * clear error, set state, `readAsDataURL`, reset the input.
 *
 * What this ledger is really guarding is the two ways a fold like this goes
 * wrong in the opposite direction:
 *
 * - **A deliberate local decision gets flattened.** Three of these sites differ
 *   from the default on purpose: `metadata-viewer` must not use the MIME
 *   allow-list (EXIF has to reach TIFF/HEIC/AVIF), `meme-generator`'s layer
 *   upload has a 15 MB limit while everything else uses 20, and both meme
 *   pickers keep their own format-error sentence. Those survive as props, and
 *   arms 4-5 pin them, because a later "simplify" pass could delete each one
 *   with no test noticing the user-facing message or the accepted file types
 *   changed.
 * - **A narrowing that looks redundant gets lost.** `readFileAsDataUrl.ts:12`
 *   resolves `null` for a non-string result but passes an **empty string**
 *   through. Three sites depend on that empty string being falsy. Written as
 *   `src === null` instead of `src || null` / `if (!src)`, an empty read stops
 *   reporting as a failure and nothing else observes it. Arm 6 pins the falsy
 *   test at the two sites that have one *and* pins its absence at the site that
 *   never had it, so the asymmetry is not accidentally unified either way.
 *
 * ## What is deliberately NOT in the family
 *
 * Measured from source, not inherited from the prose — `reports/70 §4b`, `§5`
 * and then `reports/86 §3` for what item 2b left out on purpose:
 *
 * - `metadata-viewer/lib/metadataExtractor.ts:452` — `removeMetadata()` reads a
 *   File to redraw it to a canvas and return a **Blob**. An output path that
 *   happens to take a File, not a picker.
 * - `watermark-tool/hooks/useWatermarkEditor.ts`'s `handleBaseImages` loop —
 *   the multi-file base-image queue. It needs `multiple` and decides
 *   replace-vs-append by which picker was opened, so a single-image chooser
 *   cannot serve it. It keeps its own `isValidImage`/`isValidSize` pair, and arm
 *   3 now pins *which* function that pair lives in.
 * - `pdf-converter/hooks/usePdfConverter.ts` — not an image picker at all; it
 *   only shares the reset idiom (arm 8).
 *
 * ## What item 2b folded, and what that cost
 *
 * The two *partial* clones the batch above refused — background-remover's
 * replacement background (validated type, skipped size) and watermark's layer
 * read (validated nothing, no `onerror`, no reset) — are in the family now. That
 * was a deliberate reversal, not an oversight: `reports/85 §6` measured the
 * delta at the browser surface and `§7` classified it **class A** (the clone's
 * extra acceptance was a missing check, not a different product), which is the
 * condition batch S2 said had to be met before these could move.
 *
 * So this batch *does* change what the app rejects, and the reason batch C3 gave
 * ("a migration that also changes what the app rejects is not a migration") is
 * honoured by treating those two rejections as their own finding with their own
 * evidence rather than as a side effect: `tests/tools/format-matrix.spec.ts`
 * asserts each one next to a control on the same page, and arms 9-11 pin the
 * contract they now share.
 *
 * ## Why the copy change is allowed
 *
 * The two too-large sentences in `useMemeEditor.ts` are the only ones in the
 * product that prefix the noun. Counted before editing, there were five
 * hard-coded feature sentences: three carried the canonical text verbatim and
 * two were meme-generator's. No test pinned either variant. So the shared
 * message wins and arm 5 asserts the deletion, rather than a `tooLargeMessage`
 * prop being invented to preserve one file's wording.
 *
 * Behaviour lives at the app surface, so the reset and the error text are also
 * driven in the browser (`tests/tools/invalid-file.spec.ts` and the two route
 * specs added with this batch).
 */

const ROOT = join(__dirname, "..", "..");

const sourceFiles = (dir: string): string[] => {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...sourceFiles(p));
    else if (/\.tsx?$/.test(entry.name)) out.push(p);
  }
  return out;
};

// Windows separators and CRLF are a measurement hazard, not a portability
// nicety: a `toEqual` over raw paths fails only on the author's other platform,
// and a needle ending at a line boundary silently misses on CRLF source.
const ALL = sourceFiles(join(ROOT, "src")).map((file) => ({
  rel: relative(ROOT, file).split(sep).join("/"),
  text: readFileSync(file, "utf8").replace(/\r\n/g, "\n"),
}));

const read = (rel: string): string => {
  const found = ALL.find((f) => f.rel === rel);
  if (!found) throw new Error(`no such source file: ${rel}`);
  return found.text;
};
const containing = (needle: string): string[] =>
  ALL.filter((f) => f.text.includes(needle)).map((f) => f.rel);

const CROPPER = "src/features/advanced-cropper/hooks/useAdvancedCropper.ts";
const MEME = "src/features/meme-generator/hooks/useMemeEditor.ts";
const METADATA = "src/features/metadata-viewer/hooks/useMetadataViewer.ts";
const HOOK = "src/shared/hooks/useImageFileInput.ts";
const FILE_VALIDATION = "src/shared/lib/fileValidation.ts";
const FOLD = [CROPPER, MEME, METADATA];

// Item 2b: the two partial clones, and the two files that own what they used to
// do by hand.
const BGREMOVER = "src/features/background-remover/hooks/useBackgroundRemover.ts";
const WATERMARK = "src/features/watermark-tool/hooks/useWatermarkEditor.ts";
const WM_PAGE = "src/features/watermark-tool/WatermarkToolPage.tsx";
const SHARED_READER = "src/shared/lib/readFileAsDataUrl.ts";
const GEN2 = [BGREMOVER, WATERMARK];

/**
 * Occurrence count. Membership in a `containing()` list cannot express "this file
 * went from two hand-rolled reads to one", and item 2b is exactly that change.
 */
const count = (text: string, needle: string): number =>
  text.split(needle).length - 1;

describe("file-input fold: what may still read a File by hand", () => {
  it("the walk sees the whole of src, so a broken glob cannot pass by finding nothing", () => {
    expect(ALL.length).toBeGreaterThan(400);
    expect(ALL.filter((f) => f.rel.includes("features/")).length).toBeGreaterThan(100);
    // Every needle below is matched against a normalised read of a real file;
    // if `read` silently fell back to an empty string, all arms would pass.
    expect(read(HOOK)).toContain("export default function useImageFileInput");
  });

  it("raw FileReader lives only in the shared reader and the recorded exclusions", () => {
    // `reports/70 §4b`: 8 call sites before, 4 after, and the three that left
    // this list are the four clones this batch folded. The converter wave's
    // GIF maker joins the exclusions for the recorded reason: its appending
    // multi-file queue is the same shape as the collage maker's, which the
    // single-file shared reader cannot serve.
    expect(
      containing("new FileReader()").sort(),
      "FileReader is a shared-lib primitive or a recorded non-picker",
    ).toEqual(
      [
        "src/features/collage-maker/hooks/useCollageMaker.ts",
        "src/features/gif-maker/hooks/useGifMaker.ts",
        "src/features/metadata-viewer/lib/metadataExtractor.ts",
        "src/features/watermark-tool/hooks/useWatermarkEditor.ts",
        "src/shared/lib/readFileAsDataUrl.ts",
      ].sort(),
    );

    // That list is a *file* census, so item 2b passes through it unchanged: the
    // watermark hook went from two hand-rolled reads to one and still appears.
    // Count is the only arm that sees a fold of that shape.
    expect(
      count(read(WATERMARK), "new FileReader()"),
      "only the multi-file queue still reads by hand (`reports/86 §2`)",
    ).toBe(1);
    expect(
      count(read(BGREMOVER), "new FileReader()"),
      "background-remover read through `readFileAsDataUrl`, never a raw reader"
    ).toBe(0);
  });

  it("the only hand-rolled validation left is the multi-file queue's", () => {
    // The needle is the *call* form with the negation, and scope is all of `src`
    // — narrowing to `src/features` would be the silent hole the range census
    // was widened for. What it means that `fileValidation.ts` still appears:
    // that is `validateImageFiles()` calling its own predicate per file, which
    // is validation, not a picker.
    const callers = containing("!isValidImage(file)").sort();
    const inFeatures = callers.filter((c) => !c.startsWith("src/shared/"));
    const inShared = callers.filter((c) => c.startsWith("src/shared/"));

    expect(callers.length, "the call form must not be vacuous").toBeGreaterThan(1);
    // Two files were on this list before item 2b. Background-remover's entry was
    // a picker with no size check; the watermark entry survives because
    // `handleBaseImages` is the queue, not a picker.
    expect(
      inFeatures,
      "no fresh hand-rolled picker may join this list silently",
    ).toEqual([WATERMARK]);
    expect(inShared, "shared validation calls its own predicate; nothing else does").toEqual(
      [FILE_VALIDATION],
    );

    const queue = read(WATERMARK);
    const validation = queue.indexOf("!isValidImage(file)");
    expect(
      validation,
      "and that check sits inside the multi-file queue, not back on the layer path",
    ).toBeGreaterThan(queue.indexOf("const handleBaseImages = ("));
    expect(
      validation,
      "the queue checks size too, which is the pair the clone lacked",
    ).toBeLessThan(queue.indexOf("!isValidSize(file, 20)"));
  });

  it("the folded files import the shared hook and keep no private copy", () => {
    for (const f of FOLD) {
      const text = read(f);
      expect(text, `${f} uses the shared picker`).toContain(
        'from "../../../shared/hooks/useImageFileInput.js"',
      );
      expect(text, `${f} keeps no FileReader`).not.toContain("new FileReader(");
      expect(text, `${f} keeps no size check`).not.toContain("isValidSize(");
    }
  });

  it("the too-large sentence has one owner and the invented variants are gone", () => {
    // IN-11 moved the sentence out of the hook and into the file-contract
    // module, so the limit is interpolated by one builder and no call site
    // hard-codes it any more. Watermark's hand-written multi-file loop used to
    // be the one remaining copy; it now calls the same builder.
    expect(read(FILE_VALIDATION)).toContain(
      "Image is too large. Please use an image under ${maxSizeMB} MB.",
    );
    expect(read(HOOK)).toContain("fileTooLargeMessage(maxSizeMB)");
    expect(
      containing("Image is too large. Please use an image under 20MB."),
      "no site still hard-codes the limit",
    ).toEqual([]);
    expect(containing("Template image is too large")).toEqual([]);
    expect(containing("Layer image is too large")).toEqual([]);
  });

  it("each deliberate local decision survives as a prop, not as a re-implementation", () => {
    const meme = read(MEME);
    expect(meme, "layer uploads keep their 15 MB limit").toContain("maxSizeMB: 15");
    expect(meme).toContain(
      'invalidMessage: "Please select a valid image file for the template.",',
    );
    expect(meme).toContain(
      'invalidMessage: "Please select a valid image file for the layer.",',
    );

    const metadata = read(METADATA);
    expect(
      metadata,
      "EXIF must keep accepting what the MIME allow-list rejects",
    ).toContain('validate: (file) => file.type.startsWith("image/"),');
    expect(
      metadata,
      "IN-11: its sentence was the canonical one, so it is inherited, not re-typed",
    ).not.toContain("invalidMessage");
  });

  it("the empty-data-URL asymmetry is pinned on both sides", () => {
    const cropper = read(CROPPER);
    expect(cropper, "cropper: empty read must clear imageSrc, not store \"\"").toContain(
      "setImageSrc(src || null)",
    );

    const metadata = read(METADATA);
    expect(metadata, "metadata: same reason").toContain("setImageSrc(src || null)");

    const meme = read(MEME);
    expect(meme, "template: falsy test reports an empty read as a failure").toContain(
      "if (!src) {",
    );
    expect(
      meme,
      "layer: this site never collapsed an empty read, so do not unify it now",
    ).toContain("createImageLayer(src, file.name)");
    expect(meme.match(/if \(!src\) \{/g) ?? []).toHaveLength(1);
  });

  it("the input reset is owned by the hook, not re-added at the call site", () => {
    for (const f of [...FOLD, ...GEN2]) {
      const text = read(f);
      expect(text, `${f} does not reset the input element itself`).not.toContain(
        'event.target.value = ""',
      );
      expect(text, `${f} does not reset through a ref either`).not.toContain(
        '.current.value = ""',
      );
    }
    // The files that legitimately still reset by hand are the ones outside this
    // family: `pdf-converter` is a recorded non-clone (`reports/70 §4b`/`§5`) and
    // `WatermarkToolPage` owns the **multi-file** pickers the single-file hook
    // cannot serve (they need `multiple`, and the queue replaces or appends by
    // intent — `reports/72`). `useImageResizer` joined that second group in EX-02:
    // its picker appends to a batch queue the same way the watermark queue does,
    // so the shared hook still has no shape for it. `useCollageMaker` belongs to
    // the same group for the same reason — an appending multi-image queue.
    // The converter wave added four more members of the same outside family:
    // `usePdfToImage` and `useVideoFrameExtractor` pick non-image files the
    // image hook cannot validate, `useHeicToJpg` picks a format the image
    // allow-list rejects, and `useGifMaker` resets its appending multi-frame
    // queue picker (its paste door does go through the shared hook).
    // background-remover's entry
    // was item 2b's clone and is gone. If any remaining entry drops off, this
    // list is stale rather than the behaviour.
    expect(containing('event.target.value = ""').sort()).toEqual([
      "src/features/collage-maker/hooks/useCollageMaker.ts",
      "src/features/gif-maker/hooks/useGifMaker.ts",
      "src/features/heic-to-jpg/hooks/useHeicToJpg.ts",
      "src/features/image-resizer/hooks/useImageResizer.ts",
      "src/features/pdf-converter/hooks/usePdfConverter.ts",
      "src/features/pdf-to-image/hooks/usePdfToImage.ts",
      "src/features/video-frame-extractor/hooks/useVideoFrameExtractor.ts",
      WM_PAGE,
      HOOK,
    ].sort());

    // The list is per-*file*, and that is exactly where a duplicated reset hides:
    // adding `event.target.value = ""` back to the watermark layer `onChange`
    // leaves the file in the census and nothing notices. Two resets belong to the
    // two multi-file pickers; a third is the layer input re-claiming its reset.
    expect(
      count(read(WM_PAGE), 'event.target.value = ""'),
      "base-images and append-images only",
    ).toBe(2);
  });

  it("the cropper keeps the filename-before-read order the hook exists to support", () => {
    // The clone set `imageFilename` synchronously after validation and before
    // the read. That is precisely `onFileAccepted`; folding it into `onImage`
    // would delay the name by a whole async read and leave the header empty.
    const cropper = read(CROPPER);
    const accepted = cropper.indexOf("onFileAccepted: (file) => setImageFilename(file.name)");
    const imaged = cropper.indexOf("onImage: (_file, src) => setImageSrc(src || null)");
    expect(accepted, "filename is set in onFileAccepted").toBeGreaterThan(-1);
    expect(imaged, "src is set in onImage").toBeGreaterThan(accepted);
  });

  it("no feature outside the shared reader resolves a File to a data URL", () => {
    // The strongest claim item 2b earns: after this batch, `readFileAsDataUrl`
    // has exactly one caller in the product. A reintroduced picker does not need
    // to say `new FileReader` to escape arm 2 — this one catches the polite
    // version of the same duplication.
    expect(
      containing("readFileAsDataUrl(").sort(),
      "the reader is the hook's private business",
    ).toEqual([HOOK, SHARED_READER].sort());
  });

  it("background-remover runs two shared pickers and keeps only its sentence", () => {
    const text = read(BGREMOVER);
    expect(
      count(text, "useImageFileInput({"),
      "main image + replacement background, both from the shared hook",
    ).toBe(2);

    // The replacement picker's own option block, sliced out so a claim about it
    // cannot be satisfied by the main picker beside it. Located by what the block
    // *does*: an earlier draft found it with `indexOf("const backgroundFileInput
    // = useImageFileInput({")`, and the battery's inert control — renaming that
    // local, zero behaviour — turned this arm red. An arm that dies when a
    // variable changes its name is asserting its own identifier, not the product.
    const body = text.indexOf("setBackgroundFilename(file.name)");
    expect(body, "the replacement block is really there to be talked about").toBeGreaterThan(-1);
    const start = text.lastIndexOf("useImageFileInput({", body);
    const props = text.slice(start, text.indexOf("});", body));
    expect(props, "and it is the hook's option bag, not a stray callback").toContain(
      "useImageFileInput({",
    );

    // Arm 7's rule in the other direction: this message is the one thing the
    // clone chose deliberately, so it has to arrive as a prop and not be
    // re-typed inside a callback.
    expect(
      props,
      "its sentence survives as `invalidMessage`, wherever the formatter puts it"
    ).toMatch(
      /invalidMessage:\s*"Please select a valid image file for the replacement background\.",/
    );
    expect(props, "and it does not re-check the size bound locally").not.toContain(
      "isValidSize(",
    );

    // The clone named the file *after* the read resolved, so a failed read left
    // the previous background's name on screen. `onFileAccepted` is the hook's
    // answer for pickers that want the name immediately — the cropper's ledger arm
    // above exists to protect that — and taking it here would have been an
    // unmeasured improvement smuggled into a mechanical fold.
    //
    // Honest layer: this one is source-only. `readFileAsDataUrl` resolves for any
    // File, so no reachable input makes the two orderings differ on screen; the
    // browser leg cannot kill this mutation and is not claimed to.
    expect(props, "name travels with the read result").toContain(
      "setBackgroundFilename(file.name)"
    );
    expect(props, "not one step earlier").not.toContain("onFileAccepted");
  });

  it("the watermark layer picker takes the shared defaults, because nothing local was deliberate", () => {
    const text = read(WATERMARK);
    expect(
      count(text, "useImageFileInput({"),
      "the layer input is a second consumer in this file, not a rewrite of the queue",
    ).toBe(1);
    // `reports/85 §6`: the clone's permissiveness was a missing check, not a
    // chosen policy. Pinning the *absence* of an override is what keeps a later
    // "make layers accept anything again" patch from riding in as a config tweak.
    expect(text, "no `validate` override").not.toMatch(/validate:\s*\(/);
    expect(text, "no `invalidMessage` override").not.toContain("invalidMessage");
    expect(text, "no `maxSizeMB` override").not.toMatch(/maxSizeMB:/);

    // The behaviour the clone existed to provide still happens, in the same order.
    const created = text.indexOf("const nextLayer = createImageLayer(src);");
    expect(created, "a layer is built from the read result").toBeGreaterThan(-1);
    expect(
      text.indexOf("setSelectedLayerId(nextLayer.id)"),
      "and the new layer becomes the selected one"
    ).toBeGreaterThan(created);
  });
});
