import { readFileSync, readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

/**
 * PG-09: the export card's chrome has one owner
 * (`src/shared/ui/CreatorExportCardShell.tsx`).
 *
 * The census is a rendered measurement (`.scratch/s2p09`, 24 routes driven at
 * 1280 and 390, plus one real upload each), not a grep. 24 routes render exactly
 * **one** export card; 23 are headed "Export" and html-to-image is "Export
 * Image"; every card renders **4** metadata cells at rest except
 * advanced-cropper (**0**, it has no metadata to show). Sixteen of the 24 already
 * went through the shell. The other eight re-authored the same box, the same
 * `<h2>`, the same description `<p>` and the same metadata grid by hand — four in
 * `p-5` with the card shadow, two in `p-4` without it, and two different metadata
 * grid classes for the same four cells. Nothing refused a ninth shape.
 *
 * The fold needs **no new shell prop**. The measurements that did not agree are
 * recorded as deltas rather than smoothed over:
 *
 * 1. METADATA GRID — four routes (ansi, emoji, line-art, html) declared
 *    `grid-cols-2 md:grid-cols-4` for the same four items the other 20 carry
 *    2-up. They now show 2 tracks at 1280 (one extra row, mobile unchanged).
 * 2. BOX — advanced-cropper and html-to-image were `p-4` with no shadow; they
 *    join the 22 cards at `p-5` + `var(--card-shadow)`.
 * 3. CAPTION — html-to-image keeps its own wording through the shell's `title`
 *    prop, which makes it `title`'s first adopter (measured 1 site of 24). No
 *    copy was reworded; wording belongs to HD-07.
 *
 * The three payload shapes the shell does not own — button rows, notices, and
 * bluearchive-logo's format explainer grid — stay the card's own children, which
 * is why the fold is chrome-only: measured button labels, disabled states,
 * metadata contents and descriptions are identical before and after on all 24
 * routes. Rendered proof is `tests/tools/shared-export-card.spec.ts`.
 */

const ROOT = join(__dirname, "..", "..");
const OWNER = "src/shared/ui/CreatorExportCardShell.tsx";
const OWNER_ABS = join(ROOT, "src", "shared", "ui", "CreatorExportCardShell.tsx");

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...sourceFiles(full));
    else if (/\.tsx?$/.test(entry.name)) out.push(full);
  }
  return out;
}

const ALL = sourceFiles(join(ROOT, "src")).map((file) => ({
  rel: relative(ROOT, file).split(sep).join("/"),
  text: readFileSync(file, "utf8").replace(/\r\n/g, "\n"),
}));

const read = (rel: string): string => {
  const found = ALL.find((f) => f.rel === rel);
  if (!found) throw new Error(`no such source file: ${rel}`);
  return found.text;
};
const count = (text: string, needle: string): number =>
  text.split(needle).length - 1;

/** Whitespace collapsed, so a prop split over source lines is one shape here. */
const flattened = (source: string): string => source.replace(/\s+/g, " ");

/**
 * Every `<CreatorExportCardShell …>…</CreatorExportCardShell>` in a file, as the
 * opening tag (where the chrome props live) plus the whole block (where the
 * card's own payload lives). The cards all use the paired form, so a self-closing
 * shell is a shape this reports rather than one it silently tolerates.
 */
function shellBlocks(source: string): Array<{ tag: string; block: string }> {
  const open = "<CreatorExportCardShell";
  const close = "</CreatorExportCardShell>";
  const blocks: Array<{ tag: string; block: string }> = [];
  let cursor = 0;
  for (;;) {
    const start = source.indexOf(open, cursor);
    if (start < 0) return blocks;
    let i = start + open.length;
    let braces = 0;
    let quote: string | null = null;
    let openEnd = -1;
    while (i < source.length) {
      const ch = source[i];
      if (quote) {
        if (ch === quote) quote = null;
        i += 1;
        continue;
      }
      if (ch === '"' || ch === "'") {
        quote = ch;
        i += 1;
        continue;
      }
      if (ch === "{") braces += 1;
      if (ch === "}") braces -= 1;
      if (braces === 0 && ch === ">") {
        openEnd = i + 1;
        break;
      }
      i += 1;
    }
    if (openEnd < 0) return blocks;
    const selfClosing = source[openEnd - 2] === "/";
    const closeAt = selfClosing ? -1 : source.indexOf(close, openEnd);
    if (!selfClosing && closeAt < 0) return blocks;
    const end = selfClosing ? openEnd : closeAt + close.length;
    blocks.push({
      tag: source.slice(start, openEnd),
      block: source.slice(start, end),
    });
    cursor = end;
  }
}

