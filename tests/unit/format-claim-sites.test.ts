import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";
import {
  ACCEPTED_IMAGE_FORMATS,
  BASIC_IMAGE_FORMATS,
  uploadFormatsHint,
} from "../../src/shared/lib/fileValidation.js";

/**
 * IN-11 §9 / `reports/87`: the format sentence, guarded as an inventory.
 *
 * The phase's product answer is in `docs/terminology.md` — three kinds of claim
 * wear the word "supported", nothing was widened on a MIME list, and the two
 * sentences wider than the trio are now measured at their own routes. What this
 * file protects is the *shape* of that result, because the failure mode of a
 * measured contract is that the measurement is forgotten and the copy drifts
 * back to a guess:
 *
 * - A new hand-typed format list in a component would be a user-facing promise
 *   with no owner and no proof. Refused by file set.
 * - A wider list added to a *third* site, without that route being driven
 *   through the per-format matrix, is precisely the blanket pass §9 forbids. The
 *   set of wide sites is therefore *derived by scanning the components*, never
 *   written down here — a hand-written list would stay green while the copy grew.
 *   Every hint call is matched on its whole argument too, so
 *   `uploadFormatsHint([...ACCEPTED_IMAGE_FORMATS, "TIFF"])` lands as a sentence
 *   this census cannot name rather than as a pass.
 * - The two refusals (HEIC/AVIF unmeasured; `JPG` vs `JPEG` left alone) live in
 *   prose, and prose rots. The last block pins that the reasoning is still written
 *   down, which is how `toolRelationships` pins its refused tags.
 *
 * `reports/87` §10 runs six kills and one inert control against this file.
 */

const ROOT = join(__dirname, "..", "..");

