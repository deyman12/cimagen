import { readFileSync, readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";

import {
  createElement,
  type FunctionComponent,
  type ReactNode,
} from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

/**
 * PG-29: the export card's *button* has one owner
 * (`src/shared/ui/ExportActionButton.tsx`), the layer PG-09 deliberately left.
 *
 * The census (grep over the 26 export surfaces, then re-checked at the browser
 * in `shared-export-button.spec.ts`) found the same action authored three ways:
 * **16** small `px-4 py-2 rounded-lg`, **5** files at a 2px `px-4 py-2.5` drift,
 * and **3** converters (`app-icon`, `ico`, `svg`) at a byte-identical full-width
 * `px-6 py-3 rounded-xl font-semibold`. The label colour was driven two ways —
 * `text-white` in the class on most, `color:"#ffffff"` in an inline style on
 * bluearchive — and the `disabled ? var(--bg-tertiary) : var(--color-primary-600)`
 * background was hand-recomputed per card (`ocr`, `metadata`, `pdf`) while
 * everyone else faded with `disabled:opacity-50`. Two cards had already extracted
 * a local button (`ExportButton`, `ActionButton`), proving the shape is worth
 * owning. The disabled pair is now the owner's own behaviour, so no card writes it
 * again; the three measured axes (`tone`, `size`, `fullWidth`) stay because each
 * is a counted design, while the accidental ones — the `py-2.5` drift, the two
 * stray `border` copy buttons, the missing `justify-center` — are folded away.
 *
 * Two deliberate, recorded deltas reach pixels:
 *  1. the five `py-2.5` files render 2px shorter (folded to `md`);
 *  2. every disabled primary turns grey (bg-tertiary/text-tertiary) instead of
 *     fading the accent — the disabled pair replacing `disabled:opacity-50`.
 *
 * The non-export controls that merely sit in the same files stay hand-authored:
 * background-remover's "Upload replacement background" (a settings/intake control)
 * and its transparent clear-X. The hand-roll detector keys on the *export tone*
 * (a primary-600 fill, or a bg-tertiary fill with a `text-primary` label), so it
 * refuses a re-hand-rolled export button without touching those two.
 */

const ROOT = join(__dirname, "..", "..");
const OWNER_REL = "src/shared/ui/ExportActionButton.tsx";

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...sourceFiles(full));
    else if (/\.tsx?$/.test(entry.name)) out.push(full);
  }
  return out;
}

const read = (rel: string): string =>
  readFileSync(join(ROOT, rel), "utf8").replace(/\r\n/g, "\n");

const flattened = (source: string): string => source.replace(/\s+/g, " ");
const occurrences = (text: string, needle: string): number =>
  text.split(needle).length - 1;

type Site = {
  file: string;
  open: number;
  secondary: number;
  lg: number;
  fullWidth: number;
};

const card = (feature: string, name: string): string =>
  `src/features/${feature}/components/${name}`;