/**
 * The export-chrome detector: a heading that names itself as an export sitting
 * inside a hand-written card box. Run over the whole of `src`, it is what the
 * eight pre-fold clones looked like.
 */
const EXPORT_HEADING =
  /<(h[1-4])\b[^>]*>\s*(Export(?: [A-Za-z]+)?|Download [A-Za-z]+|Save [A-Za-z]+|Output)\s*<\/\1>/;

function handRolledCard(source: string): boolean {
  if (!EXPORT_HEADING.test(flattened(source))) return false;
  return /rounded-(?:xl|lg|md)\s+border/.test(source);
}

/**
 * Verbatim pre-fold chrome of `EmojiExportCard.tsx` at HEAD~ — one of the eight
 * clones. Kept here so the detector above is proven to detect, not merely proven
 * to find nothing.
 */
const PRE_FOLD_CLONE = `
  <div
    className="rounded-xl border p-5 space-y-4"
    style={{ borderColor: "var(--border-color)", backgroundColor: "var(--card-bg)" }}
  >
    <div>
      <h2 className="text-sm font-medium m-0">Export</h2>
    </div>
  </div>
`;

const FOLDER = "src/features";

type Card = {
  /** Component path, relative to the repo. */
  file: string;
  /** The heading the card showed before this batch; `title` prop when not "Export". */
  title: string | null;
  /** The card's own caption, verbatim. `null` = the card never had one. */
  description: string | null;
  /** The expression the metadata cells are mapped from. */
  metadata: string | null;
  /** Set for the eight cards this batch folded. */
  folded?: boolean;
};

const card = (feature: string, name: string): string =>
  `${FOLDER}/${feature}/components/${name}`;

