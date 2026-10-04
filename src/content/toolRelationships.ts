/**
 * IN-10 (mandate HD-05): which tools genuinely lead to which.
 *
 * Authored, and deliberately **not** derived from the catalogue. `reports/78`
 * measured the alternative first and rejected it: tag overlap cannot be the
 * signal, because `generator` sits on 11 tools and `converter` on 9, so an
 * overlap-ranked resolver answers "related" with the whole category — and the
 * only pairs surviving a ≥2-overlap threshold are same-category pairs the
 * category already names. What *does* discriminate is a tag shared by exactly
 * two tools. Nine such tags exist; five name a real job family and four name a
 * homonym or an incidental verb (`mosaic`: pixelation vs emoji tiles; `offline`:
 * a runtime property, not a relationship; `brand`: logo parody vs photo
 * protection; `export`: a verb every tool has). Only the five are here, in both
 * directions, because all five relate tools that do the same job to the same
 * kind of input — none of them is a "next step" claim, which would need its own
 * evidence per edge.
 *
 * Keys and values are `ToolDefinition.id`, never `href`: the id is the
 * registry's stable identity and the href is a routing detail. `tests/unit/`
 * pins that every key and every target names a real tool, that the table is
 * symmetric, and that no edge was added or dropped without the test saying so.
 */
export type ToolRelationTable = Readonly<
  Record<string, readonly string[]>
>;

export const toolRelationships: ToolRelationTable = {
  // `overlay` — both put a fixed text/graphic overlay on the user's own photo.
  "statistic-frame": ["wasted"],
  wasted: ["statistic-frame"],
  // `metadata` — both inspect an image and change nothing.
  metadata: ["color-palette-extractor"],
  "color-palette-extractor": ["metadata"],
  // `template` — both are "pick a template, fill its fields".
  pokemoncard: ["meme-generator"],
  "meme-generator": ["pokemoncard"],
  // `app icon` — the same deliverable for the two platforms that ask for it.
  "ico-converter": ["app-icon-generator"],
  "app-icon-generator": ["ico-converter"],
  // `terminal` — the same job in two output encodings.
  "image-to-ascii": ["image-to-ansi-art"],
  "image-to-ansi-art": ["image-to-ascii"],
};
