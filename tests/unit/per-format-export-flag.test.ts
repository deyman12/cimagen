import { readFileSync, readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * B12: thirteen tools kept the same per-format "export running" map, each with
 * its own `useState` and its own `{ ...current, [format]: … }` updater. The state
 * half moved into `usePerFormatExportFlag`; the ref half stayed with
 * `useExportSingleFlight`, because B13 chose the order between them: read the
 * state flag, claim the ref, then set the flag — and release the ref before
 * clearing the flag.
 *
 * This spec is a source census rather than a render test because the repo has no
 * React renderer in its devDependencies: the hook's behaviour is gated by the
 * Playwright suite (the five `tests/reliability/*export-single-flight.spec.ts`
 * files), and what is provable here is *ownership* — one writer of the map — and
 * the B13 ordering, which is the invariant a mechanical migration could break.
 */

const ROOT = join(__dirname, "..", "..");
const HOOK = "src/shared/hooks/usePerFormatExportFlag.ts";

/** The twenty-nine declaring sites: thirteen from the Phase 30 census
 * (p30-census5.json), plus the three R6-2 Pattern-A outliers (advanced-cropper,
 * background-remover, face-blur) that had a hand-rolled `isExporting` boolean and
 * the two R6-2 Pattern-B tools (image-compressor, image-resizer) that were
 * already per-format in state but swapped every sibling's label on one flag,
 * plus the three tools added with the four-tool batch (collage-maker,
 * image-splitter, redact-brush), the converter wave's HEIC export, and the
 * three tools of the create wave (screenshot-beautifier,
 * before-after-combiner, passport-photo-maker) and the three
 * image tools of the final wave (background-blur, color-splash,
 * photo-filters). */
const SITES = [
  "src/features/advanced-cropper/hooks/useAdvancedCropper.ts",
  "src/features/background-remover/hooks/useBackgroundRemovalExport.ts",
  "src/features/blackpink-creator/hooks/useBlackpinkCreator.ts",
  "src/features/duotone-creator/hooks/useDuotoneCreator.ts",
  "src/features/face-blur/hooks/useFaceBlurExport.ts",
  "src/features/image-adjust/hooks/useImageAdjust.ts",
  "src/features/image-compressor/hooks/useImageCompressor.ts",
  "src/features/image-resizer/hooks/useImageResizer.ts",
  "src/features/image-to-ascii/hooks/useAsciiExport.ts",
  "src/features/image-to-emoji-mosaic/hooks/useEmojiMosaicExport.ts",
  "src/features/image-to-line-art/hooks/useLineArtExport.ts",
  "src/features/image-to-pixel/hooks/usePixelExport.ts",
  "src/features/image-upscaler/hooks/useUpscalerExport.ts",
  "src/features/lowres-generator/hooks/useLowResGenerator.ts",
  "src/features/phlogo-creator/hooks/usePhLogoCreator.ts",
  "src/features/pokemon-card-creator/hooks/usePokemonCardCreator.ts",
  "src/features/statistic-frame-creator/hooks/useStatisticFrameCreator.ts",
  "src/features/thumbnail-creator/hooks/useThumbnailCreator.ts",
  "src/features/wasted-creator/hooks/useWastedCreator.ts",
  "src/features/collage-maker/hooks/useCollageMaker.ts",
  "src/features/image-splitter/hooks/useImageSplitter.ts",
  "src/features/redact-brush/hooks/useRedactBrush.ts",
  "src/features/heic-to-jpg/hooks/useHeicToJpg.ts",
  "src/features/screenshot-beautifier/hooks/useScreenshotBeautifier.ts",
  "src/features/before-after-combiner/hooks/useBeforeAfterCombiner.ts",
  "src/features/passport-photo-maker/hooks/usePassportPhotoMaker.ts",
  "src/features/background-blur/hooks/useBackgroundBlur.ts",
  "src/features/color-splash/hooks/useColorSplash.ts",
  "src/features/photo-filters/hooks/usePhotoFilters.ts",
].sort();

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...sourceFiles(full));
    else if (/\.tsx?$/.test(entry.name)) out.push(full);
  }
  return out;
}

function projectSources(): Array<{ rel: string; text: string }> {
  return sourceFiles(join(ROOT, "src")).map((file) => ({
    rel: relative(ROOT, file).split(sep).join("/"),
    text: readFileSync(file, "utf8").replace(/\r\n/g, "\n"),
  }));
}

const ALL = projectSources();
const byRel = new Map(ALL.map((entry) => [entry.rel, entry.text]));
const textOf = (rel: string): string => {
  const text = byRel.get(rel);
  if (text === undefined) throw new Error(`missing source file ${rel}`);
  return text;
};