/** The 45 export cards, in path order (24 folded + the twenty-one born in the shell). */
const CARDS: Card[] = [
  {
    file: card("advanced-cropper", "ExportCard.tsx"),
    title: null,
    description: null,
    metadata: null,
    folded: true,
  },
  {
    file: card("app-icon-generator", "AppIconExportCard.tsx"),
    title: null,
    description:
      "Download a ZIP package with Android and iOS app icon assets once an image is uploaded.",
    metadata: "exportMetadata",
  },
  {
    file: card("background-blur", "BackgroundBlurExportCard.tsx"),
    title: null,
    description:
      "Export is enabled once the subject has been segmented. The export composes at the segmentation result's full size, not the scaled preview.",
    metadata: "exportMetadata",
  },
  {
    file: card("barcode-generator", "BarcodeExportCard.tsx"),
    title: null,
    description:
      "Downloads the barcode with its quiet zones included, so scanners can lock on. PNG renders the bars to a bitmap; the SVG keeps them as vector rectangles. Enabled once the text encodes cleanly.",
    metadata: "exportMetadata",
  },
  {
    file: card("before-after-combiner", "BeforeAfterExportCard.tsx"),
    title: null,
    description:
      "Export is enabled once both images are uploaded. The export renders at the full canvas size shown in the metadata, not the scaled preview.",
    metadata: "exportMetadata",
  },
  {
    file: card("blackpink-creator", "BlackpinkExportCard.tsx"),
    title: null,
    description:
      "The export is enabled once text is entered. The preview renders automatically.",
    metadata: "exportMetadata",
  },
  {
    file: card("bluearchive-logo", "BlueArchiveLogoExportCard.tsx"),
    title: null,
    description:
      "Preview updates automatically. Download the current composition or copy a PNG to the clipboard.",
    metadata: "exportMetadata",
  },
  {
    file: card("collage-maker", "CollageExportCard.tsx"),
    title: null,
    description:
      "Export is enabled once at least one image is uploaded. The export renders at the full canvas size shown in the metadata, not the scaled preview.",
    metadata: "exportMetadata",
  },
  {
    file: card("color-palette-extractor", "PaletteExportCard.tsx"),
    title: null,
    description:
      "Copy or download the extracted palette in simple text, CSS variable, or JSON forms.",
    metadata: "metadata",
    folded: true,
  },
  {
    file: card("color-picker", "ColorPickerExportCard.tsx"),
    title: null,
    description:
      "Export is enabled once at least one colour sits in the sample history. The download is a PNG strip of the picked colours, each labelled with its HEX value, in sampling order.",
    metadata: "exportMetadata",
  },
  {
    file: card("color-splash", "ColorSplashExportCard.tsx"),
    title: null,
    description:
      "Export is enabled once an image is uploaded. The export renders at the image's full size, not the scaled preview.",
    metadata: "exportMetadata",
  },
  {
    file: card("duotone-creator", "DuotoneExportCard.tsx"),
    title: null,
    description:
      "Export is enabled once an image is uploaded. Preview updates live as you switch between duotone modes.",
    metadata: "exportMetadata",
  },
  {
    file: card("gif-maker", "GifExportCard.tsx"),
    title: null,
    description:
      "Export is enabled once at least one frame is uploaded. Every frame is encoded at the output size shown in the metadata, with its own 256-color palette.",
    metadata: "exportMetadata",
  },
  {
    file: card("heic-to-jpg", "HeicExportCard.tsx"),
    title: null,
    description:
      "Export is enabled once a photo is decoded. The export renders at the photo's full decoded size, not the scaled preview.",
    metadata: "exportMetadata",
  },
  {
    file: card("html-to-image", "HtmlExportCard.tsx"),
    title: "Export Image",
    description:
      "Download the currently rendered capture using the active viewport, scale, and presentation settings.",
    metadata: "metadata",
    folded: true,
  },
  {
    file: card("ico-converter", "IcoExportCard.tsx"),
    title: null,
    description:
      "Bundles every selected size into one .ico file once an image is uploaded and cropped.",
    metadata: "exportMetadata",
  },
  {
    // EX-03: born in the shell, like the two tools before it.
    file: card("image-adjust", "AdjustExportCard.tsx"),
    title: null,
    description:
      "Download the adjusted image as PNG, JPG, or WebP, at the size it came in.",
    metadata: "exportMetadata",
  },
  {
    // EX-01: born in the shell, not folded. Its chrome was never hand-authored,
    // so this row states the contract (one shell, its own description and
    // `exportMetadata`) rather than freezing a pre-fold history.
    file: card("image-compressor", "CompressorExportCard.tsx"),
    title: null,
    description:
      "Compress to the target size and download the result as JPG, WebP, or PNG.",
    metadata: "exportMetadata",
  },
  {
    file: card("image-diff-checker", "ImageDiffExportCard.tsx"),
    title: null,
    description:
      "Export is enabled once both images are loaded and compared. The download is the visualization itself: changed pixels highlighted over the dimmed before image, at the compared size.",
    metadata: "exportMetadata",
  },
  {
    file: card("image-histogram", "HistogramExportCard.tsx"),
    title: null,
    description:
      "Export is enabled once an image is loaded. The download is the chart itself as a PNG, drawn with exactly the channels currently visible.",
    metadata: "exportMetadata",
  },
  {
    // EX-02: born in the shell, like the compressor before it. A new tool has no
    // pre-fold history to freeze, so the row states the contract instead.
    file: card("image-resizer", "ResizerExportCard.tsx"),
    title: null,
    description:
      "Resize every queued file with one setting and download a single ZIP.",
    metadata: "exportMetadata",
  },
  {
    file: card("image-splitter", "SplitterExportCard.tsx"),
    title: null,
    description:
      "Downloads a ZIP archive with every tile in the chosen format, named in reading order. Export is enabled once an image is uploaded and split.",
    metadata: "exportMetadata",
  },
  {
    file: card("image-to-ansi-art", "AnsiExportCard.tsx"),
    title: null,
    description:
      "Copy the terminal-ready ANSI output or download text and preview-image exports.",
    metadata: "exportMetadata",
    folded: true,
  },
  {
    file: card("image-to-ascii", "AsciiExportCard.tsx"),
    title: null,
    description:
      "Export the current ASCII result directly as text or rendered image output. No extra create step required.",
    metadata: "statRows",
    folded: true,
  },
  {
    file: card("image-to-emoji-mosaic", "EmojiExportCard.tsx"),
    title: null,
    description:
      "Copy the emoji mosaic text or export it as text, JSON tile data, or rendered image formats.",
    metadata: "exportMetadata",
    folded: true,
  },
  {
    file: card("image-to-line-art", "LineArtExportCard.tsx"),
    title: null,
    description:
      "Download the processed line-art image using the current background and output scale settings.",
    metadata: "exportMetadata",
    folded: true,
  },
  {
    file: card("image-to-pixel", "PixelExportCard.tsx"),
    title: null,
    description:
      "Download the current pixel-art result in raster, SVG, or raw JSON tile data.",
    metadata: "metadata",
    folded: true,
  },
  {
    file: card("lowres-generator", "LowResExportCard.tsx"),
    title: null,
    description:
      "Download the processed low-resolution image as JPG, PNG, or WEBP using the current settings.",
    metadata: "exportMetadata",
  },
  {
    file: card("metadata-viewer", "MetadataExportCard.tsx"),
    title: null,
    description:
      "Copy or download the current metadata result, or save a clean image without embedded metadata.",
    metadata: "exportMetadata",
  },
  {
    file: card("ocr-reader", "OcrExportCard.tsx"),
    title: null,
    description:
      "Copy the recognized text or export the current editable result as TXT or JSON.",
    metadata: "exportMetadata",
  },
  {
    file: card("qr-code-studio", "QrExportCard.tsx"),
    title: null,
    description:
      "Downloads the QR code as a PNG at the size set in Settings, with a quiet zone around it so scanners can lock on. Enabled once there is text to encode.",
    metadata: "exportMetadata",
  },
  {
    file: card("paperwriter-creator", "PaperWriterExportCard.tsx"),
    title: null,
    description:
      "Exports become available once pages are generated from your text.",
    metadata: "exportMetadata",
  },
  {
    file: card("passport-photo-maker", "PassportPhotoExportCard.tsx"),
    title: null,
    description:
      "Export is enabled once the background has been replaced. The single photo exports at the preset's exact print size; the sheet tiles it on a 4R page for printing.",
    metadata: "exportMetadata",
  },
  {
    file: card("pdf-converter", "PdfExportCard.tsx"),
    title: null,
    description:
      "Download the current image stack as a single PDF using the active page and layout settings.",
    metadata: "exportMetadata",
  },
  {
    file: card("pdf-to-image", "PdfToImageExportCard.tsx"),
    title: null,
    description:
      "Export is enabled once a PDF is loaded. Each page renders at the chosen scale; download pages one by one from the preview, or take them all in one ZIP.",
    metadata: "exportMetadata",
  },
  {
    file: card("phlogo-creator", "PhLogoExportCard.tsx"),
    title: null,
    description:
      "Export is enabled once both text fields are filled. Preview updates automatically.",
    metadata: "exportMetadata",
  },
  {
    file: card("photo-filters", "PhotoFiltersExportCard.tsx"),
    title: null,
    description:
      "Export is enabled once an image is uploaded. The export renders at the image's full size, not the scaled preview.",
    metadata: "exportMetadata",
  },
  {
    file: card("pokemon-card-creator", "PokemonCardExportCard.tsx"),
    title: null,
    description:
      "Export becomes available once title, description, and image are provided.",
    metadata: "exportMetadata",
  },
  {
    file: card("redact-brush", "RedactExportCard.tsx"),
    title: null,
    description:
      "Exports the image at full resolution with every region applied — the outlines in the preview are guides and are never exported. Export is enabled once an image is uploaded.",
    metadata: "exportMetadata",
  },
  {
    file: card("screenshot-beautifier", "ScreenshotBeautifierExportCard.tsx"),
    title: null,
    description:
      "Export is enabled once a screenshot is uploaded. The export renders at the full output size shown in the metadata, not the scaled preview.",
    metadata: "exportMetadata",
  },
  {
    file: card(
      "statistic-frame-creator",
      "StatisticFrameExportCard.tsx",
    ),
    title: null,
    description:
      "Export is enabled once an image is uploaded. The preview preserves the source aspect ratio while staying page-safe.",
    metadata: "exportMetadata",
  },
  {
    file: card("svg-converter", "SvgExportCard.tsx"),
    title: null,
    description: "Export stays enabled once a valid SVG preview exists.",
    metadata: "exportMetadata",
  },
  {
    file: card("thumbnail-creator", "ThumbnailExportCard.tsx"),
    title: null,
    description:
      "The export stays disabled until title text is entered. Preview updates live as you type.",
    metadata: "exportMetadata",
  },
  {
    file: card("video-frame-extractor", "VideoExportCard.tsx"),
    title: null,
    description:
      "Export is enabled once at least one frame is captured. Download frames one by one from the preview, or take them all in one ZIP.",
    metadata: "exportMetadata",
  },
  {
    file: card("wasted-creator", "WastedExportCard.tsx"),
    title: null,
    description: "Export stays enabled only after you upload an image.",
    metadata: "exportMetadata",
  },
];

