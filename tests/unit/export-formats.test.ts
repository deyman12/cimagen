import { readFileSync, readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";

import { describe, expect, it } from "vitest";

import {
  IMAGE_EXPORT_FORMATS,
  IMAGE_FORMATS,
  imageExportFormatsInOrder,
} from "../../src/shared/lib/exportTypes.js";
import { EXPORT_FORMATS as CROP_EXPORT_FORMATS } from "../../src/features/advanced-cropper/lib/cropConstants.js";
import { EXPORT_FORMATS as BACKGROUND_REMOVAL_EXPORT_FORMATS } from "../../src/features/background-remover/lib/backgroundRemovalConstants.js";
import { EXPORT_FORMATS as FACE_BLUR_EXPORT_FORMATS } from "../../src/features/face-blur/lib/faceBlurConstants.js";
import { EXPORT_FORMATS as HTML_EXPORT_FORMATS } from "../../src/features/html-to-image/lib/htmlConstants.js";
import { EMOJI_EXPORT_FORMATS } from "../../src/features/image-to-emoji-mosaic/lib/emojiConstants.js";
import { LINE_ART_EXPORT_FORMATS } from "../../src/features/image-to-line-art/lib/lineArtConstants.js";
import { UPSCALE_EXPORT_FORMATS } from "../../src/features/image-upscaler/lib/imageUpscalerConstants.js";

/**
 * B3 (audit CQ-106): fifteen features kept a byte-identical copy of the
 * `[format, label]` list their export buttons render. Consolidation has two
 * failure modes, and they need different assertions: the shared list's CONTENT
 * (one visible string per button) and its IDENTITY (one array, not fifteen).
 *
 * PG-38 (EV-166, `reports/104` §8) adds the third, which this file used to be
 * blind to: a copy that reorders. The census below once hunted a literal run of
 * `["png","PNG"], ["jpg","JPG"], ["webp","WEBP"]`, and two features had written
 * `jpg, webp, png` and `jpg, png, webp`. Both sat inside the guard's own subject
 * and reported green — the quietest failure a single-source check can have,
 * because it keeps telling you the duplication is gone while it is growing.
 */

const ROOT = join(__dirname, "..", "..");

// The exact spelling every one of those buttons has always shown. "WEBP" is not a
// typo for IMAGE_FORMAT_LABELS' "WebP" — that map is filename spelling, and moving
// the buttons onto it would change visible text.
const EXPECTED: Array<[string, string]> = [
  ["png", "PNG"],
  ["jpg", "JPG"],
  ["webp", "WEBP"],
];

const CONSUMERS: Array<[string, Array<[string, string]>]> = [
  ["advanced-cropper EXPORT_FORMATS", CROP_EXPORT_FORMATS],
  ["background-remover EXPORT_FORMATS", BACKGROUND_REMOVAL_EXPORT_FORMATS],
  ["face-blur EXPORT_FORMATS", FACE_BLUR_EXPORT_FORMATS],
  ["html-to-image EXPORT_FORMATS", HTML_EXPORT_FORMATS],
  ["image-to-emoji-mosaic EMOJI_EXPORT_FORMATS", EMOJI_EXPORT_FORMATS],
  ["image-to-line-art LINE_ART_EXPORT_FORMATS", LINE_ART_EXPORT_FORMATS],
  ["image-upscaler UPSCALE_EXPORT_FORMATS", UPSCALE_EXPORT_FORMATS],
];

/* -------------------------------------------------------------- the census */

/**
 * One whole bracketed run of `"key", "LABEL"` pairs. Matching the run rather
 * than a substring of it is what keeps a *longer* list that merely contains the
 * three — `image-to-ascii`'s `txt, png, jpg, webp`, a genuinely different offer —
 * outside the census, and it is the half of the old needle that was right.
 */
const PAIR_RUN = /\[\s*(?:\[\s*"[^"]+"\s*,\s*"[^"]+"\s*\]\s*,?\s*)+\]/g;
const PAIR = /\[\s*"([^"]+)"\s*,\s*"([^"]+)"\s*\]/g;

/** The set the owner authors, in the order a `Set` comparison will see it. */
const IMAGE_PAIR_SET = ["jpg|JPG", "png|PNG", "webp|WEBP"];

/** Every pair run in `text` whose entry SET equals the owner's, any order. */
function imagePairRuns(text: string): string[] {
  return [...text.matchAll(PAIR_RUN)]
    .map((match) => match[0])
    .filter(
      (run) =>
        [...run.matchAll(PAIR)]
          .map((pair) => `${pair[1]}|${pair[2]}`)
          .sort()
          .join() === IMAGE_PAIR_SET.join(),
    );
}

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...sourceFiles(full));
    else if (/\.tsx?$/.test(entry.name)) out.push(full);
  }
  return out;
}

