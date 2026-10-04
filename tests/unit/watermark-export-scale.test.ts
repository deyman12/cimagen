import { readFileSync, readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * PG-15 defect 2: the watermark tool's batch ZIP ignored the Scale select that
 * sits in the same card as the button that produces it, because the resize
 * lived inside `exportSingle` and `exportBatchWatermark` never saw it. The fix
 * is one helper both export paths call.
 *
 * A source census rather than a render test, for the reason
 * `per-format-export-flag.test.ts` states: the repo has no React renderer, and
 * `scaleCanvas` needs a `document` anyway. What is provable at this layer is
 * **ownership** — that only one place turns a multiplier into pixel size, and
 * that each export path hands *its own* multiplier to it. The behaviour itself
 * is measured at the artifact layer, where the claim actually lives: two
 * `tests/tools/watermark.spec.ts` tests read the PNG `IHDR` of a 2x single
 * download and of the 2x ZIP entries.
 *
 * The arms are argument-level on purpose. `containing("scaleCanvas")` alone
 * would still pass if a call site handed the helper the wrong number — which is
 * the exact shape of the bug being fixed, since the batch path passed no number
 * at all.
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
const FEATURE = sourceFiles(join(ROOT, "src/features/watermark-tool")).map(
  (file) => ({
    rel: relative(ROOT, file).split(sep).join("/"),
    text: readFileSync(file, "utf8").replace(/\r\n/g, "\n"),
  }),
);

const read = (rel: string): string => {
  const found = FEATURE.find((f) => f.rel === rel);
  if (!found) throw new Error(`no such source file: ${rel}`);
  return found.text;
};
const containing = (needle: string): string[] =>
  FEATURE.filter((f) => f.text.includes(needle)).map((f) => f.rel);

const UTILS = "src/features/watermark-tool/lib/editorLayerUtils.ts";
const HOOK = "src/features/watermark-tool/hooks/useWatermarkEditor.ts";
const BATCH = "src/features/watermark-tool/lib/batchWatermark.ts";
const TYPES = "src/features/watermark-tool/lib/watermarkTypes.ts";

describe("watermark export scale: one helper, both export paths", () => {
  it("the walk sees the feature, so a broken glob cannot pass by finding nothing", () => {
    expect(FEATURE.length).toBeGreaterThan(15);
    expect(FEATURE.filter((f) => f.rel.includes("/lib/")).length).toBeGreaterThan(6);
  });

  it("the resize is defined once and called by exactly the two export paths", () => {
    expect(containing("scaleCanvas(").sort()).toEqual([BATCH, HOOK, UTILS].sort());
  });

  it("each path hands the helper its own multiplier, by name", () => {
    // The single-image export reads the state directly; the batch export has to
    // carry it across the library boundary. Pinning the arguments is what makes
    // "wired to the wrong number" fail here instead of only in a browser.
    expect(read(HOOK)).toContain("scaleCanvas(base, scaleMultiplier)");
    expect(read(BATCH)).toContain("scaleCanvas(composite, options.scale || 1)");
  });

  it("the multiplier crosses the option boundary and is declared", () => {
    expect(read(HOOK)).toContain("scale: scaleMultiplier,");
    expect(read(BATCH)).toContain("options.scale");
    expect(read(TYPES)).toMatch(/scale\?: number;/);
  });

  it("no call site re-derives the export size by hand any more", () => {
    // The pre-state: `exportSingle` computed `Math.round(base.width *
    // scaleMultiplier)` inline and the batch path had no equivalent at all. A
    // second copy appearing here is how the two outputs diverge again.
    expect(containing("* scaleMultiplier")).toEqual([]);
    expect(containing("Math.round(base.width").length).toBe(0);
  });

  it("a 1x export returns the composite untouched, which is the byte-freeze at the default", () => {
    // The batch path used to encode the renderer's canvas directly. Routing it
    // through a resample at the default multiplier would re-encode every 1x
    // download through a new canvas; the guard is what makes the common path
    // unchanged rather than merely equivalent-looking.
    expect(read(UTILS)).toContain(
      "if (width === source.width && height === source.height) {",
    );
  });
});