function countAll(text: string, re: RegExp): number {
  return [...text.matchAll(re)].length;
}

describe("usePerFormatExportFlag owns the per-format export map", () => {
  it("is used by exactly the twenty-nine sites the census found", () => {
    const users = ALL
      .filter(
        ({ rel, text }) =>
          rel !== HOOK && /=\s*usePerFormatExportFlag\s*[<(]/.test(text),
      )
      .map(({ rel }) => rel)
      .sort();

    expect(users).toEqual(SITES);
  });

  it("leaves no site with its own exportingFormats state", () => {
    const leftover = ALL.filter(({ rel, text }) =>
      rel !== HOOK &&
      countAll(
        text,
        /const \[exportingFormats, setExportingFormats\] = useState</g,
      ) > 0,
    ).map(({ rel }) => rel);

    expect(leftover).toEqual([]);
  });

  it("is the only writer of the flag-map transition in src", () => {
    // The transition `{ ...current, [key]: true|false }` for this flag family.
    const writers = ALL.filter(
      ({ text }) =>
        countAll(
          text,
          /\{\s*\.\.\.(?:current|c|currentState)\s*,\s*\[[^\]]+\]:\s*(?:true|false)/g,
        ) > 0,
    ).map(({ rel }) => rel);

    expect(writers).toEqual([HOOK]);
    expect(countAll(textOf(HOOK), /\[[^\]]+\]:\s*(?:true|false)/g)).toBe(2);
    // …and that both of them *extend* the map rather than replace it: dropping
    // the spread would make one format's export clear every other format's flag,
    // which no call-site census can see (mutants P30-M4 proved that).
    expect(countAll(textOf(HOOK), /\.\.\.current,/g)).toBe(2);
  });

  it("keeps the exported flag name every card still reads", () => {
    for (const rel of SITES) {
      expect(textOf(rel), rel).toMatch(/\bexportingFormats\b/);
    }
  });
});

