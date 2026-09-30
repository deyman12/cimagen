import { readFileSync, readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";

import { describe, expect, it } from "vitest";

import { IMAGE_EXPORT_FORMATS } from "../../src/shared/lib/exportTypes.js";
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
 */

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

// A private copy of the list, however it is declared or wrapped. An open bracket is
// required so that a longer list merely *containing* this run (ascii: txt,png,jpg,webp)
// is not mistaken for a duplicate of it.
const PRIVATE_COPY = /\[\s*\["png",\s*"PNG"\],\s*\["jpg",\s*"JPG"\],\s*\["webp",\s*"WEBP"\],\s*\]/;

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...sourceFiles(full));
    else if (/\.tsx?$/.test(entry.name)) out.push(full);
  }
  return out;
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
    const owners = sourceFiles(join(__dirname, "..", "..", "src"))
      .filter((file) => PRIVATE_COPY.test(readFileSync(file, "utf8")))
      .map((file) => relative(join(__dirname, "..", ".."), file).split(sep).join("/"));
    expect(owners).toEqual(["src/shared/lib/exportTypes.ts"]);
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
      const text = readFileSync(join(__dirname, "..", "..", card), "utf8");
      expect(text, card).toContain(
        'import { IMAGE_EXPORT_FORMATS as EXPORT_FORMATS } from "../../../shared/lib/exportTypes.js";',
      );
    }
  });
});
