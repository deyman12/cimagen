import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * PG-31: every shipped tool has exactly one spec whose subject is that tool.
 *
 * The census this replaces is `reports/105` §5: 19 of 31 tools had an owning
 * browser spec, and the 12 that did not were covered *as specimens* — a route
 * `shared-export-card` counts a box on, a route `format-matrix` feeds a decoder,
 * a route `a11y-floor` walks. All of those stayed green while the tool itself was
 * broken, because none of them asked whether the tool's own parameter changed the
 * file it exports. Twelve per-tool specs now do (`tests/tools/<slug>.spec.ts`),
 * each built on `tests/helpers/artifact.ts` so the claim is read out of the
 * exported pixels rather than out of a status line.
 *
 * This guard is the structural half of the lesson, and it is deliberately dumb: it
 * does not judge what a spec asserts (only a browser can), only that a tool cannot
 * ship without an owner. A new `src/features/<slug>` directory with no owning spec
 * fails here, which is exactly what let twelve tools ship unowned once.
 *
 * Seven owners carry a shorter name than their feature. The alias table is the
 * record of that, and limb 3 below refuses to let it drift: an alias for a feature
 * that no longer exists, or a differently-named owner that was never declared, both
 * fail. The table is not allowed to become the file-name list PG-30 found hiding in
 * its own guard — every entry here is checked against `src/features` in both
 * directions.
 */

const ROOT = join(__dirname, "..", "..");
const FEATURES_DIR = join(ROOT, "src", "features");
const TOOLS_DIR = join(ROOT, "tests", "tools");

/** Feature directory → spec basename, for the seven that are not `<slug>.spec.ts`. */
const ALIASES: Record<string, string> = {
  "app-icon-generator": "app-icon",
  "color-palette-extractor": "palette",
  "image-upscaler": "upscaler",
  "lowres-generator": "lowres",
  "meme-generator": "meme",
  "ocr-reader": "ocr",
  "watermark-tool": "watermark",
};

/** The pinned census: the roadmap's Stage 3 closed at 32 tools; the
 * four-tool batch (image-splitter, redact-brush, collage-maker,
 * qr-code-studio) raised it to 36; the converter wave (pdf-to-image,
 * heic-to-jpg, gif-maker, video-frame-extractor) raised it to 40; the
 * read wave (image-diff-checker, color-picker, image-histogram) raised
 * it to 43; the create wave (screenshot-beautifier, before-after-combiner,
 * passport-photo-maker) raised it to 46; the final wave (background-blur,
 * color-splash, photo-filters, barcode-generator) raised it to 50. */
const TOOL_COUNT = 50;

function featureSlugs(): string[] {
  return readdirSync(FEATURES_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
}

function ownerFile(slug: string): string {
  return join(TOOLS_DIR, `${ALIASES[slug] ?? slug}.spec.ts`);
}

describe("tool spec coverage (PG-31)", () => {
  const slugs = featureSlugs();

  it("has the pinned number of tools, and every one of them has an owner", () => {
    expect(slugs.length, `src/features has ${slugs.length} tools`).toBe(TOOL_COUNT);

    const unowned = slugs.filter((slug) => !existsSync(ownerFile(slug)));
    expect(
      unowned,
      `tools with no owning spec in tests/tools: ${unowned.join(", ")}`
    ).toEqual([]);
  });

  it("names the tool's own route inside its owning spec", () => {
    const blind = slugs.filter((slug) => {
      const text = readFileSync(ownerFile(slug), "utf8");
      return !text.includes(`"/${slug}"`);
    });
    expect(
      blind,
      `owning specs that never drive /<their own route>: ${blind.join(", ")}`
    ).toEqual([]);
  });

  it("keeps the alias table honest in both directions", () => {
    // Every alias points at a feature that still exists…
    const ghost = Object.keys(ALIASES).filter((slug) => !slugs.includes(slug));
    expect(ghost, `aliases for features that are gone: ${ghost.join(", ")}`).toEqual(
      [],
    );

    // …and every owner that is not named after its feature is declared here.
    const undeclared = slugs.filter(
      (slug) =>
        ALIASES[slug] === undefined &&
        !existsSync(join(TOOLS_DIR, `${slug}.spec.ts`)),
    );
    expect(
      undeclared,
      `owners with a different filename and no alias entry: ${undeclared.join(", ")}`
    ).toEqual([]);

    const targets = Object.values(ALIASES);
    expect(
      new Set(targets).size,
      "one owner per tool — an alias shared by two features proves nothing"
    ).toBe(targets.length);
  });
});