/** Every export surface, pinned to the measured adoption. */
const SITES: Site[] = [
  { file: card("advanced-cropper", "ExportCard.tsx"), open: 1, secondary: 0, lg: 0, fullWidth: 0 },
  { file: card("app-icon-generator", "AppIconExportCard.tsx"), open: 1, secondary: 0, lg: 1, fullWidth: 1 },
  { file: card("background-remover", "BackgroundRemoverOutputPanel.tsx"), open: 1, secondary: 0, lg: 0, fullWidth: 0 },
  { file: card("blackpink-creator", "BlackpinkExportCard.tsx"), open: 1, secondary: 0, lg: 0, fullWidth: 0 },
  { file: card("bluearchive-logo", "BlueArchiveLogoExportCard.tsx"), open: 2, secondary: 1, lg: 0, fullWidth: 0 },
  { file: card("color-palette-extractor", "PaletteExportCard.tsx"), open: 4, secondary: 2, lg: 0, fullWidth: 0 },
  { file: card("duotone-creator", "DuotoneExportCard.tsx"), open: 1, secondary: 0, lg: 0, fullWidth: 0 },
  { file: card("face-blur", "FaceBlurResultDetailsCard.tsx"), open: 1, secondary: 0, lg: 0, fullWidth: 0 },
  { file: card("html-to-image", "HtmlExportCard.tsx"), open: 1, secondary: 0, lg: 0, fullWidth: 0 },
  { file: card("ico-converter", "IcoExportCard.tsx"), open: 1, secondary: 0, lg: 1, fullWidth: 1 },
  { file: card("image-adjust", "AdjustExportCard.tsx"), open: 1, secondary: 0, lg: 0, fullWidth: 0 },
  { file: card("image-compressor", "CompressorExportCard.tsx"), open: 1, secondary: 0, lg: 0, fullWidth: 0 },
  { file: card("image-resizer", "ResizerExportCard.tsx"), open: 1, secondary: 0, lg: 0, fullWidth: 0 },
  { file: card("image-to-ansi-art", "AnsiExportCard.tsx"), open: 5, secondary: 2, lg: 0, fullWidth: 0 },
  { file: card("image-to-ascii", "AsciiExportCard.tsx"), open: 3, secondary: 1, lg: 0, fullWidth: 0 },
  { file: card("image-to-emoji-mosaic", "EmojiExportCard.tsx"), open: 4, secondary: 2, lg: 0, fullWidth: 0 },
  { file: card("image-to-line-art", "LineArtExportCard.tsx"), open: 1, secondary: 0, lg: 0, fullWidth: 0 },
  { file: card("image-to-pixel", "PixelExportCard.tsx"), open: 1, secondary: 0, lg: 0, fullWidth: 0 },
  { file: card("image-upscaler", "UpscalerResultDetailsCard.tsx"), open: 1, secondary: 0, lg: 0, fullWidth: 0 },
  { file: card("lowres-generator", "LowResExportCard.tsx"), open: 1, secondary: 0, lg: 0, fullWidth: 0 },
  { file: card("meme-generator", "MemeToolbar.tsx"), open: 1, secondary: 0, lg: 0, fullWidth: 0 },
  { file: card("metadata-viewer", "MetadataExportCard.tsx"), open: 5, secondary: 0, lg: 0, fullWidth: 0 },
  { file: card("ocr-reader", "OcrExportCard.tsx"), open: 4, secondary: 0, lg: 0, fullWidth: 0 },
  { file: card("paperwriter-creator", "PaperWriterExportCard.tsx"), open: 2, secondary: 0, lg: 0, fullWidth: 0 },
  { file: card("pdf-converter", "PdfExportCard.tsx"), open: 1, secondary: 0, lg: 0, fullWidth: 1 },
  { file: card("phlogo-creator", "PhLogoExportCard.tsx"), open: 1, secondary: 0, lg: 0, fullWidth: 0 },
  { file: card("pokemon-card-creator", "PokemonCardExportCard.tsx"), open: 1, secondary: 0, lg: 0, fullWidth: 0 },
  { file: card("statistic-frame-creator", "StatisticFrameExportCard.tsx"), open: 1, secondary: 0, lg: 0, fullWidth: 0 },
  { file: card("svg-converter", "SvgExportCard.tsx"), open: 1, secondary: 0, lg: 1, fullWidth: 1 },
  { file: card("thumbnail-creator", "ThumbnailExportCard.tsx"), open: 1, secondary: 0, lg: 0, fullWidth: 0 },
  { file: card("wasted-creator", "WastedExportCard.tsx"), open: 1, secondary: 0, lg: 0, fullWidth: 0 },
  { file: card("watermark-tool", "WatermarkBatchExportPanel.tsx"), open: 2, secondary: 1, lg: 0, fullWidth: 0 },
  { file: card("watermark-tool", "WatermarkEditorHeader.tsx"), open: 1, secondary: 0, lg: 0, fullWidth: 0 },
];

/**
 * The hand-roll detector: a raw `<button>` carrying the export tone — a
 * primary-600 fill, or a bg-tertiary fill with a `text-primary` label — and an
 * export padding. This is exactly what the pre-fold buttons looked like.
 *
 * Tone and padding alone cannot tell an export action from an authoring action,
 * because four controls in the tree are *visually identical* to an export button
 * and semantically not one (see `NON_EXPORT_INTENT`). The handler name is what
 * separates them, so the detector reports it instead of silently filtering on it
 * — the exemptions then have a count, a reason, and a test that fails when one
 * appears without being recorded.
 */
type HandRoll = { snippet: string; handler: string; text: string };

