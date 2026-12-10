// IN-02 (PG-11, HD-04): the category model in the data.
//
// The measured starting point: `ToolDefinition` had seven keys and no category,
// so the catalogue was 29 flat cards and the only grouping signal a reader had
// was the tag list. The labels themselves are the owner's (HD-04: Create /
// Convert / Edit / Read / Encode), which is why they are pinned here as *data*
// rather than derived from anything: this ledger is the record of which tool the
// taxonomy puts where, and the failure a future tool hits if it is added without
// a decision.
//
// What this layer can prove and what it cannot. It can prove the field exists,
// is one of the five labels for every entry, covers every label, and was added
// without disturbing the array order (the authored order is what the shuffle
// replays, so an accidental reorder here would silently change the homepage). It
// cannot prove the page RENDERS one sticky filter pill per category in
// `TOOL_CATEGORY_ORDER`, or that a category word ranks its own tools — those are
// DOM-order and score-order claims, so they live in
// tests/smoke/home-categories.spec.ts.
//
// The owner redesign renamed the fifth label from "Stylize" to "Encode" (owner call):
// the seven tools under it all turn an image into another encoding (ASCII,
// ANSI, pixel, emoji, line art, duotone, low-res), and the homepage filter now
// says so. The assignments below are otherwise untouched.
import { describe, expect, it } from "vitest";

import { tools } from "../../src/content/tools.js";
import {
  TOOL_CATEGORY_ORDER,
  type ToolCategory,
} from "../../src/shared/types/toolTypes.js";

/** id -> category, as assigned under HD-04. Array order is the authored order. */
const TAXONOMY: [string, ToolCategory][] = [
  ["thumbnail", "Create"],
  ["statistic-frame", "Create"],
  ["duotone", "Encode"],
  ["metadata", "Read"],
  ["blackpink", "Create"],
  ["wasted", "Create"],
  ["phlogo", "Create"],
  ["bluearchive-logo", "Create"],
  ["paperwriter", "Create"],
  ["pokemoncard", "Create"],
  ["ico-converter", "Convert"],
  ["pdf-converter", "Convert"],
  ["svg-converter", "Convert"],
  ["lowres-generator", "Encode"],
  ["ocr-reader", "Read"],
  ["app-icon-generator", "Convert"],
  ["image-to-ascii", "Encode"],
  ["image-to-pixel", "Encode"],
  ["color-palette-extractor", "Read"],
  ["image-to-emoji-mosaic", "Encode"],
  ["image-to-line-art", "Encode"],
  ["image-to-ansi-art", "Encode"],
  ["image-upscaler", "Edit"],
  ["image-compressor", "Edit"],
  ["image-resizer", "Edit"],
  ["image-splitter", "Edit"],
  ["redact-brush", "Edit"],
  ["collage-maker", "Create"],
  ["qr-code-studio", "Encode"],
  ["image-adjust", "Edit"],
  ["html-to-image", "Convert"],
  ["face-blur", "Edit"],
  ["advanced-cropper", "Edit"],
  ["meme-generator", "Create"],
  ["watermark-tool", "Edit"],
  ["background-remover", "Edit"],
  ["pdf-to-image", "Convert"],
  ["heic-to-jpg", "Convert"],
  ["gif-maker", "Convert"],
  ["video-frame-extractor", "Convert"],
  ["image-diff-checker", "Read"],
  ["color-picker", "Read"],
  ["image-histogram", "Read"],
  ["screenshot-beautifier", "Create"],
  ["before-after-combiner", "Create"],
  ["passport-photo-maker", "Create"],
  ["background-blur", "Edit"],
  ["color-splash", "Encode"],
  ["photo-filters", "Encode"],
  ["barcode-generator", "Encode"],
];

const authoredIds = TAXONOMY.map(([id]) => id);

describe("tool category ledger", () => {
  it("keeps every catalogue entry, in the authored order", () => {
    expect(tools).toHaveLength(TAXONOMY.length);
    expect(
      tools.map((tool) => tool.id),
      "adding `category` must not have reordered the array",
    ).toEqual(authoredIds);
  });

  it("assigns each tool exactly the HD-04 category", () => {
    const actual = tools.map((tool) => [tool.id, tool.category] as const);
    expect(actual).toEqual(TAXONOMY);
  });

  it("uses no label outside the declared order, and leaves no label empty", () => {
    const used = new Set(tools.map((tool) => tool.category));
    expect([...used].sort()).toEqual([...TOOL_CATEGORY_ORDER].sort());
    // The grouping drops an empty category, so a label nobody uses is a
    // taxonomy decision that was never carried out, not a render bug.
    for (const category of TOOL_CATEGORY_ORDER) {
      expect(
        tools.filter((tool) => tool.category === category).length,
        `${category} has tools`,
      ).toBeGreaterThan(0);
    }
  });

  it("keeps the group sizes the taxonomy was approved with", () => {
    const counts = TOOL_CATEGORY_ORDER.map(
      (category) =>
        [category, tools.filter((tool) => tool.category === category).length] as const,
    );
    expect(Object.fromEntries(counts)).toEqual({
      Create: 13,
      Convert: 9,
      Edit: 11,
      Read: 6,
      Encode: 11,
    });
  });

  it("derives each group in authored order, not by re-sorting", () => {
    // The page filters the incoming (possibly shuffled) array per category, so
    // the data-side half of that promise is that a category's tools are a
    // subsequence of the authored array. Sorting here would make the homepage
    // order independent of the shuffle and the two would quietly disagree.
    for (const category of TOOL_CATEGORY_ORDER) {
      const inCatalogue = tools
        .filter((tool) => tool.category === category)
        .map((tool) => tool.id);
      expect(
        authoredIds.filter((id) => inCatalogue.includes(id)),
        `${category} follows the array`,
      ).toEqual(inCatalogue);
    }
  });
});