const SRC = sourceFiles(join(ROOT, "src"));
const read = (abs: string): string => readFileSync(abs, "utf8");
const rel = (abs: string): string =>
  relative(ROOT, abs).split(sep).join("/");

/* ------------------------------------------------------------- the residual */

/**
 * The same three formats offered as `{ value, label }` option objects instead
 * of tuples — `CreatorSelect`'s shape, not the export button row's.
 */
const OBJECT_OPTION =
  /\{\s*(?:value|id):\s*"([^"]+)"\s*,\s*label:\s*"([^"]+)"[^{}]*\}/g;

/**
 * Contiguous runs of option objects, because a panel with two selects is two
 * lists: a file-level bag of every option literal would read
 * `WatermarkBatchExportPanel`'s format list and its 1x/2x/4x list as one
 * six-entry set and match nothing.
 */
function objectPairRuns(text: string): string[][] {
  const matches = [...text.matchAll(OBJECT_OPTION)];
  const runs: string[][] = [];
  let previousEnd: number | undefined;
  for (const match of matches) {
    const start = match.index ?? 0;
    const separated =
      previousEnd !== undefined && !/^[\s,]*$/.test(text.slice(previousEnd, start));
    if (runs.length === 0 || separated) runs.push([]);
    runs[runs.length - 1]!.push(`${match[1]}|${match[2]}`);
    previousEnd = start + match[0].length;
  }
  const wanted = IMAGE_PAIR_SET.join();
  return runs.filter((entries) => [...entries].sort().join() === wanted);
}

describe("shared IMAGE_EXPORT_FORMATS", () => {
  it("is exactly the three formats, with the label text the buttons show", () => {
    expect(IMAGE_EXPORT_FORMATS).toEqual(EXPECTED);
  });

  it("has one entry per supported format key", () => {
    expect(IMAGE_EXPORT_FORMATS.map(([format]) => format)).toEqual(["png", "jpg", "webp"]);
  });
});

describe("export-format list identity (B3)", () => {
  it.each(CONSUMERS)("%s is the shared array, not a copy", (_name, local) => {
    expect(local).toBe(IMAGE_EXPORT_FORMATS);
  });

  it("leaves the shared source as the only private copy of the list in src", () => {
    const owners = SRC.filter((file) => imagePairRuns(read(file)).length > 0)
      .map(rel)
      .sort();
    expect(owners, "files that author the three pairs as their own list").toEqual([
      "src/shared/lib/exportTypes.ts",
    ]);
  });

  /**
   * A census that silently matches nothing stays green forever, so the detector
   * is shown working on the two reorderings that used to pass it. These are the
   * strings `useImageCompressor.ts:29-33` and `useLowResGenerator.ts:27-31` held
   * before PG-38 folded them, copied out of `reports/104` §8 and this repo's own
   * git history — the arm is only worth anything if it kills them.
   */
  it("reads a reordered copy as the copy it is", () => {
    expect(imagePairRuns('[["jpg", "JPG"], ["webp", "WEBP"], ["png", "PNG"],]')).toHaveLength(1);
    expect(imagePairRuns('[["jpg", "JPG"], ["png", "PNG"], ["webp", "WEBP"]]')).toHaveLength(1);
    expect(imagePairRuns('[["webp", "WEBP"], ["png", "PNG"], ["jpg", "JPG"]]')).toHaveLength(1);
  });

  /** ...and the widening must not turn it into a substring hunt. */
  it("still refuses what is not a copy of the three", () => {
    // image-to-ascii: four formats offered, txt among them — a different list.
    expect(
      imagePairRuns(
        '[["txt", "TXT"], ["png", "PNG"], ["jpg", "JPG"], ["webp", "WEBP"]]',
      ),
    ).toHaveLength(0);
    // Two of the three: a shorter offer, not a duplicate.
    expect(imagePairRuns('[["png", "PNG"], ["jpg", "JPG"]]')).toHaveLength(0);
    // One pair alone is the tuple type, not a list of the three.
    expect(imagePairRuns('["png", "PNG"]')).toHaveLength(0);
    // CreatorSelect's option objects are the residual below, not this census.
    expect(
      imagePairRuns(
        '[{ value: "png", label: "PNG" }, { value: "jpg", label: "JPG" }, { value: "webp", label: "WEBP" }]',
      ),
    ).toHaveLength(0);
  });

  /**
   * The owner authors its pairs once. If it ever grows a second run the census
   * above cannot tell a duplicate from a rewrite, so the count is pinned too.
   */
  it("the owner authors the list exactly once", () => {
    const text = readFileSync(join(ROOT, "src/shared/lib/exportTypes.ts"), "utf8");
    expect(imagePairRuns(text)).toHaveLength(1);
  });

  /**
   * The residual, named rather than widened past. Both sites offer the same
   * three formats in `{ value, label }` form, which is `CreatorSelect`'s shape
   * and is *not* a reordering hazard: they already sit in the owner's order
   * (checked below), so the failure mode this guard hunts cannot hide there.
   * Folding them would need an options-shaped owner with exactly one author per
   * site — and `bluearchive-logo`'s options carry a per-option `description`
   * that the tuple list has no room for, while the watermark panel's are inline
   * JSX. §32 refuses an owner with nothing new to own, so the count is pinned
   * and a third site is a decision, not a drift.
   */
  it("the object-shaped residual is the two measured sites, in the owner's order", () => {
    const hits: string[] = [];
    for (const file of SRC) {
      const runs = objectPairRuns(read(file));
      if (runs.length === 0) continue;
      for (const run of runs) {
        expect(run, rel(file)).toEqual(["png|PNG", "jpg|JPG", "webp|WEBP"]);
      }
      hits.push(rel(file));
    }
    expect(hits.sort()).toEqual([
      "src/features/bluearchive-logo/lib/constants.ts",
      "src/features/watermark-tool/components/WatermarkBatchExportPanel.tsx",
    ]);
  });

  it("is referenced by every feature that used to declare its own", () => {
    // The eight creator cards keep a module-private EXPORT_FORMATS, so identity there
    // is only observable at the source level: each must import the shared constant.
    const cards = [
      "src/features/blackpink-creator/components/BlackpinkExportCard.tsx",
      "src/features/duotone-creator/components/DuotoneExportCard.tsx",
      "src/features/meme-generator/components/MemeToolbar.tsx",
      "src/features/phlogo-creator/components/PhLogoExportCard.tsx",
      "src/features/pokemon-card-creator/components/PokemonCardExportCard.tsx",
      "src/features/statistic-frame-creator/components/StatisticFrameExportCard.tsx",
      "src/features/thumbnail-creator/components/ThumbnailExportCard.tsx",
      "src/features/wasted-creator/components/WastedExportCard.tsx",
    ];
    for (const card of cards) {
      const text = readFileSync(join(ROOT, card), "utf8");
      expect(text, card).toContain(
        'import { IMAGE_EXPORT_FORMATS as EXPORT_FORMATS } from "../../../shared/lib/exportTypes.js";',
      );
    }
  });
});

/* ------------------------------------------------------------ the fold */

describe("imageExportFormatsInOrder (PG-38)", () => {
  /**
   * The reason a feature may keep its own button order without keeping its own
   * list: the entries it gets back are the owner's tuples by reference, so a
   * label change here is that button's label change with nothing to forget.
   */
  it("hands back the owner's tuples, not copies of them", () => {
    const ordered = imageExportFormatsInOrder(["jpg", "webp", "png"]);
    expect(ordered.map(([format]) => format)).toEqual(["jpg", "webp", "png"]);
    expect(ordered[0]).toBe(IMAGE_EXPORT_FORMATS[1]);
    expect(ordered[1]).toBe(IMAGE_EXPORT_FORMATS[2]);
    expect(ordered[2]).toBe(IMAGE_EXPORT_FORMATS[0]);
  });

  /** What makes the primitive's index lookup total, which its docblock cites. */
  it("the list it indexes covers every format key", () => {
    expect([...IMAGE_FORMATS].sort()).toEqual(
      IMAGE_EXPORT_FORMATS.map(([format]) => format).sort(),
    );
  });

  /**
   * The product claim of the fold: no button moved. This is checked from the
   * tree because the two arrays are module-private, and it is also the arm that
   * makes a future reorder a deliberate edit rather than a tidy-up — the order
   * a user sees is asserted here, in the order it is written in the source.
   */
  it("the two reordered features keep the order they shipped with", () => {
    const authored: Array<[string, string[]]> = [
      [
        "src/features/image-compressor/hooks/useImageCompressor.ts",
        ["jpg", "webp", "png"],
      ],
      [
        "src/features/lowres-generator/hooks/useLowResGenerator.ts",
        ["jpg", "png", "webp"],
      ],
    ];
    for (const [file, order] of authored) {
      const text = readFileSync(join(ROOT, file), "utf8");
      const calls = [
        ...text.matchAll(/imageExportFormatsInOrder\(\s*\[([^\]]*)\]/g),
      ];
      expect(calls, `${file}: the fold must appear exactly once`).toHaveLength(1);
      const keys = [...calls[0]![1]!.matchAll(/"([^"]+)"/g)].map((m) => m[1]);
      expect(keys, file).toEqual(order);
    }
  });
});
