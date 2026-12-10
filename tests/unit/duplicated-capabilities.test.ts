import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  drawSpacedText,
  measureSpacedWidth,
  widestSpacedWidth,
  wrapTextToWidth,
} from "../../src/shared/lib/canvasUtils.js";

/**
 * PG-18: the duplicated-capability row, measured.
 *
 * The row named four duplications. Three of them are not duplication and the
 * fourth was the wrong size and the wrong shape. What the tree actually holds:
 *
 *  - **3 EXIF parsers** — `exif-reader`, `exifr` and `exifreader` are all read by
 *    one file, and the row that says so (`IN-09`) already pins that. They are not
 *    a merge cascade: `extractMetadata` dispatches on a **user-chosen** method
 *    (`metadataMethods.ts` renders three labelled options), so one parse runs per
 *    extraction and each library's output is the product. Consolidating would
 *    delete two of the three things the tool offers to do with your file.
 *    Arm 4 refuses a selector option whose dispatch arm has been removed, which
 *    is the shape a "dedup" of these three would actually leave behind.
 *  - **device framing twice** — `html-to-image` draws a rounded rectangle behind
 *    a captured page (`htmlToCanvas.ts` `options.deviceFrame`); `app-icon-generator`
 *    composites the generated icon onto two stock device photographs
 *    (`android_preview.png` / `iphone_preview.png`). Same words, no shared
 *    behaviour and no shared code. Arm 5 pins both mechanisms so a future
 *    "consolidation" has to say which one it is deleting.
 *  - **icon generation split by platform** — `app-icon-generator` builds a JSZip
 *    of Android mipmap and iOS appiconset entries; `ico-converter` writes one
 *    ICO byte container (`icoConverter.ts:53` counts directory entries — not
 *    images, as `PG-33` recorded). Different containers for different consumers.
 *    Arm 6 pins that neither has grown the other's job.
 *  - **text on image, six ways** — the real count is **15 files** drawing canvas
 *    text, and only **two of them wrapped at all**: `meme-generator/lib/textRenderer.ts`
 *    and `watermark-tool/lib/textWatermark.ts` shipped the same three-limb text
 *    engine (measured word wrap, letterSpacing-compensated width, per-character
 *    stroke+fill draw) as local functions with different names. That is the fold
 *    this phase made, into `shared/lib/canvasUtils.ts`.
 *
 *    The fold is *behaviour-preserving*, and arms 1–3 are how that is claimed
 *    rather than asserted: arm 1 runs the owner and the two frozen pre-fold
 *    spellings over one input matrix and requires identical answers (a mutant
 *    that changes either the wrap rule or the compensation changes an artifact);
 *    arms 2–3 derive the population by shape over all of `src/`, so a re-split —
 *    the same formula written again in a feature — is a red test, not a code
 *    review comment. `reports/108` §1 is the reason the scan is a census: a guard
 *    keyed on the word `wrapText` goes blind the moment someone names the copy
 *    well.
 *
 * Two honest limits. The shape scan finds a re-implementation that keeps the
 * *vocabulary* (`split(/\s+/)`, `measureText`, `maxWidth`); a rewrite in another
 * idiom is invisible to it, which is why the consumers are pinned to the owner's
 * name as well (arm 2). And `pokemon-card-creator`'s `wrapText:396` is a
 * deliberate non-member: it breaks mid-word, so it is a different capability, not
 * a second copy of this one — it carries its own proof rather than an exemption by
 * favour.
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

const FILES = sourceFiles(join(ROOT, "src")).map((abs) => ({
  rel: abs.slice(ROOT.length + 1).replace(/\\/g, "/"),
  source: readFileSync(abs, "utf8").replace(/\r\n/g, "\n"),
}));

const OWNER = "src/shared/lib/canvasUtils.ts";
const MEME = "src/features/meme-generator/lib/textRenderer.ts";
const WATERMARK = "src/features/watermark-tool/lib/textWatermark.ts";

const byRel = new Map(FILES.map((f) => [f.rel, f.source]));
const read = (rel: string): string => {
  const source = byRel.get(rel);
  expect(source, `${rel} must exist for this census to mean anything`).not.toBeUndefined();
  return source!;
};

/** The three limbs of the text engine, as shapes rather than as names. */
const WRAPS_TO_MEASURED_WIDTH = (source: string): boolean =>
  /split\(\/\\s\+\/\)/.test(source) &&
  /\.measureText\(/.test(source) &&
  /\bmaxWidth\b/.test(source);

const USES_LETTER_SPACING_ARITHMETIC = (source: string): boolean =>
  /letterSpacing\s*\*/.test(source) || /\*\s*letterSpacing\b/.test(source);

const DRAWS_PER_CHARACTER_WITH_ALIGN = (source: string): boolean =>
  /\.strokeText\(/.test(source) &&
  /\.fillText\(/.test(source) &&
  /\[\.\.\./.test(source) &&
  /\balign\b/.test(source);

const filesMatching = (
  test: (source: string) => boolean,
  root = "src/",
): string[] =>
  FILES.filter((f) => f.rel.startsWith(root) && test(f.source)).map(
    (f) => f.rel,
  );

/* ------------------------------------------------------------------ *
 * A canvas that reports a width a real font would disagree with — on
 * purpose. The matrix below compares the owner against the two frozen
 * pre-fold spellings; what matters is that all three see the *same*
 * measurable world, so any change in the wrap rule or the compensation
 * shows up as a difference between them rather than as a bad guess.
 * ------------------------------------------------------------------ */

type DrawOp = { op: "stroke" | "fill"; text: string; x: number; y: number };

type FakeContext = {
  measureText(text: string): { width: number };
  strokeText(text: string, x: number, y: number): void;
  fillText(text: string, x: number, y: number): void;
  drawn: DrawOp[];
};

function fakeContext(unit = 8): FakeContext {
  const drawn: DrawOp[] = [];
  return {
    drawn,
    measureText: (text: string) => ({
      // Deliberately not `text.length * unit`: a width that varies by content,
      // so a wrap that measures the wrong candidate string cannot agree.
      width: [...text].reduce(
        (sum, character) => sum + unit + character.charCodeAt(0) % 7,
        0,
      ),
    }),
    strokeText: (text: string, x: number, y: number) => {
      drawn.push({ op: "stroke", text, x, y });
    },
    fillText: (text: string, x: number, y: number) => {
      drawn.push({ op: "fill", text, x, y });
    },
  };
}

const asContext = (fake: FakeContext): CanvasRenderingContext2D =>
  fake as unknown as CanvasRenderingContext2D;

/* ------------------------------------------------------------------ *
 * The frozen pre-fold shapes. Verbatim from `75f6b26`'s tree — the two
 * local `wrapText` functions as they shipped, one per consumer. They are
 * the reference the owner has to match, in both directions.
 * ------------------------------------------------------------------ */

function legacyWrapMeme(
  context: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  letterSpacing: number,
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (!words.length) return [""];

  const lines: string[] = [];
  let current = words[0] ?? "";

  for (let index = 1; index < words.length; index += 1) {
    const word = words[index] ?? "";
    const nextLine = `${current} ${word}`;
    const measured =
      context.measureText(nextLine).width +
      Math.max(0, nextLine.length - 1) * letterSpacing;

    if (measured <= maxWidth) {
      current = nextLine;
    } else {
      lines.push(current);
      current = word;
    }
  }

  lines.push(current);
  return lines;
}

function legacyWrapWatermark(
  context: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  letterSpacing: number,
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (!words.length) return [""];
  const lines: string[] = [];
  let current = words[0] ?? "";

  for (let index = 1; index < words.length; index += 1) {
    const next = `${current} ${words[index] ?? ""}`;
    const width =
      context.measureText(next).width +
      letterSpacing * Math.max(0, next.length - 1);
    if (width <= maxWidth) {
      current = next;
    } else {
      lines.push(current);
      current = words[index] ?? "";
    }
  }

  lines.push(current);
  return lines;
}

function legacyWidest(
  context: CanvasRenderingContext2D,
  lines: string[],
  letterSpacing: number,
): number {
  return Math.max(
    ...lines.map(
      (line) =>
        context.measureText(line).width +
        Math.max(0, line.length - 1) * letterSpacing,
    ),
    0,
  );
}

function legacyDrawSpaced(
  context: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  letterSpacing: number,
  align: string,
): void {
  const characters = [...text];
  if (!characters.length) {
    return;
  }

  const widths = characters.map(
    (character) => context.measureText(character).width,
  );
  const totalWidth =
    widths.reduce((sum, width) => sum + width, 0) +
    letterSpacing * Math.max(0, characters.length - 1);
  let cursorX = x;

  if (align === "center") {
    cursorX -= totalWidth / 2;
  }

  if (align === "right") {
    cursorX -= totalWidth;
  }

  characters.forEach((character, index) => {
    context.strokeText(character, cursorX, y);
    context.fillText(character, cursorX, y);
    cursorX += (widths[index] ?? 0) + letterSpacing;
  });
}

const CASES: Array<{ label: string; text: string; maxWidth: number; ls: number }> =
  [
    { label: "empty", text: "", maxWidth: 200, ls: 0 },
    { label: "whitespace only", text: "   \t ", maxWidth: 200, ls: 0 },
    { label: "one word, fits", text: "hello", maxWidth: 200, ls: 0 },
    { label: "one word, does not fit", text: "supercalifragilistic", maxWidth: 40, ls: 0 },
    { label: "two words exact fit", text: "ab cd", maxWidth: 40, ls: 0 },
    { label: "sentence", text: "the quick brown fox jumps over the lazy dog", maxWidth: 120, ls: 0 },
    { label: "sentence tracked", text: "the quick brown fox jumps over the lazy dog", maxWidth: 120, ls: 3 },
    { label: "tracking too wide for any line", text: "wide letters here", maxWidth: 30, ls: 12 },
    { label: "negative tracking", text: "tight kerning value", maxWidth: 90, ls: -2 },
    { label: "repeated separators", text: "a  b   c\t\td", maxWidth: 40, ls: 1 },
    { label: "leading and trailing space", text: "  padded text  ", maxWidth: 60, ls: 2 },
    { label: "emoji run", text: "a \u{1F525} b \u{1F525} c", maxWidth: 70, ls: 4 },
    { label: "long single word beyond box", text: "x".repeat(40), maxWidth: 60, ls: 0 },
    { label: "many words", text: Array.from({ length: 30 }, (_, i) => `w${i}`).join(" "), maxWidth: 100, ls: 1 },
  ];

describe("PG-18 arm 1: the text owner is the pre-fold behaviour, not a new guess", () => {
  it("wraps exactly as the meme renderer did", () => {
    for (const testCase of CASES) {
      const legacy = legacyWrapMeme(asContext(fakeContext()), testCase.text, testCase.maxWidth, testCase.ls);
      const owner = wrapTextToWidth(asContext(fakeContext()), testCase.text, testCase.maxWidth, testCase.ls);
      expect(owner, `${testCase.label} @ ${testCase.maxWidth}px ls=${testCase.ls}`).toEqual(legacy);
    }
  });

  it("wraps exactly as the watermark renderer did, which was a different spelling", () => {
    for (const testCase of CASES) {
      const meme = legacyWrapMeme(asContext(fakeContext()), testCase.text, testCase.maxWidth, testCase.ls);
      const watermark = legacyWrapWatermark(asContext(fakeContext()), testCase.text, testCase.maxWidth, testCase.ls);
      const owner = wrapTextToWidth(asContext(fakeContext()), testCase.text, testCase.maxWidth, testCase.ls);
      expect(watermark, `${testCase.label}: the two shipped copies already agreed`).toEqual(meme);
      expect(owner, `${testCase.label}`).toEqual(watermark);
    }
  });

  it("measures a line and a block the way both callers compensated by hand", () => {
    for (const testCase of CASES) {
      const context = fakeContext();
      const lines = wrapTextToWidth(asContext(context), testCase.text, testCase.maxWidth, testCase.ls);
      expect(measureSpacedWidth(asContext(context), testCase.text, testCase.ls)).toBe(
        context.measureText(testCase.text).width +
          Math.max(0, testCase.text.length - 1) * testCase.ls,
      );
      expect(widestSpacedWidth(asContext(context), lines, testCase.ls)).toBe(
        legacyWidest(asContext(context), lines, testCase.ls),
      );
    }
  });

  it("draws each glyph at the same cursor the meme renderer used, stroke then fill", () => {
    for (const testCase of CASES) {
      for (const align of ["left", "center", "right", ""]) {
        const legacy = fakeContext();
        const owner = fakeContext();
        legacyDrawSpaced(asContext(legacy), testCase.text, 100, 40, testCase.ls, align);
        drawSpacedText(asContext(owner), testCase.text, 100, 40, testCase.ls, align);
        expect(owner.drawn, `${testCase.label} align=${align || "(none)"} ls=${testCase.ls}`).toEqual(
          legacy.drawn,
        );
      }
    }
  });

  it("keeps the one difference between the two shipped draws — the empty-text guard — observable", () => {
    // `textWatermark.ts` had no `if (!characters.length) return;` and
    // `textRenderer.ts` did. Both are no-ops on an empty string, so the owner
    // keeps the guard and the answers stay identical; this says so in the
    // runtime rather than in a comment.
    const empty = fakeContext();
    drawSpacedText(asContext(empty), "", 10, 20, 5, "center");
    expect(empty.drawn).toEqual([]);
  });
});

describe("PG-18 arms 2–3: the fold has one owner and the consumers use it", () => {
  it("leaves exactly one file wrapping text to a measured width", () => {
    expect(
      filesMatching(WRAPS_TO_MEASURED_WIDTH),
      `wrap-by-measured-width lives in:\n  ${filesMatching(WRAPS_TO_MEASURED_WIDTH).join("\n  ")}`,
    ).toEqual([OWNER]);
  });

  it("leaves exactly one file doing letterSpacing arithmetic", () => {
    expect(
      filesMatching(USES_LETTER_SPACING_ARITHMETIC),
      `letterSpacing is multiplied somewhere other than the owner:\n  ${filesMatching(USES_LETTER_SPACING_ARITHMETIC).join("\n  ")}`,
    ).toEqual([OWNER]);
  });

  it("leaves exactly one file drawing text per character with an alignment shift", () => {
    expect(
      filesMatching(DRAWS_PER_CHARACTER_WITH_ALIGN),
      `per-character draw lives in:\n  ${filesMatching(DRAWS_PER_CHARACTER_WITH_ALIGN).join("\n  ")}`,
    ).toEqual([OWNER]);
  });

  it("keeps both measured consumers pointed at the owner", () => {
    for (const rel of [MEME, WATERMARK]) {
      const source = read(rel);
      expect(
        source,
        `${rel} must import the shared text engine — a local copy is the defect this arm exists to refuse`,
      ).toContain(`from "../../../shared/lib/canvasUtils.js"`);
      for (const name of ["wrapTextToWidth", "widestSpacedWidth", "drawSpacedText"]) {
        expect(source.includes(`${name}(`), `${rel} calls ${name}`).toBe(true);
      }
      expect(
        /function wrapText\(/.test(source),
        `${rel} declares no local wrap`,
      ).toBe(false);
    }
  });

  it("says what the row's six ways actually measured", () => {
    // The row counted composite sites; the tree counts text drawers, and counts
    // the owner as one of them. Before the fold 16 files held a `fillText` call;
    // two of them were this capability, and they are now one owner plus two
    // consumers. A future edit that changes either number has to change this one
    // deliberately. The redact-brush renderer joined the drawers with the
    // four-tool batch: it paints each region's index label on the preview
    // overlay — single short labels, never wrapped, so the wrap arm below
    // still measures zero. The read wave added two more drawers, both
    // labelling an exported artifact rather than wrapping prose: the color
    // picker's swatch strip prints each HEX under its colour, and the
    // histogram chart prints its axis values — single short labels again,
    // so the wrap arm below still measures zero. The create wave added one
    // more: the before/after combiner prints its two editable labels as
    // pills on the exported frame — single short labels again. The final
    // wave added one more: the barcode generator prints its
    // human-readable line under the bars — a single short label again.
    const drawers = filesMatching((source) => /\.fillText\(/.test(source));
    expect(
      drawers.length,
      `files drawing canvas text (owner included):\n  ${drawers.join("\n  ")}`,
    ).toBe(20);
    expect(drawers).toContain(OWNER);
    expect(
      filesMatching((source) => /\.fillText\(/.test(source), "src/features/").length,
      "features still drawing text of their own",
    ).toBe(19);
    expect(
      filesMatching(WRAPS_TO_MEASURED_WIDTH, "src/features/").length,
      "no feature may re-open the wrap the owner now holds",
    ).toBe(0);
  });
});

describe("PG-18 arm 4: three EXIF parsers is a user-facing choice, not a duplicate", () => {
  const EXTRACT = "src/features/metadata-viewer/lib/metadataExtractor.ts";
  const METHODS = "src/features/metadata-viewer/lib/metadataMethods.ts";

  it("keeps every selector option backed by a dispatch arm and every dispatch arm offered", () => {
    const extract = read(EXTRACT);
    const methods = read(METHODS);

    const options = [...methods.matchAll(/value: MetadataMethod\.(\w+)/g)].map(
      (m) => m[1]!,
    );
    const arms = [...extract.matchAll(/case MetadataMethod\.(\w+):/g)].map(
      (m) => m[1]!,
    );
    const enumMembers = [...extract.matchAll(/^ {2}([A-Z][A-Z0-9_]*): "/gm)].map(
      (m) => m[1]!,
    );

    expect(options, "the selector's options").toEqual([
      "EXIFR",
      "EXIF_READER",
      "EXIFREADER",
    ]);
    expect(arms, "extractMetadata's dispatch arms").toEqual(options);
    expect(
      enumMembers,
      `MetadataMethod members; a parser removed from the enum while the selector still lists it leaves an option that always errors`,
    ).toEqual(["EXIFR", "EXIF_READER", "EXIFREADER"]);
  });

  it("runs exactly one parser per extraction, chosen by the caller", () => {
    const extract = read(EXTRACT);
    for (const call of ["exifr.parse(", "exif(", "ExifReader.load("]) {
      expect(extract.includes(call), `${extract} visits ${call}`).toBe(true);
    }
    // One switch, three arms, no merge: the three outputs are never combined, so
    // "consolidate the three parsers" would delete two of the tool's three modes.
    expect(
      (extract.match(/\bswitch \(/g) ?? []).length,
      "extractMetadata dispatches from one switch",
    ).toBe(1);
    expect(extract).toContain("switch (method)");
  });
});

describe("PG-18 arms 5–6: the framings and the icon containers are different products", () => {
  it("keeps the html presentation frame canvas-drawn and the launcher frame a stock image", () => {
    const frame = read("src/features/html-to-image/lib/htmlToCanvas.ts");
    const launcher = read("src/features/app-icon-generator/components/AppIconPreviewCard.tsx");

    expect(frame).toContain("options.deviceFrame");
    expect(frame).toContain("drawRoundedRect(");
    expect(launcher).toContain("images/android_preview.png");
    expect(launcher).toContain("images/iphone_preview.png");
    expect(launcher).toContain("frameSrc");

    // Neither imports the other, and neither shares a frame module: the row's
    // "device framing twice" is two unrelated answers to two unrelated questions.
    expect(launcher.includes("html-to-image")).toBe(false);
    expect(frame.includes("app-icon")).toBe(false);
  });

  it("keeps the icon zip generator and the ICO container writer apart", () => {
    const androidIos = read("src/features/app-icon-generator/lib/appIconGenerator.ts");
    const ico = read("src/features/ico-converter/lib/icoConverter.ts");

    expect(androidIos).toContain("JSZip");
    for (const needle of ["mipmap", "Contents.json", "iTunesArtwork"]) {
      expect(androidIos.includes(needle), `app-icon writes ${needle}`).toBe(true);
    }
    expect(ico.includes("JSZip")).toBe(false);
    expect(ico.includes("Contents.json")).toBe(false);
    // The reason the two are not one: ICO puts every requested size into a
    // single container — 16 bytes of directory per entry, counted in the header —
    // which is what `PG-33` refused to turn into N downloads.
    expect(ico).toContain("images.length & 0xff");
    expect(ico).toContain("16 * images.length");
    expect(androidIos.includes("icoConverter")).toBe(false);
    expect(ico.includes("appIconGenerator")).toBe(false);
  });
});

describe("PG-18 arm 7: the census is not vacuous", () => {
  const MUTANTS: Array<{
    label: string;
    rel: string;
    source: string;
    detects: (source: string) => boolean;
    name: string;
  }> = [
    {
      label: "M1 a feature re-opens the measured wrap",
      name: "WRAPS_TO_MEASURED_WIDTH",
      rel: "src/features/planted/hooks/usePlantedProbe.ts",
      detects: WRAPS_TO_MEASURED_WIDTH,
      source: `
function splitIntoLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number) {
  const parts = text.split(/\\s+/).filter(Boolean);
  const out: string[] = [];
  let line = "";
  for (const part of parts) {
    const candidate = line ? line + " " + part : part;
    if (ctx.measureText(candidate).width <= maxWidth) line = candidate;
    else { out.push(line); line = part; }
  }
  return out;
}
`,
    },
    {
      label: "M2 a feature hand-writes the letterSpacing compensation again",
      name: "USES_LETTER_SPACING_ARITHMETIC",
      rel: "src/features/planted/lib/plantedProbe.ts",
      detects: USES_LETTER_SPACING_ARITHMETIC,
      source: `
const trackedWidth = (ctx: CanvasRenderingContext2D, line: string, letterSpacing: number) =>
  ctx.measureText(line).width + letterSpacing * Math.max(0, line.length - 1);
`,
    },
    {
      label: "M3 a feature re-splits the per-character draw",
      name: "DRAWS_PER_CHARACTER_WITH_ALIGN",
      rel: "src/features/planted/lib/plantedDraw.ts",
      detects: DRAWS_PER_CHARACTER_WITH_ALIGN,
      source: `
function paint(ctx: CanvasRenderingContext2D, text: string, align: string, letterSpacing: number) {
  const characters = [...text];
  let cursorX = align === "center" ? -letterSpacing : 0;
  characters.forEach((character) => {
    ctx.strokeText(character, cursorX, 0);
    ctx.fillText(character, cursorX, 0);
    cursorX += letterSpacing;
  });
}
`,
    },
  ];

  for (const mutant of MUTANTS) {
    it(`${mutant.label} (${mutant.name}) is found by the same scan`, () => {
      expect(
        mutant.detects(mutant.source),
        `${mutant.label}: the shape scan no longer claims a hand-written copy — the arm is blind`,
      ).toBe(true);
      // …and the real tree still has exactly the owner for that shape, so the
      // mutant is a difference in code, not a difference in how the scan is read.
      expect(filesMatching(mutant.detects)).toEqual([OWNER]);
    });
  }

  it("refuses a selector option that lost its parser", () => {
    const extract = read("src/features/metadata-viewer/lib/metadataExtractor.ts");
    const methods = read("src/features/metadata-viewer/lib/metadataMethods.ts");
    const dropped = methods.replace(
      /value: MetadataMethod\.EXIFREADER,/,
      "",
    );
    const options = [...dropped.matchAll(/value: MetadataMethod\.(\w+)/g)].map(
      (m) => m[1]!,
    );
    const arms = [...extract.matchAll(/case MetadataMethod\.(\w+):/g)].map(
      (m) => m[1]!,
    );
    expect(
      options,
      "dropping one option from a three-mode selector while the parser stays is a product change, and this arm makes it visible",
    ).not.toEqual(arms);
  });
});