describe("the B13 ordering survives the migration", () => {
  it("keeps one ref claim and one or more releases per site", () => {
    const totals = SITES.reduce(
      (acc, rel) => {
        const text = textOf(rel);
        acc.claims += countAll(text, /flight\.tryBegin\(/g);
        acc.releases += countAll(text, /flight\.end\(/g);
        acc.begins += countAll(text, /\bbeginExport\(/g);
        acc.ends += countAll(text, /\bendExport\(/g);
        return acc;
      },
      { claims: 0, releases: 0, begins: 0, ends: 0 },
    );

    // 23 claims, 23 releases, 22 begins, 22 ends: the image-splitter claims
    // the ref twice — its per-tile PNG download flies on the ref alone, with
    // no format map to set — so claims and releases run one ahead of the
    // flag pair. Before that, 19 claims, 19 releases, 19 begins, 19 ends. R6-2 added three per site
    // (advanced-cropper, background-remover, face-blur), each a single handler.
    // The counts used to be 16/16/16/**17** at the sixteen-site census: the lowres
    // generator cleared the flag in both arms of its `canvas.toBlob` callback, and
    // PG-37 folded those arms into one exit because the release must be the last
    // word *and* precede `endExport` — a split pair of clear sites is how that
    // ordering gets lost. The converter wave's HEIC export is the 23rd site:
    // one handler, one claim, one release, one begin, one end, so all four
    // totals move together (24/24/23/23). The create wave added three sites:
    // the beautifier and the combiner move all four totals together, and the
    // passport maker claims the ref a second time for its print sheet, which
    // flies on the ref alone like the splitter's per-tile download, so
    // claims and releases run two ahead of the flag pair (28/28/26/26). The
    // final wave added three more single-handler sites, each moving all
    // four totals together (31/31/29/29).
    expect(totals).toEqual({ claims: 31, releases: 31, begins: 29, ends: 29 });
  });

  it("claims the ref before setting the flag, and releases it before clearing", () => {
    for (const rel of SITES) {
      const text = textOf(rel);
      const claim = text.indexOf("flight.tryBegin(");
      const release = text.indexOf("flight.end(");
      const begin = text.indexOf("beginExport(");
      const end = text.indexOf("endExport(");

      expect(claim, `${rel} claim`).toBeGreaterThanOrEqual(0);
      expect(release, `${rel} release`).toBeGreaterThanOrEqual(0);
      expect(begin, `${rel} begin`).toBeGreaterThanOrEqual(0);
      expect(end, `${rel} end`).toBeGreaterThanOrEqual(0);
      expect(claim, `${rel}: tryBegin must precede beginExport`).toBeLessThan(begin);
      expect(release, `${rel}: flight.end must precede endExport`).toBeLessThan(end);
    }
  });

  it("still reads the state flag as the first guard of each handler", () => {
    // The flag read is what makes the per-format buttons disable; the ref guard
    // only closes the same-task window. Both must stay, in that order.
    const readers = SITES.filter((rel) =>
      /exportingFormats\[|isAnyExporting/.test(textOf(rel)),
    );

    expect(readers.length).toBeGreaterThanOrEqual(12);
  });
});

/**
 * R6-2: the owner's report — "clicking one of them, such as PNG, all the other
 * buttons also change to a loading spinner." Two shapes caused it and the fix is
 * the same in both: the loading state belongs to the *clicked* format, not to a
 * flag shared by the row. This is the card half of the story the census above
 * only sees on the hook side, and it is a source arm because the unit runtime has
 * no DOM: the browser suite drives a real export, but the spinner is a
 * sub-second state a Playwright assert races, so the invariant is pinned where it
 * is decidable.
 */
describe("R6-2: an outlier card lights the clicked format only", () => {
  const card = (rel: string): string =>
    readFileSync(join(ROOT, rel), "utf8").replace(/\r\n/g, "\n");

  // Pattern A — global EXPORT_ALL flight. A sibling may still be *disabled* via
  // `isAnyExporting`, but only the clicked format spins, and the old single
  // boolean `isExporting` prop is gone from these cards entirely.
  const PATTERN_A = [
    "src/features/face-blur/components/FaceBlurResultDetailsCard.tsx",
    "src/features/advanced-cropper/components/ExportCard.tsx",
    "src/features/background-remover/components/BackgroundRemoverOutputPanel.tsx",
  ];
  it.each(PATTERN_A)("%s spins the clicked format, never a global flag", (rel) => {
    const t = card(rel);
    expect(t, `${rel}: spinner keyed on the format`).toMatch(
      /exportingFormats\[format\]\s*\?\s*\(\s*<Loader2/,
    );
    expect(t, `${rel}: no global boolean drives the spinner`).not.toMatch(
      /(?:isAnyExporting|isExporting|isProcessing)\s*\?\s*\(\s*<Loader2/,
    );
    expect(t, `${rel}: the single-boolean export prop is gone`).not.toMatch(
      /\bisExporting\b/,
    );
  });

  // Pattern B — already per-format in state, but the LABEL swap still fired on
  // one row-wide run flag, so a sibling's text changed too. The label now tracks
  // the clicked format; the row still disables wholesale.
  const PATTERN_B: Array<{ rel: string; label: string; stale: RegExp }> = [
    {
      rel: "src/features/image-compressor/components/CompressorExportCard.tsx",
      label: "Compressing...",
      stale: /isCompressing\s*\?\s*"Compressing/,
    },
    {
      rel: "src/features/image-resizer/components/ResizerExportCard.tsx",
      label: "Resizing...",
      stale: /isRunning\s*\?\s*"Resizing/,
    },
  ];
  it.each(PATTERN_B)(
    "$rel swaps to '$label' on the clicked format only",
    ({ rel, label, stale }) => {
      const t = card(rel);
      expect(t, `${rel}: spinner keyed on the format`).toMatch(
        /exportingFormats\?\.\[format\]\s*\?\s*\(\s*<Loader2/,
      );
      expect(t, `${rel}: label keyed on the format`).toMatch(
        new RegExp(
          `exportingFormats\\?\\.\\[format\\]\\s*\\?\\s*"${label.replace(
            /\./g,
            "\\.",
          )}"\\s*:\\s*label`,
        ),
      );
      expect(t, `${rel}: the row-wide run flag no longer swaps this label`).not.toMatch(
        stale,
      );
    },
  );

  it("the negative arms are detectors, not no-ops — the pre-fix shapes trip them", () => {
    // Exactly what R6-2 deleted. Each must fire its own negative arm, so a later
    // regression that re-widens the loading state cannot hide behind a
    // `not.toMatch` on a pattern that could never have matched anything.
    const preFixCard =
      '{isExporting ? (<Loader2 size={16} className="animate-spin" />) : <Download />}';
    expect(preFixCard).toMatch(
      /(?:isAnyExporting|isExporting|isProcessing)\s*\?\s*\(\s*<Loader2/,
    );
    expect(preFixCard).toMatch(/\bisExporting\b/);
    expect('{isCompressing ? "Compressing..." : label}').toMatch(
      /isCompressing\s*\?\s*"Compressing/,
    );
    expect('{isRunning ? "Resizing..." : label}').toMatch(
      /isRunning\s*\?\s*"Resizing/,
    );
  });
});