const srcFiles = (dir: string): string[] => {
  const out: string[] = [];
  const walk = (d: string): void => {
    for (const name of readdirSync(d)) {
      const p = join(d, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (p.endsWith(".tsx") || p.endsWith(".ts")) out.push(p);
    }
  };
  walk(join(ROOT, dir));
  return out;
};

const read = (rel: string): string => readFileSync(join(ROOT, rel), "utf8");

/** Occurrences, not membership: a 12-site census cannot be met by one file. */
const count = (text: string, needle: string): number => {
  let n = 0;
  let i = text.indexOf(needle);
  while (i >= 0) {
    n += 1;
    i = text.indexOf(needle, i + needle.length);
  }
  return n;
};

const countRe = (text: string, source: string): number =>
  [...text.matchAll(new RegExp(source, "g"))].length;

/**
 * The argument is matched strictly on purpose. A site that wrote
 * `uploadFormatsHint([...ACCEPTED_IMAGE_FORMATS, "TIFF"])` keeps every loose
 * substring alive while promising something no validator enforces — so it must
 * fall out of the census as an *unnamed* sentence, which is what the totals arm
 * below turns red.
 */
const CALL_SHAPES = {
  bare: "uploadFormatsHint\\(\\s*\\)",
  six: "uploadFormatsHint\\(\\s*ACCEPTED_IMAGE_FORMATS\\s*\\)",
  seven: "uploadFormatsHint\\(\\s*METADATA_IMAGE_FORMATS\\s*\\)",
  compressor:
    "uploadFormatsHint\\(\\s*COMPRESSOR_IMAGE_FORMATS\\s*\\)",
};

/** Every component, not just `src/features`. */
const featureTsx = srcFiles("src")
  .filter((f) => f.endsWith(".tsx"))
  .map((file) => relative(ROOT, file).split(sep).join("/"));

describe("the dropzone format-claim inventory", () => {
  // A format sentence rendered from a shared component is still a promise to the
  // user, and it must not be able to leave the census by moving directory. `.tsx`
  // only — a call inside a `.ts` builder is source data, not copy.

  it("is fourteen sentences, in exactly five shapes", () => {
    const buckets = { bare: 0, six: 0, seven: 0, compressor: 0, clickHint: 0 };
    for (const rel of featureTsx) {
      const text = read(rel);
      buckets.bare += countRe(text, CALL_SHAPES.bare);
      buckets.six += countRe(text, CALL_SHAPES.six);
      buckets.seven += countRe(text, CALL_SHAPES.seven);
      buckets.compressor += countRe(text, CALL_SHAPES.compressor);
      // `DROPZONE_CLICK_HINT` also appears in each file's import line, and an
      // import is not a promise. Count the rendered form.
      buckets.clickHint += count(text, "{DROPZONE_CLICK_HINT}");
    }
    expect(buckets, "11 trio sentences, one six, one seven, one compressor seven").toEqual({
      bare: 8,
      six: 1,
      seven: 1,
      compressor: 1,
      clickHint: 3,
    });
    expect(buckets.bare + buckets.six + buckets.seven + buckets.compressor + buckets.clickHint).toBe(14);
    // And nothing renders a hint this census has no row for: every call site in a
    // component is one of the four argument shapes above.
    expect(
      featureTsx.reduce((sum, rel) => sum + countRe(read(rel), "uploadFormatsHint\\("), 0),
      "11 hint calls, all of them classified"
    ).toBe(buckets.bare + buckets.six + buckets.seven + buckets.compressor);
  });

  it("names formats in exactly one feature component", () => {
    // A format list written as string literals inside a component is a promise
    // with no owner. Eleven of the fourteen sentences come from the shared
    // builder — three of those eleven hand it a derived list instead of the trio
    // — and the other three are the click hint; `metadata-viewer` keeps a local
    // list because its picker really is wider than the allow-list, and arm 4 of
    // the next block pins that it is paired with a local `accept`.
    const hitters: string[] = [];
    for (const file of featureTsx) {
      const rel = relative(ROOT, file).split(sep).join("/");
      if (/"(PNG|JPG|JPEG|WebP|GIF|BMP|SVG|TIFF|HEIC|HEIF|AVIF)",/.test(read(rel))) {
        hitters.push(rel);
      }
    }
    expect(hitters, "no new hand-typed format list in a component").toEqual([
      "src/features/metadata-viewer/components/MetadataPreviewEmptyState.tsx",
    ]);
  });

  it("quotes the validator's own boundary in the six-format sentence", () => {
    // `lowres-generator`'s list is the derived one *by reference*, so it cannot
    // drift from `isValidImage`. That reference is the whole reason this site is
    // allowed to say six: the sentence and the predicate are the same data.
    const text = read("src/features/lowres-generator/components/LowResEmptyState.tsx");
    expect(text).toContain("uploadFormatsHint(ACCEPTED_IMAGE_FORMATS)");
    // The reference has to be the *whole* argument. `uploadFormatsHint([...list,
    // "TIFF"])` keeps the substring above true while saying something the
    // validator does not enforce, so the promise is checked at its boundary too.
    expect(text, "the six-format site passes the derived list and nothing else")
      .toMatch(/uploadFormatsHint\(ACCEPTED_IMAGE_FORMATS\)\s*\}/);
    expect(ACCEPTED_IMAGE_FORMATS).toHaveLength(6);
    expect(uploadFormatsHint(ACCEPTED_IMAGE_FORMATS)).toBe(
      "JPEG, PNG, WebP, GIF, BMP, SVG supported (max 20 MB)"
    );
  });
});

