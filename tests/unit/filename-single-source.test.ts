import { readFileSync, readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";

import { describe, expect, it } from "vitest";

import { stripExtension } from "../../src/shared/lib/exportImage.js";

/**
 * PG-32 — extension stripping has one owner.
 *
 * The row opened as *"four identical private `getBaseFilename`s and a shared
 * owner that does it a fifth way"*. Measured on the way in (`reports/105` §7,
 * re-derived here rather than copied), the family is **13** strip sites in
 * **13** files — 5 of them hidden inside a feature-local helper
 * (`getBaseFilename` ×4, `baseName` ×1), 8 written inline — split across **2**
 * regexes and carrying **9** fallback words. The two regexes are NOT a
 * behaviour difference: they diverge only on a name containing `/`, which no
 * site can receive, and that is asserted as arithmetic below (arm 4) rather
 * than argued in prose, because a claim about a fold's safety that lives only
 * in a comment is the same claim as none.
 *
 * House rules inherited from `export-formats.test.ts` (PG-30's lesson): the
 * census walks `src` by **code shape**, so a 14th copy under any name is seen
 * without this file being edited; the counts are pinned so a partial fold cannot
 * read as done; every exemption is named with its structural reason; and the
 * detector is shown working on the pre-fold spellings it is meant to refuse.
 */

const ROOT = join(__dirname, "..", "..");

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
const rel = (abs: string): string => relative(ROOT, abs).split(sep).join("/");

/**
 * The family: a `.replace()` whose pattern is an escaped dot run anchored at
 * the end — i.e. "cut something off the tail of a name at a dot". It matches
 * both regex spellings and any future third spelling of the same job, and it
 * deliberately does NOT match a replace that happens to contain a dot in a
 * group (`/ \d+(?:\.\d+)?%$/`, `/^([@?])/`) — see arm 7.
 */
const STRIP_FAMILY = /replace\(\/\\\.([^)]*?)\$\//g;

const OWNER = "src/shared/lib/exportImage.ts";

/**
 * Call sites of the shared owner. The definition line is subtracted because
 * `function stripExtension(` matches the same shape as a call — without it the
 * owner's own count is a definition plus a use and reads as a second author.
 */
function stripCallSites(file: string): number {
  const text = read(file);
  return (
    (text.match(/stripExtension\(/g) ?? []).length -
    (text.match(/function\s+stripExtension\(/g) ?? []).length
  );
}

const CONSUMER_FILES = SRC.filter(
  (file) =>
    rel(file) !== OWNER &&
    /import\s*\{[^}]*\bstripExtension\b[^}]*\}\s*from\s*"\.\.\/.*shared\/lib\/exportImage\.js"/s.test(
      read(file),
    ),
).map(rel);

/* --------------------------------------------------------- the census itself */

describe("filename strip has one owner (PG-32)", () => {
  it("leaves the shared export module as the only extension-stripping regex in src", () => {
    const authors = SRC.filter((file) => (read(file).match(STRIP_FAMILY) ?? []).length > 0)
      .map(rel)
      .sort();
    expect(authors, "files that hand-write a dot-truncate replace").toEqual([
      OWNER,
    ]);
  });

  it("the owner authors the strip exactly once", () => {
    const text = read(join(ROOT, OWNER));
    expect(
      [...text.matchAll(STRIP_FAMILY)].map((m) => m[0]),
      "one regex, one place — a second one inside the owner is a second decision",
    ).toHaveLength(1);
  });

  /**
   * The five helper bodies are the reason this row was invisible to a
   * call-site grep: a `getBaseFilename(imageFilename)` reads like a call to
   * something shared. They are refused by name AND by shape, because a fold
   * that renames the private helper (`toStem`, `withoutExtension`) would walk
   * past a name-only arm.
   */
  it("keeps no feature-local re-spelling of the owner", () => {
    const defs = SRC.filter((file) =>
      /function\s+(getBaseFilename|baseName|baseFilename|stripBase|withoutExtension|toStem)\s*\(/.test(
        read(file),
      ),
    )
      .map(rel)
      .sort();
    expect(defs, "private strip helpers").toEqual([]);

    const ownerOnly = SRC.filter((file) =>
      /function\s+stripExtension\s*\(/.test(read(file)),
    ).map(rel);
    expect(ownerOnly, "stripExtension is defined once, in the owner").toEqual([
      OWNER,
    ]);
  });

  /**
   * Pinning the population is what turns "folded" from a vibe into a claim: 13
   * sites existed, 12 features called the owner at the fold; the four-tool
   * batch added two more consumers (image-splitter, redact-brush), so 14
   * files called the owner; the converter wave added five more (the
   * pdf-to-image, gif-maker and video-frame-extractor hooks, and both the
   * lib and the hook of heic-to-jpg), so 19 files called the owner; the
   * read wave added three more (the diff-checker, color-picker and
   * histogram hooks), so 22 files called the owner; the create wave
   * added one more (the passport-photo-maker hook), so 23 files called
   * the owner; the final wave added three more (the background-blur,
   * color-splash and photo-filters hooks), so 26 files now call the
   * owner, and
   * the owner calls it once for
   * its own filename. A half-folded tree moves one of these numbers.
   */
  it("has every folded feature reaching the one owner", () => {
    expect(
      CONSUMER_FILES.slice().sort(),
      "features importing stripExtension",
    ).toEqual([
      "src/features/background-blur/hooks/useBackgroundBlur.ts",
      "src/features/color-picker/hooks/useColorPicker.ts",
      "src/features/color-splash/hooks/useColorSplash.ts",
      "src/features/duotone-creator/hooks/useDuotoneCreator.ts",
      "src/features/gif-maker/hooks/useGifMaker.ts",
      "src/features/heic-to-jpg/hooks/useHeicToJpg.ts",
      "src/features/heic-to-jpg/lib/heicToJpg.ts",
      "src/features/ico-converter/hooks/useIcoConverter.ts",
      "src/features/image-compressor/hooks/useImageCompressor.ts",
      "src/features/image-diff-checker/hooks/useImageDiffChecker.ts",
      "src/features/image-histogram/hooks/useImageHistogram.ts",
      "src/features/image-resizer/lib/resizeBatch.ts",
      "src/features/image-splitter/hooks/useImageSplitter.ts",
      "src/features/lowres-generator/hooks/useLowResGenerator.ts",
      "src/features/meme-generator/lib/editorHelpers.ts",
      "src/features/metadata-viewer/lib/metadataExport.ts",
      "src/features/ocr-reader/lib/ocrExport.ts",
      "src/features/passport-photo-maker/hooks/usePassportPhotoMaker.ts",
      "src/features/pdf-to-image/hooks/usePdfToImage.ts",
      "src/features/photo-filters/hooks/usePhotoFilters.ts",
      "src/features/redact-brush/hooks/useRedactBrush.ts",
      "src/features/statistic-frame-creator/hooks/useStatisticFrameCreator.ts",
      "src/features/svg-converter/hooks/useSvgConverter.ts",
      "src/features/video-frame-extractor/hooks/useVideoFrameExtractor.ts",
      "src/features/wasted-creator/hooks/useWastedCreator.ts",
      "src/features/watermark-tool/lib/batchWatermark.ts",
    ]);

    const featureSites = CONSUMER_FILES.map((f) =>
      stripCallSites(join(ROOT, f)),
    );
    // 24 files strip once; metadata-viewer and ocr-reader name two artifacts
    // each (json + txt / txt + json), which is why sites > files.
    expect(
      featureSites.reduce((a, b) => a + b, 0),
      "feature call sites",
    ).toBe(28);
    expect(
      stripCallSites(join(ROOT, OWNER)),
      "the owner's own downloadCanvas name",
    ).toBe(1);
  });

  /* ------------------------------------------- the fold's safety, as arithmetic */

  /**
   * The row's load-bearing sentence was *"the two regexes compute the same
   * string"*, checked before claiming it was a behaviour difference. That is
   * only true over the inputs these sites actually receive, so both halves are
   * executable: equal on every bare name, and different exactly once a `/`
   * appears in the tail — the case no `File.name` and no name this app builds
   * can produce.
   */
  const LOOSE = (name: string): string => name.replace(/\.[^.]+$/, "");
  const BARE_NAMES = [
    "photo.png",
    "My Photo (1).jpeg",
    "archive.tar.gz",
    "a.b.c.PNG",
    ".png",
    ".hidden.jpg",
    "noext",
    "trailing-dot.",
    "",
    "pexels-2024.webp",
    "image final.avif",
    "a.b",
  ];

  it("the strict pattern preserves the loose one's output on every bare name", () => {
    for (const name of BARE_NAMES) {
      expect(
        stripExtension(name),
        `${JSON.stringify(name)}: strict vs the loose spelling it replaced`,
      ).toBe(LOOSE(name));
    }
  });

  it("and diverges only where a path could hide — which no caller can send", () => {
    // The single divergence class, stated rather than assumed away: with a
    // separator in the tail the loose form cuts from the FIRST dot.
    expect(LOOSE("photo.pn/g")).toBe("photo");
    expect(stripExtension("photo.pn/g")).toBe("photo.pn/g");
    // The strict form is the one kept, so a name that ever grows a separator
    // loses nothing rather than losing everything after the first dot.
    expect(stripExtension("dir/photo.png")).toBe("dir/photo");
    expect(LOOSE("dir/photo.png")).toBe("dir/photo");
  });

  /* ------------------------------------------------------ the named residuals */

  /**
   * The boundary the row drew and HD-07 owns: **9** of the 13 sites carry a
   * fallback, and each word is that feature's own product copy. Folding them
   * into the owner would silently rename nine visible artifacts behind one
   * default, so the owner must stay fallback-free and the words must stay where
   * they are visible.
   */
  it("keeps every fallback word its feature's own", () => {
    const ownerText = readFileSync(join(ROOT, OWNER), "utf8");
    const body = ownerText.slice(
      ownerText.indexOf("export function stripExtension"),
      ownerText.indexOf("}", ownerText.indexOf("export function stripExtension")),
    );
    expect(body, "the owner holds no fallback").not.toMatch(/\|\|/);
    expect(body, "the owner takes no default word").not.toMatch(/=\s*"/);

    const WORDS: Array<[string, string]> = [
      ["compressed-image", "src/features/image-compressor/hooks/useImageCompressor.ts"],
      ["lowres-image", "src/features/lowres-generator/hooks/useLowResGenerator.ts"],
      ["metadata", "src/features/metadata-viewer/lib/metadataExport.ts"],
      ["ocr-result", "src/features/ocr-reader/lib/ocrExport.ts"],
      ["image", "src/features/image-resizer/lib/resizeBatch.ts"],
      ["image", "src/features/watermark-tool/lib/batchWatermark.ts"],
      ["image", "src/features/wasted-creator/hooks/useWastedCreator.ts"],
      ["duotone", "src/features/duotone-creator/hooks/useDuotoneCreator.ts"],
      ["statistic-frame", "src/features/statistic-frame-creator/hooks/useStatisticFrameCreator.ts"],
    ];
    for (const [word, file] of WORDS) {
      expect(
        readFileSync(join(ROOT, file), "utf8"),
        `${file} still owns its fallback word "${word}"`,
      ).toContain(`"${word}"`);
    }
  });

  /**
   * Named exemption, not a blind spot: `metadataFormatting.ts` reads the
   * EXTENSION (`split(".").pop()`), which is the inverse job and has exactly one
   * caller. A `getExtension()` owner would be an abstraction with one user (§32),
   * and a strip census that cannot see it would also be unable to see a future
   * second one — so the count is pinned and the direction is checked.
   */
  it("sees the inverse derivation and declines to fold it", () => {
    const inverse = SRC.filter((file) =>
      /\.split\("\."\)\.pop\(\)/.test(read(file)),
    ).map(rel);
    expect(inverse).toEqual([
      "src/features/metadata-viewer/lib/metadataFormatting.ts",
    ]);
    const text = readFileSync(join(ROOT, inverse[0]!), "utf8");
    expect(
      /const extension = file\.name\.split\("\."\)\.pop\(\)/.test(text),
      "it names the extension, not the base",
    ).toBe(true);
  });

  /* -------------------------------------------------------- non-vacuity arms */

  /**
   * The census detector, shown working on the six spellings this repo shipped
   * until PG-32 folded them — copied out of the tree at `1d2ca55` (five helper
   * bodies and the inline forms). An arm that cannot see the pre-fold strings is
   * not guarding the fold; it is agreeing with it.
   */
  it("reads each pre-fold spelling as the copy it is", () => {
    const PREFold = [
      'function getBaseFilename(filename: string): string {\n  return filename.replace(/\\.[^/.]+$/, "") || "compressed-image";\n}',
      'const baseName = (file.name || "image").replace(/\\.[^.]+$/, "");',
      'return name.replace(/\\.[^/.]+$/, "") || "image";',
      "title: file.name.replace(/\\.[^.]+$/, \"\"),",
      "? imageFilename.replace(/\\.[^.]+$/, \"\")",
      'const name = filename.replace(/\\.[^.]+$/, "") + "." + ext;',
      "`${imageFilename.replace(/\\.[^/.]+$/, \"\")}.svg`",
    ];
    for (const snippet of PREFold) {
      expect(
        snippet.match(STRIP_FAMILY)?.length ?? 0,
        `detector sees: ${snippet.slice(0, 46)}`,
      ).toBeGreaterThan(0);
    }
  });

  /** ...and is not a substring hunt that would flag unrelated replaces. */
  it("refuses what is not an extension strip", () => {
    for (const snippet of [
      'stage: message.replace(/ \\d+(?:\\.\\d+)?%$/, "")',
      'return `${base}${path}`.replace(/([^:]\\/)\\/+/, "$1");',
      'characters: result.text.replace(/\\n/g, "").length',
      'return `wasted_${(imageFilename || "image")}`;',
    ]) {
      expect(
        snippet.match(STRIP_FAMILY) ?? [],
        `detector ignores: ${snippet.slice(0, 42)}`,
      ).toHaveLength(0);
    }
  });

  /**
   * The owner's behaviour, pinned at the boundaries a filename actually has —
   * because "it strips the extension" is only testable against the cases where
   * a naive implementation differs (no dot, leading dot, dot at the end).
   */
  it("behaves as the name-without-extension it claims to be", () => {
    expect(stripExtension("photo.png")).toBe("photo");
    expect(stripExtension("archive.tar.gz")).toBe("archive.tar");
    expect(stripExtension("noext")).toBe("noext");
    expect(stripExtension(".png")).toBe("");
    expect(stripExtension("")).toBe("");
    expect(stripExtension("a.")).toBe("a.");
    expect(LOOSE("a.")).toBe("a.");
    // Idempotent on its own output: a second call cannot eat the base.
    expect(stripExtension(stripExtension("photo.png"))).toBe("photo");
  });
});