const CARD_FILES = CARDS.map((c) => c.file).sort();
const FOLDED = CARDS.filter((c) => c.folded).map((c) => c.file).sort();

const SHELL_CHROME = [
  '<h2',
  '<h3',
  "var(--card-bg)",
  "var(--card-shadow)",
  "rounded-xl border",
  "text-sm font-semibold m-0 break-all",
  "text-xs mt-1 m-0",
];

const loadOwner = async (): Promise<{
  default: (props: Record<string, unknown>) => ReturnType<typeof createElement>;
}> =>
  (await import(OWNER_ABS.replace(/\\/g, "/"))) as unknown as {
    default: (props: Record<string, unknown>) => ReturnType<typeof createElement>;
  };

describe("CreatorExportCardShell — census: who owns the export card", () => {
  it("the walk sees the whole of src, so a broken glob cannot pass by finding nothing", () => {
    expect(ALL.length).toBeGreaterThan(400);
    expect(
      ALL.filter((f) => f.rel.includes("features/")).length,
      "feature sources",
    ).toBeGreaterThan(100);
    expect(read(OWNER)).toContain("export default function CreatorExportCardShell");
    expect(CARDS.length).toBe(45);
    expect(new Set(CARDS.map((c) => c.file)).size).toBe(45);
    expect(new Set(CARDS.map((c) => c.file.split("/")[2])).size).toBe(45);
    expect(FOLDED).toHaveLength(8);
    // The extractor the per-site arms are built on; if it matched nothing, every
    // wiring arm below would pass on an empty list.
    expect(shellBlocks(read(card("image-to-emoji-mosaic", "EmojiExportCard.tsx"))))
      .toHaveLength(1);
    expect(shellBlocks(read(card("html-to-image", "HtmlExportCard.tsx"))))
      .toHaveLength(1);
    // And the refusal is not a detector that never fires.
    expect(handRolledCard(PRE_FOLD_CLONE)).toBe(true);
    expect(handRolledCard(read(OWNER))).toBe(false);
  });

  it("refuses a hand-rolled export card anywhere outside the owner", () => {
    const offenders = ALL.filter(
      (f) => f.rel !== OWNER && handRolledCard(f.text),
    ).map((f) => f.rel);
    expect(offenders, "export headings written into a card box by hand").toEqual(
      [],
    );
  });

  it("pins the shell box by shape, because the heading test could not see it", () => {
    // PG-30. `handRolledCard` scans all of `src` but its predicate is
    // "an export-ish heading AND a rounded border", and `EXPORT_HEADING` accepts
    // Export / Download X / Save X / Output. Two cards carried the shell's box
    // **verbatim** under the heading "Result Details" — `face-blur` and
    // `image-upscaler` — so the whole-tree scan walked straight past them. The
    // heading whitelist was the blind spot, not the file list.
    //
    // The fix cannot be "widen the heading alternation": any rounded box near a
    // heading is then in scope, which is most of the app. The shell's *exact*
    // class string is a precise signature instead — three files had it before the
    // fold (the owner plus the two clones), and one has it now.
    const carriers = ALL.filter((f) =>
      f.text.includes('className="rounded-xl border p-5 space-y-4"'),
    ).map((f) => f.rel);
    expect(carriers, "files writing the shell's own box class").toEqual([OWNER]);
  });

  it("sees exactly the 45 measured export cards, so a 46th cannot appear quietly", () => {
    const live = ALL.filter((f) => /components\/\w*ExportCard\.tsx$/.test(f.rel))
      .map((f) => f.rel)
      .sort();
    expect(live).toEqual(CARD_FILES);
    expect(live).toHaveLength(45);
  });

  it("counts one shell per card, so none can be deleted instead of migrated", () => {
    const failures: string[] = [];
    CARDS.forEach((site) => {
      const source = read(site.file);
      const blocks = shellBlocks(source);
      if (blocks.length !== 1) {
        failures.push(`${site.file} renders ${blocks.length} shells, expected 1`);
      }
      if (!source.includes("shared/ui/CreatorExportCardShell.tsx")) {
        failures.push(`${site.file} does not import the shared owner`);
      }
      if (/from "\.\/CreatorExportCardShell\.tsx"/.test(source)) {
        failures.push(`${site.file} imports a local wrapper`);
      }
      // The fold moved chrome, not payload: every card still hands the shell its
      // own children. The exact controls behind those children (1–6 buttons per
      // route, with their labels and disabled states) are pinned in the browser,
      // because two cards render them through a local ExportButton component.
      const payload = blocks[0]
        ? blocks[0].block.slice(blocks[0].tag.length).trim()
        : "";
      if (!payload) {
        failures.push(`${site.file} hands the shell no payload`);
      }
    });
    expect(failures, "shell composition per card").toEqual([]);
    expect(
      ALL.filter((f) => f.rel !== OWNER && f.rel.endsWith("ExportCardShell.tsx"))
        .map((f) => f.rel),
      "per-feature shell clones",
    ).toEqual([]);
  });

  it("refuses any card that re-authors the owner's chrome", () => {
    const offenders: string[] = [];
    CARDS.forEach((site) => {
      const source = read(site.file);
      SHELL_CHROME.forEach((needle) => {
        if (source.includes(needle)) {
          offenders.push(`${site.file} still hand-writes ${needle}`);
        }
      });
    });
    expect(offenders).toEqual([]);
  });

  it("keeps each card's caption, heading override and metadata source", () => {
    const failures: string[] = [];
    CARDS.forEach((site) => {
      const tag = flattened(shellBlocks(read(site.file))[0]?.tag ?? "");
      const title = /title="([^"]*)"/.exec(tag)?.[1] ?? null;
      if (title !== site.title) {
        failures.push(`${site.file} title is ${String(title)}, expected ${String(site.title)}`);
      }
      const description = /description="([^"]*)"/.exec(tag)?.[1] ?? null;
      if (description !== site.description) {
        failures.push(
          `${site.file} description drifted:\n  got      ${String(description)}\n  expected ${String(site.description)}`,
        );
      }
      const metadata = /metadata=\{([^}]*)\}/.exec(tag)?.[1] ?? null;
      if (metadata !== site.metadata) {
        failures.push(`${site.file} metadata reads ${String(metadata)}, expected ${String(site.metadata)}`);
      }
    });
    expect(failures, "per-card chrome inputs").toEqual([]);
  });

  it("matches the prop adoption the rendered census measured", () => {
    // title: 1 of 31 (html-to-image). description: 30 of 31 (advanced-cropper has
    // never had one). metadata: 44 of 45 (advanced-cropper renders no grid).
    expect(CARDS.filter((c) => c.title !== null).map((c) => c.file)).toEqual([
      card("html-to-image", "HtmlExportCard.tsx"),
    ]);
    expect(CARDS.filter((c) => c.description !== null)).toHaveLength(44);
    expect(CARDS.filter((c) => c.metadata !== null)).toHaveLength(44);
    const byExpression = new Map<string, number>();
    CARDS.forEach((c) => {
      const key = c.metadata ?? "(none)";
      byExpression.set(key, (byExpression.get(key) ?? 0) + 1);
    });
    expect([...byExpression.entries()].sort()).toEqual([
      ["(none)", 1],
      ["exportMetadata", 40],
      ["metadata", 3],
      ["statRows", 1],
    ]);
  });

  it("retires the two shapes the fold measured away", () => {
    // 4-up metadata grid. PG-09 folded the four export cards that declared it and
    // left one holdout, recording that it "survives only in the upscaler's
    // result-detail card, which is a different family and not an export card".
    // PG-30 folded that card onto the shell, which renders 2-up, so the shape is
    // now retired tree-wide rather than exempt in one place — the same decided
    // delta (4-up was never the intent; mobile never had 4 columns anywhere)
    // landing on its last file.
    expect(
      ALL.filter((f) => f.text.includes("grid grid-cols-2 md:grid-cols-4")).map(
        (f) => f.rel,
      ),
      "files still declaring a 4-up grid",
    ).toEqual([]);
    // The p-4 export box is gone; p-4 remains a settings-card shape.
    expect(
      CARDS.filter((c) => read(c.file).includes("rounded-xl border p-4")).map(
        (c) => c.file,
      ),
    ).toEqual([]);
  });
});