describe("no wider claim without its own measurement", () => {
  const matrix = read("tests/tools/format-matrix.spec.ts");

  /**
   * Sites whose rendered list is longer than the trio, *derived from the source*.
   * This used to be a hand-written array, which is the weakest kind of invariant:
   * adding a third wide site leaves the array (and therefore the pairing arm)
   * untouched and green. Now a new `uploadFormatsHint(<wide list>)` call in any
   * component changes this set, and the route it lives on has to be measured.
   */
  const WIDE_CALL =
    /uploadFormatsHint\((ACCEPTED_IMAGE_FORMATS|METADATA_IMAGE_FORMATS|COMPRESSOR_IMAGE_FORMATS)\)/;
  const wideRoutes = featureTsx
    .map((file) => relative(ROOT, file).split(sep).join("/"))
    .filter((rel) => WIDE_CALL.test(read(rel)))
    .map((rel) => {
      const featureDir = /^src\/features\/([^/]+)\//.exec(rel)?.[1];
      expect(featureDir, `${rel} is on a feature route`).toBeDefined();
      return `/${featureDir as string}`;
    })
    .filter((route, i, all) => all.indexOf(route) === i)
    .sort();

  it("measures every route that claims more than the trio", () => {
    // The invariant §9 asked for: a blanket pass from one surface to another is
    // not allowed to accumulate silently. Three routes claim more than the trio,
    // all driven through the per-format matrix. Adding a fourth wide site
    // without its own rows makes this red; so does deleting a row set.
    expect(wideRoutes, "derived from the components, not from an array here").toEqual([
      "/image-compressor",
      "/lowres-generator",
      "/metadata-viewer",
    ]);
    for (const route of wideRoutes) {
      expect(matrix, `${route} is driven per format`).toContain(`openRoute(page, "${route}")`);
    }
    expect(
      count(matrix, "for (const row of"),
      "one per-format loop per wide site, plus palette's trio"
    ).toBeGreaterThanOrEqual(wideRoutes.length);
    expect(
      count(matrix, "for (const row of ROWS"),
      "palette, lowres, metadata, compressor"
    ).toBe(4);
    for (const route of [
      "/color-palette-extractor",
      "/image-compressor",
      "/lowres-generator",
      "/metadata-viewer",
    ]) {
      expect(matrix, `${route} is driven per format`).toContain(`openRoute(page, "${route}")`);
    }
  });

  it("proves the six-format site at its own route, all six labels", () => {
    // The rows are shared data (`ROWS`, declared for the palette surface) and the
    // lowres block iterates them, so what this arm can honestly claim is the
    // pairing: every name of the six-format sentence is a row, *and* the lowres
    // block runs those rows at its own route. Neither half alone is the proof;
    // the blanket pass §9 refuses would be one block standing in for both.
    const start = matrix.indexOf('test.describe("the six-format copy site: lowres-generator"');
    expect(start, "the lowres block exists").toBeGreaterThan(-1);
    const block = matrix.slice(start);
    expect(block, "at its own route").toContain('openRoute(page, "/lowres-generator")');
    expect(block).toContain("for (const row of ROWS)");

    const rowsStart = matrix.indexOf("const ROWS: FormatRow[] = [");
    expect(rowsStart, "the row table exists").toBeGreaterThan(-1);
    const rows = matrix.slice(rowsStart, matrix.indexOf("];", rowsStart));
    for (const label of ACCEPTED_IMAGE_FORMATS) {
      expect(
        count(rows, `{ label: "${label}"`),
        `${label} is a measured row, not a borrowed pass`
      ).toBe(1);
    }

    // The claim that only this tool's surface can make: the canvas it exports is
    // readable, i.e. not a tainted draw. Format lists cannot express that.
    expect(block).toContain("getImageData");
    expect(block).toContain("opaque");
  });

  it("proves the compressor's seven-name site at its own route", () => {
    // EX-01 widened the shared validator's six by exactly one type (AVIF) through
    // a *local derived list*, not the shared allow-list. The same three facts
    // metadata-viewer had to show: the sentence is `[...ACCEPTED, "AVIF"]` by
    // reference, the picker offers AVIF in its own `accept`, and the route is
    // driven through the matrix with its own block.
    const lib = read("src/features/image-compressor/lib/compressorFormats.ts");
    expect(lib).toContain("...ACCEPTED_IMAGE_FORMATS");
    expect(lib, "the one added type is AVIF, spelled as the browser spells it").toMatch(
      /\.\.\.ACCEPTED_IMAGE_FORMATS,\s*\n?\s*"AVIF",/,
    );
    expect(lib).toContain("image/avif");

    const hint = read("src/features/image-compressor/components/CompressorEmptyState.tsx");
    expect(hint).toContain("uploadFormatsHint(COMPRESSOR_IMAGE_FORMATS)");

    const start = matrix.indexOf('test.describe("the seven-format copy site: image-compressor"');
    expect(start, "the compressor block exists").toBeGreaterThan(-1);
    expect(matrix.slice(start)).toContain('openRoute(page, "/image-compressor")');
  });

  it("keeps the seven-name site's local list paired with a local accept", () => {
    // `metadata-viewer` may name containers the allow-list rejects only while the
    // picker really offers them; a list wider than the `accept` attribute would
    // be a promise about a file the user cannot even choose.
    const formatting = read("src/features/metadata-viewer/lib/metadataFormatting.ts");
    const accept =
      /METADATA_IMAGE_ACCEPT_ATTRIBUTE =\s*\n?\s*"([^"]+)"/.exec(formatting)?.[1] ?? "";
    expect(accept.split(",").length).toBe(10);
    for (const ext of [".tif", ".tiff", ".heic", ".heif", ".avif"]) {
      expect(accept, `${ext} is offered`).toContain(ext);
    }
    expect(accept, "BMP and SVG are not offered, whatever the MIME predicate would take")
      .not.toContain("bmp");

    const hook = read("src/features/metadata-viewer/hooks/useMetadataViewer.ts");
    expect(hook).toContain("inputAccept: METADATA_IMAGE_ACCEPT_ATTRIBUTE");
  });

  it("has a real TIFF, because a name with no fixture cannot be proved", () => {
    const tiff = read("src/features/metadata-viewer/components/MetadataPreviewEmptyState.tsx");
    expect(tiff).toContain('"TIFF"');
    const fixture = read("tests/fixtures/imageFormatFixtures.ts");
    expect(fixture).toContain("export function buildProbeTiff");
    expect(fixture).toContain('name: "probe.tiff"');
    expect(fixture).toContain('mimeType: "image/tiff"');
    expect(read("tests/tools/format-matrix.spec.ts")).toContain("metadataProbeTiff()");
  });
});

