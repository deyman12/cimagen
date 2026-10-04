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
 * Measured from source, not inherited from the prose — `reports/70 §4b` and `§5`:
 *
 * - `metadata-viewer/lib/metadataExtractor.ts:452` — `removeMetadata()` reads a
 *   File to redraw it to a canvas and return a **Blob**. An output path that
 *   happens to take a File, not a picker.
 * - `watermark-tool/hooks/useWatermarkEditor.ts:229` and its loop at `:214` —
 *   the multi-file base-image queue, which is a different problem (`§5`).
 * - `background-remover/hooks/useBackgroundRemover.ts:150` — the replacement
 *   background picker. It is a *partial* clone: it validates type and skips
 *   size entirely. Folding it would newly reject a >20 MB background, which is
 *   a behaviour change this mechanical batch refuses (arm 2 keeps it visible).
 * - `watermark-tool`'s layer-image read at `:262` — validates nothing at all, so
 *   folding it would newly reject non-images. Same refusal, same reason.
 *
 * Both of those last two are recorded as their own defect item rather than
 * smuggled in here, for the reason batch C3 stated about `|| 0.5`: a migration
 * that also changes what the app rejects is not a migration.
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

describe("file-input fold: what may still read a File by hand", () => {
  it("the walk sees the whole of src, so a broken glob cannot pass by finding nothing", () => {
    expect(ALL.length).toBeGreaterThan(400);
    expect(ALL.filter((f) => f.rel.includes("features/")).length).toBeGreaterThan(100);
    // Every needle below is matched against a normalised read of a real file;
    // if `read` silently fell back to an empty string, all arms would pass.
    expect(read(HOOK)).toContain("export default function useImageFileInput");
  });

  it("raw FileReader lives only in the shared reader and the two recorded exclusions", () => {
    // `reports/70 §4b`: 8 call sites before, 4 after, and the three that left
    // this list are the four clones this batch folded.
    expect(
      containing("new FileReader()").sort(),
      "FileReader is a shared-lib primitive or a recorded non-picker",
    ).toEqual(
      [
        "src/features/metadata-viewer/lib/metadataExtractor.ts",
        "src/features/watermark-tool/hooks/useWatermarkEditor.ts",
        "src/shared/lib/readFileAsDataUrl.ts",
      ].sort(),
    );
  });

  it("direct isValidImage callers are only the two recorded behaviour gaps", () => {
    // The needle is the *call* form with the negation, and scope is all of `src`
    // — narrowing to `src/features` would be the silent hole the range census
    // was widened for. What it means that `fileValidation.ts` still appears:
    // that is `validateImageFiles()` calling its own predicate per file, which
    // is validation, not a picker.
    const callers = containing("!isValidImage(file)").sort();
    const inFeatures = callers.filter((c) => !c.startsWith("src/shared/"));
    const inShared = callers.filter((c) => c.startsWith("src/shared/"));

    expect(callers.length, "the call form must not be vacuous").toBeGreaterThan(1);
    expect(
      inFeatures,
      "no fresh hand-rolled picker may join this list silently",
    ).toEqual([
      "src/features/background-remover/hooks/useBackgroundRemover.ts",
      // background-remover's replacement-background picker skips the size check;
      // `reports/70 §4b` keeps it out of this batch because folding it would
      // newly reject a >20 MB background.
      "src/features/watermark-tool/hooks/useWatermarkEditor.ts",
    ]);
    expect(inShared, "shared validation calls its own predicate; nothing else does").toEqual(
      ["src/shared/lib/fileValidation.ts"],
    );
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
    for (const f of FOLD) {
      const text = read(f);
      expect(text, `${f} does not reset the input element itself`).not.toContain(
        'event.target.value = ""',
      );
      expect(text, `${f} does not reset through a ref either`).not.toContain(
        '.current.value = ""',
      );
    }
    // The files that legitimately still reset by hand are the ones outside this
    // family: `background-remover` and `pdf-converter` are recorded non-clones
    // (`reports/70 §4b`/`§5`), and `WatermarkToolPage` owns a **multi-file**
    // picker the single-file hook cannot serve (it needs `multiple`, and its
    // queue replaces or appends by intent — `reports/72`). If any entry drops
    // off, this list is stale rather than the behaviour.
    expect(containing('event.target.value = ""').sort()).toEqual([
      "src/features/background-remover/hooks/useBackgroundRemover.ts",
      "src/features/pdf-converter/hooks/usePdfConverter.ts",
      "src/features/watermark-tool/WatermarkToolPage.tsx",
      HOOK,
    ].sort());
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
});