function handRolledExportButton(source: string): HandRoll[] {
  const hits: HandRoll[] = [];
  const re = /<button\b[\s\S]*?<\/button>/g;
  for (const match of source.match(re) ?? []) {
    const flat = flattened(match);
    const tone =
      /var\(--color-primary-600\)/.test(flat) ||
      (/var\(--bg-tertiary\)/.test(flat) && /var\(--text-primary\)/.test(flat));
    const size =
      /px-4 py-2(?:\.5)? rounded-lg/.test(flat) || /px-6 py-3 rounded-xl/.test(flat);
    if (!tone || !size) continue;
    hits.push({
      snippet: flat.slice(0, 60),
      text: flat,
      handler: /onClick=\{(?:\(\s*\)\s*=>\s*)?([A-Za-z_$][\w$]*)/.exec(flat)?.[1] ?? "",
    });
  }
  return hits;
}

/**
 * Export-toned controls that are **not** export actions, so folding them onto
 * `ExportActionButton` would be wrong: a reset is not a download, and an intake
 * button is not an export button. Measured by the whole-tree scan, not asserted
 * from a reading — PG-30 opened with the scan finding exactly these four.
 *
 * `meme-generator/MemeToolbar` carries three (add text layer, add sticker, open
 * the layer image picker) and `watermark-tool/WatermarkEditorHeader` one
 * (reset). The watermark reset is adjacent to `ResetSettingsButton`, PG-05's
 * owner, and this row is not the place to move it.
 */
const NON_EXPORT_INTENT = /^(onReset|onAdd\w+|onOpen\w+|onUpload\w+|onToggle\w+|onClear\w+|onRemove\w+|onSelect\w+|onChange\w+)$/;

/** Sites the exemption is allowed to cover, so a fifth one fails the guard. */
const EXPECTED_EXEMPTIONS = 4;

/** Verbatim pre-fold shapes, so the detector is proven to fire, not to find nothing. */
const PRE_FOLD_PRIMARY = `<button type="button" onClick={onExport} disabled={disabled}
  className="flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white cursor-pointer border-none disabled:opacity-50"
  style={{ backgroundColor: "var(--color-primary-600)" }}>Download</button>`;
const PRE_FOLD_SECONDARY = `<button type="button" onClick={onCopy}
  className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium cursor-pointer border-none"
  style={{ backgroundColor: "var(--bg-tertiary)", color: "var(--text-primary)" }}>Copy</button>`;

describe("PG-29: the export button has one owner", () => {
  it("every export surface folds through the owner with the measured shape", () => {
    for (const site of SITES) {
      const text = flattened(read(site.file));
      expect(
        occurrences(text, "<ExportActionButton"),
        `${site.file}: opens`,
      ).toBe(site.open);
      expect(occurrences(text, 'tone="secondary"'), `${site.file}: secondary`).toBe(
        site.secondary,
      );
      expect(occurrences(text, 'size="lg"'), `${site.file}: lg`).toBe(site.lg);
      expect(occurrences(text, "fullWidth"), `${site.file}: fullWidth`).toBe(
        site.fullWidth,
      );
      expect(text, `${site.file}: imports the owner`).toContain(
        "ExportActionButton.tsx",
      );
    }
  });

  it("no file under src/features hand-rolls an export-toned button", () => {
    // PG-30's root cause was this test's own shape, not the app's: it used to
    // iterate `SITES`, a list curated by *file name* (`*ExportCard.tsx`), so the
    // five survivors were never scanned — they live in `MemeToolbar`,
    // `WatermarkEditorHeader`, `*ResultDetailsCard` and
    // `WatermarkBatchExportPanel`. A census that only looks where it expects the
    // thing to be is a census that reports what it expects. The scan now covers
    // every feature source file; `SITES` stays as the per-file *prop* pins.
    const exportRolls: string[] = [];
    const exemptions: string[] = [];
    for (const abs of sourceFiles(join(ROOT, "src/features"))) {
      const rel = relative(ROOT, abs).split(sep).join("/");
      for (const hit of handRolledExportButton(read(rel))) {
        const site = `${rel}: ${hit.handler || "(no handler)"} — ${hit.snippet}`;
        (NON_EXPORT_INTENT.test(hit.handler) ? exemptions : exportRolls).push(site);
      }
    }
    expect(exportRolls).toEqual([]);
    // The exemption list is a measured count, not an open door: a fifth
    // export-toned hand-roll has to be *named* here before it can pass.
    expect(
      exemptions.length,
      `non-export export-toned hand-rolls (found: ${exemptions.join(" | ")})`,
    ).toBe(EXPECTED_EXEMPTIONS);
  });

  it("the detector actually detects — pre-fold primary and secondary both fire", () => {
    expect(handRolledExportButton(PRE_FOLD_PRIMARY)).toHaveLength(1);
    expect(handRolledExportButton(PRE_FOLD_SECONDARY)).toHaveLength(1);
    // …and refuses a planted survivor in an otherwise-clean file.
    const clean = read(card("duotone-creator", "DuotoneExportCard.tsx"));
    expect(handRolledExportButton(clean + PRE_FOLD_PRIMARY)).toHaveLength(1);
  });

  it("the disabled pair is the owner's own behaviour, not a per-card prop", () => {
    const owner = flattened(read(OWNER_REL));
    // A disabled control turns grey: tertiary background + tertiary label.
    expect(owner).toContain('disabled ? "var(--bg-tertiary)" : "var(--color-primary-600)"');
    expect(owner).toContain('disabled ? "var(--text-tertiary)" : "#ffffff"');
    // Both measured sizes stay.
    expect(owner).toContain("px-6 py-3 rounded-xl font-semibold");
    expect(owner).toContain("px-4 py-2 rounded-lg font-medium");
  });

  it("the owner renders a real button, greys a disabled primary, and keeps the axes", async () => {
    const ownerAbs = join(ROOT, "src", "shared", "ui", "ExportActionButton.tsx");
    const ExportActionButton = (
      await import(ownerAbs.replace(/\\/g, "/"))
    ).default as unknown as FunctionComponent<{
      children?: ReactNode;
      onClick?: () => void;
      disabled?: boolean;
      tone?: "primary" | "secondary";
      size?: "md" | "lg";
      fullWidth?: boolean;
    }>;
    const enabled = renderToStaticMarkup(
      createElement(ExportActionButton, { onClick: () => {} }, "Download TXT"),
    );
    expect(enabled).toContain("<button");
    expect(enabled).toContain('type="button"');
    expect(enabled).toContain("var(--color-primary-600)");
    expect(enabled).toContain("#ffffff");
    expect(enabled).toContain("px-4 py-2 rounded-lg font-medium");
    // The fade, the class-driven label colour and the py-2.5 drift are gone from
    // what actually ships in the class attribute.
    expect(enabled).not.toContain("text-white");
    expect(enabled).not.toContain("opacity-50");
    expect(enabled).not.toContain("py-2.5");

    const disabledPrimary = renderToStaticMarkup(
      createElement(
        ExportActionButton,
        { onClick: () => {}, disabled: true },
        "Download TXT",
      ),
    );
    expect(disabledPrimary).toContain("var(--bg-tertiary)");
    expect(disabledPrimary).toContain("var(--text-tertiary)");
    expect(disabledPrimary).toContain("disabled");

    const secondary = renderToStaticMarkup(
      createElement(
        ExportActionButton,
        { onClick: () => {}, tone: "secondary" },
        "Copy Text",
      ),
    );
    expect(secondary).toContain("var(--bg-tertiary)");
    expect(secondary).toContain("var(--text-primary)");

    const large = renderToStaticMarkup(
      createElement(
        ExportActionButton,
        { onClick: () => {}, size: "lg", fullWidth: true },
        "Download ZIP",
      ),
    );
    expect(large).toContain("px-6 py-3 rounded-xl font-semibold");
    expect(large).toContain("w-full");
  });

  it("the two stray borders are gone from the export tone", () => {
    // bluearchive's copy button and background-remover's export buttons were the
    // last hand-authored `border` controls in the family; none carry an export tone.
    for (const site of SITES) {
      for (const hit of handRolledExportButton(read(site.file))) {
        expect(hit.text).not.toMatch(/\bborder\b(?!-none)/);
      }
    }
  });

  it("counts the whole family the way the census did", () => {
    const files = sourceFiles(join(ROOT, "src/features"));
    const adopters = files.filter((f) =>
      read(relative(ROOT, f).split(sep).join("/")).includes("ExportActionButton.tsx"),
    );
    expect(adopters.length, "surfaces importing the owner").toBe(51);
    const totalOpen = SITES.reduce((n, s) => n + s.open, 0);
    const totalSecondary = SITES.reduce((n, s) => n + s.secondary, 0);
    const totalLg = SITES.reduce((n, s) => n + s.lg, 0);
    const totalFullWidth = SITES.reduce((n, s) => n + s.fullWidth, 0);
    expect(totalOpen).toBe(55);
    expect(totalSecondary, "tertiary copy actions").toBe(9);
    expect(totalLg, "the three converter big CTAs").toBe(3);
    expect(totalFullWidth, "full-width CTAs (3 lg + pdf)").toBe(4);
  });
});