describe("the refusals stay written down", () => {
  const docs = read("docs/terminology.md");
  // The doc is hard-wrapped, so a phrase may span a newline. Flatten before
  // matching: these arms pin that the *reasoning* survives, not that it was
  // wrapped at the same column.
  const docsFlat = docs.replace(/\s+/g, " ");

  it("still calls HEIC and AVIF unmeasured, in the sentence that names them", () => {
    // Non-vacuous by construction: both names must appear in the same line as the
    // refusal. A doc that quietly drops the clause, or drops one name, is red.
    const refusal = docs
      .split(/\r?\n/)
      .find((line) => line.includes("HEIC and AVIF stay unmeasured"));
    expect(refusal, "the refusal line exists").toBeDefined();
    expect(refusal).toContain("HEIC");
    expect(refusal).toContain("AVIF");
    expect(docsFlat).toContain("an unmeasured change of the same kind that adding one would be");
  });

  it("still records one format, two spellings as a decision", () => {
    expect(docsFlat).toContain("One format, two spellings, deliberately");
    expect(docsFlat).toContain("consolidation must not change visible text");
    expect(BASIC_IMAGE_FORMATS).toEqual(["PNG", "JPG", "WebP"]);
    expect(ACCEPTED_IMAGE_FORMATS[0]).toBe("JPEG");
  });

  it("records the TIFF preview limit as a product risk, not a wording fix", () => {
    // The measurement found a real gap next to a true claim: metadata reads, the
    // preview cannot draw. Keeping that visible in the doc is what stops a later
    // phase from "fixing" it by editing the sentence.
    expect(docs).toContain("EV-147");
    expect(docs).toContain("naturalWidth");
  });
});