describe("CreatorExportCardShell — the owner contract", () => {
  it("names the card without a caption, and adds the caption only when given one", async () => {
    const owner = await loadOwner();
    const bare = renderToStaticMarkup(createElement(owner.default, {}));
    expect(/<h2[^>]*>\s*Export\s*<\/h2>/.test(bare)).toBe(true);
    expect(bare, "no empty description paragraph").not.toContain("<p");
    expect(bare, "no empty metadata grid").not.toContain("grid");

    const headed = renderToStaticMarkup(
      createElement(owner.default, { title: "Export Image" }),
    );
    expect(headed).toContain(">Export Image<");
    expect(headed).not.toContain(">Export<");
  });

  it("paints the one box and the one grid the census measured", async () => {
    const owner = await loadOwner();
    const html = renderToStaticMarkup(
      createElement(owner.default, {
        description: "Copy the recognized text or export the current editable result as TXT or JSON.",
        metadata: [
          ["Language", "English"],
          ["Characters", 0],
          ["Words", 0],
          ["Lines", 0],
        ],
      }),
    );
    expect(/<div class="([^"]+)" style="([^"]*)">/.exec(html)?.[1]).toBe(
      "rounded-xl border p-5 space-y-4",
    );
    expect(/<div class="([^"]+)" style="([^"]*)">/.exec(html)?.[2]).toContain(
      "var(--card-shadow)",
    );
    // Two tracks at every width: the 4-up was four cards' local shape, not the
    // family's, and the fold recorded it as a delta instead of promoting it.
    const grid = /<div class="(grid[^"]*)"/.exec(html)?.[1];
    expect(grid).toBe("grid grid-cols-2 gap-3");
    expect(html).not.toContain("md:grid-cols-4");
    expect(count(html, ">Characters<")).toBe(1);
    expect(count(html, "rounded-lg border px-3 py-3")).toBe(4);
  });

  it("leaves the payload to the card and never swallows it", async () => {
    const owner = await loadOwner();
    const html = renderToStaticMarkup(
      createElement(
        owner.default,
        { metadata: [["Fields", 0]] },
        createElement(
          "div",
          { className: "flex flex-wrap gap-3" },
          createElement("button", { type: "button" }, "Download TXT"),
          createElement("button", { type: "button", disabled: true }, "Download JSON"),
        ),
      ),
    );
    expect(html).toContain("Download TXT");
    expect(html).toContain("Download JSON");
    expect(count(html, "<button"), "children render through the shell").toBe(2);
    // The metadata grid sits before the children, as the notice/button order the
    // census measured on html-to-image (grid, notice, buttons) requires.
    expect(html.indexOf(">Fields<")).toBeLessThan(html.indexOf("Download TXT"));
  });
});
