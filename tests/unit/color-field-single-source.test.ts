import { readFileSync, readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";

import { createElement, type FunctionComponent } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

/**
 * PG-21 + PG-24: the colour family has one owner (`src/shared/ui/ColorField.tsx`).
 *
 * The census is a rendered measurement (`.scratch/s2p21`), not a grep: 19
 * `type="color"` inputs across 12 files in 12 features, **0** of them
 * programmatically associated with a caption. 13 had an unattached sibling
 * `<label>`, background-remover's 3 had no caption at all, and Chromium named
 * every one of them by its own hex value (`- textbox: "#ffffff"`), so the
 * product had 19 colour controls that assistive tech could only read as numbers.
 * Five box shapes were in use and nothing refused a 20th.
 *
 * Unlike `range-field-single-source.test.ts` this family cannot fold to byte
 * equality — the sites were inline blocks inside 12 cards, in five shapes, so
 * there is no per-feature component to freeze. Instead every site is pinned
 * below as data (caption, state expression, write target) taken from the
 * pre-fold source, and the three deliberate deltas are asserted as additions:
 *
 * 1. ASSOCIATION — all 18 folded sites gain the `id`/`htmlFor` pair.
 * 2. HEIGHT — five `h-11` swatches (ansi, ascii, emoji, line-art, pixel) join
 *    the eleven `h-10` ones. Nothing pointed at the 1 px; the family has one
 *    height now.
 * 3. CAPTIONS — background-remover's three swatches gain text they never had.
 *
 * thumbnail-creator is the one enumerated exemption: its caption heads the
 * whole palette group (the preset grid is its first child), so the swatch cannot
 * become a labelled field without inventing copy. It keeps its own input and is
 * named in place. Rendered interaction — that the name reaches the actual
 * accessibility tree — is `tests/tools/shared-color-field.spec.ts`.
 */

const ROOT = join(__dirname, "..", "..");
const OWNER = "src/shared/ui/ColorField.tsx";
const OWNER_ABS = join(ROOT, "src", "shared", "ui", "ColorField.tsx");
const THUMBNAIL =
  "src/features/thumbnail-creator/components/ThumbnailColorPaletteSection.tsx";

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
const containing = (needle: string): string[] =>
  ALL.filter((f) => f.text.includes(needle)).map((f) => f.rel);
const count = (text: string, needle: string): number =>
  text.split(needle).length - 1;

/** Whitespace collapsed, so a prop split over source lines is one shape here. */
const flattened = (source: string): string => source.replace(/\s+/g, " ");

/**
 * Every `<ColorField …>` in a card — self-closing or with a companion child.
 * Strings and `{…}` expressions are skipped, so `fallback="#ffffff"` and
 * `onChange({ color: value })` cannot be mistaken for a tag boundary.
 */
function colorFieldBlocks(source: string): string[] {
  const blocks: string[] = [];
  let cursor = 0;
  for (;;) {
    const start = source.indexOf("<ColorField", cursor);
    if (start < 0) return blocks;
    let i = start + "<ColorField".length;
    let braces = 0;
    let quote: string | null = null;
    let end = -1;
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
        if (source[i - 1] === "/") {
          end = i + 1;
        } else {
          const close = source.indexOf("</ColorField>", i);
          if (close < 0) return blocks;
          end = close + "</ColorField>".length;
        }
        break;
      }
      i += 1;
    }
    if (end < 0) return blocks;
    blocks.push(source.slice(start, end));
    cursor = end;
  }
}

type Site = {
  file: string;
  /** The caption the pre-fold markup showed, verbatim. */
  label: string;
  /** The state expression the input read, verbatim. */
  value: string;
  /** What the onChange wrote, as flattened substrings of the live block. */
  writes: string[];
  /** Set when the site gained a caption it never had (PG-24 measurement). */
  addedCaption?: boolean;
  /** Set when the pre-fold box was `h-11`. */
  wasH11?: boolean;
};

const CROPPER = "src/features/advanced-cropper/components/CropSettingsCard.tsx";
const APPICON =
  "src/features/app-icon-generator/components/AppIconSettingsCard.tsx";
const BGREMOVER =
  "src/features/background-remover/components/BackgroundRemoverOutputPanel.tsx";
const HTML2IMG = "src/features/html-to-image/components/HtmlThemeControls.tsx";
const ANSI = "src/features/image-to-ansi-art/components/AnsiColorControls.tsx";
const ASCII =
  "src/features/image-to-ascii/components/AsciiBackgroundControls.tsx";
const EMOJI =
  "src/features/image-to-emoji-mosaic/components/EmojiBackgroundControls.tsx";
const LINEART =
  "src/features/image-to-line-art/components/LineArtStyleControls.tsx";
const PIXEL = "src/features/image-to-pixel/components/PixelSettingsCard.tsx";
const MEME = "src/features/meme-generator/components/MemeTextControls.tsx";
const WATERMARK =
  "src/features/watermark-tool/components/WatermarkTextLayerSettings.tsx";

/** The 22 folded sites, in the document order of the files that hold them. */
const SITES: Site[] = [
  {
    file: CROPPER,
    label: "Background",
    value: "settings.backgroundColor",
    writes: ['onUpdateSetting("backgroundColor", value)'],
  },
  {
    file: APPICON,
    label: "Background Color",
    value: "backgroundColor",
    writes: ["onChange={onBackgroundColorChange}", "<HexColorInput"],
  },
  {
    file: APPICON,
    label: "Badge Color",
    value: "badgeColor",
    writes: ["onChange={onBadgeColorChange}", "<HexColorInput"],
  },
  {
    file: BGREMOVER,
    label: "Solid color",
    value: "settings.backgroundColor",
    writes: ['onUpdateSetting("backgroundColor", value)'],
    addedCaption: true,
  },
  {
    file: BGREMOVER,
    label: "Gradient start",
    value: "settings.gradientFrom",
    writes: ['onUpdateSetting("gradientFrom", value)'],
    addedCaption: true,
  },
  {
    file: BGREMOVER,
    label: "Gradient end",
    value: "settings.gradientTo",
    writes: ['onUpdateSetting("gradientTo", value)'],
    addedCaption: true,
  },
  {
    file: HTML2IMG,
    label: "Background canvas",
    value: "backgroundColor",
    writes: ["onChange={onBackgroundColorChange}", "disabled={fullPage}"],
  },
  {
    file: ANSI,
    label: "Custom Background",
    value: "settings.customBackground",
    writes: ['onUpdateSetting("customBackground", value)'],
    wasH11: true,
  },
  {
    file: ASCII,
    label: "Custom Background",
    value: "settings.customBackground",
    writes: ['onUpdateSetting("customBackground", value)'],
    wasH11: true,
  },
  {
    file: EMOJI,
    label: "Custom Background",
    value: "settings.customBackground",
    writes: ['onUpdateSetting("customBackground", value)'],
    wasH11: true,
  },
  {
    file: LINEART,
    label: "Custom Background",
    value: "settings.customBackground",
    writes: ['onUpdateSetting("customBackground", value)'],
    wasH11: true,
  },
  {
    file: PIXEL,
    label: "Custom Background",
    value: "settings.customBackground",
    writes: ['onUpdateSetting("customBackground", value)'],
    wasH11: true,
  },
  {
    file: MEME,
    label: "Text Color",
    value: "layer.color",
    writes: ["updateCurrentLayer({ color: value })"],
  },
  {
    file: MEME,
    label: "Stroke Color",
    value: "layer.strokeColor",
    writes: ["updateCurrentLayer({ strokeColor: value })"],
  },
  {
    file: WATERMARK,
    label: "Text Color",
    value: "layer.textColor || layer.color",
    writes: ["onChange({ textColor: value, color: value })"],
  },
  {
    file: WATERMARK,
    label: "Stroke Color",
    value: "layer.strokeColor",
    writes: ["onChange({ strokeColor: value })"],
  },
  {
    file: WATERMARK,
    label: "Background Color",
    value: "layer.backgroundColor",
    writes: ["onChange({ backgroundColor: value })"],
  },
  {
    file: WATERMARK,
    label: "Accent / Border",
    value: "layer.accentColor || layer.borderColor || layer.stampColor",
    writes: ["accentColor: value, borderColor: value, stampColor: value"],
  },
  {
    file: "src/features/before-after-combiner/components/BeforeAfterSettingsCard.tsx",
    label: "Background",
    value: "background",
    writes: ["onChange={onBackgroundChange}"],
  },
  {
    file: "src/features/collage-maker/components/CollageSettingsCard.tsx",
    label: "Background",
    value: "background",
    writes: ["onChange={onBackgroundChange}"],
  },
  {
    file: "src/features/qr-code-studio/components/QrSettingsCard.tsx",
    label: "Code color",
    value: "dark",
    writes: ["onChange={onDarkChange}"],
  },
  {
    file: "src/features/qr-code-studio/components/QrSettingsCard.tsx",
    label: "Background color",
    value: "light",
    writes: ["onChange={onLightChange}"],
  },
  {
    file: "src/features/redact-brush/components/RedactSettingsCard.tsx",
    label: "Fill color",
    value: "solidColor",
    writes: ["onChange={onSolidColorChange}"],
  },
  {
    file: "src/features/screenshot-beautifier/components/ScreenshotBeautifierSettingsCard.tsx",
    label: "Backdrop color",
    value: "backdropColor",
    writes: ["onChange={onBackdropColorChange}"],
  },
  {
    file: "src/features/color-splash/components/ColorSplashSettingsCard.tsx",
    label: "Colour to keep",
    value: "targetColor",
    writes: ["onChange={onTargetColorChange}"],
  },
];

const H11_FILES = SITES.filter((s) => s.wasH11)
  .map((s) => s.file)
  .sort();

type OwnerModule = {
  default: FunctionComponent<Record<string, unknown>>;
  toColorInputValue: (
    value: string | null | undefined,
    fallback: string,
  ) => string;
};

const loadOwner = async (): Promise<OwnerModule> =>
  (await import(OWNER_ABS.replace(/\\/g, "/"))) as unknown as OwnerModule;

describe("ColorField — census: what may still write a colour input by hand", () => {
  it("the walk sees the whole of src, so a broken glob cannot pass by finding nothing", () => {
    expect(ALL.length).toBeGreaterThan(400);
    expect(ALL.filter((f) => f.rel.includes("features/")).length).toBeGreaterThan(
      100,
    );
    expect(read(OWNER)).toContain("export default function ColorField");
    expect(SITES.length).toBe(25);
    expect(new Set(SITES.map((s) => s.file)).size).toBe(17);
    // The extractor is what the per-site arms are built on; if it silently
    // matched nothing, every wiring arm below would pass on an empty list.
    expect(colorFieldBlocks(read(WATERMARK))).toHaveLength(4);
    expect(colorFieldBlocks(read(APPICON))).toHaveLength(2);
  });

  it("refuses a hand-written colour input outside the owner and the one exemption", () => {
    const offenders: string[] = [];
    ALL.forEach((file) => {
      if (file.rel === OWNER) return;
      const hits = file.text.match(/type="color"/g);
      if (hits) {
        offenders.push(`${file.rel} -> ${hits.length} raw colour input(s)`);
      }
    });
    // thumbnail-creator: the caption heads a group whose first child is a
    // preset grid, so the field owner's caption shape does not fit it. Named in
    // place instead — see the last block. A new entry here is the 20th site and
    // has to be argued for, not added quietly.
    expect(offenders, "raw colour inputs outside the owner").toEqual([
      `${THUMBNAIL} -> 1 raw colour input(s)`,
    ]);
  });

  it("counts every folded site, so one cannot be deleted instead of migrated", () => {
    const expected: Array<[string, number]> = [];
    SITES.forEach((site) => {
      const found = expected.find(([rel]) => rel === site.file);
      if (found) found[1] += 1;
      else expected.push([site.file, 1]);
    });
    expected.sort((a, b) => (a[0]! < b[0]! ? -1 : 1));

    const live: Array<[string, number]> = ALL.filter(
      (f) => f.rel !== OWNER && f.text.includes("<ColorField"),
    )
      .map(
        (f) => [f.rel, colorFieldBlocks(f.text).length] as [string, number],
      )
      .sort((a, b) => (a[0]! < b[0]! ? -1 : 1));

    expect(live, "ColorField call sites per file").toEqual(expected);
    expect(
      live.reduce((total, [, n]) => total + n, 0),
      "total folded sites",
    ).toBe(25);
  });

  it("keeps each site's caption, state expression and write target", () => {
    const failures: string[] = [];
    SITES.forEach((site) => {
      const blocks = colorFieldBlocks(read(site.file)).map(flattened);
      const block = blocks.find((b) => b.includes(`label="${site.label}"`));
      if (!block) {
        failures.push(`${site.file} lost the "${site.label}" caption`);
        return;
      }
      const value = (/value=\{([^}]*)\}/.exec(block)?.[1] ?? "").trim();
      if (value !== site.value) {
        failures.push(
          `${site.file} "${site.label}" reads ${value}, expected ${site.value}`,
        );
      }
      site.writes.forEach((needle) => {
        if (!block.includes(needle)) {
          failures.push(
            `${site.file} "${site.label}" no longer writes ${needle}`,
          );
        }
      });
    });
    expect(failures, "per-site wiring").toEqual([]);
  });

  it("points every consumer at the shared module and owns no local clone", () => {
    const offenders: string[] = [];
    ALL.forEach((file) => {
      if (file.rel === OWNER) return;
      if (!file.text.includes("<ColorField")) return;
      if (!file.text.includes("shared/ui/ColorField.tsx")) {
        offenders.push(`${file.rel} renders <ColorField> without importing it`);
      }
      if (/from "\.\/ColorField\.tsx"/.test(file.text)) {
        offenders.push(`${file.rel} imports a local wrapper`);
      }
    });
    expect(offenders).toEqual([]);
    expect(
      ALL.filter((f) => f.rel !== OWNER && f.rel.endsWith("ColorField.tsx")).map(
        (f) => f.rel,
      ),
      "per-feature ColorField files",
    ).toEqual([]);
  });

  it("refuses a pass-through wrapper that only re-exports the owner", () => {
    const offenders: string[] = [];
    ALL.forEach((file) => {
      if (file.rel === OWNER) return;
      if (!file.text.includes("<ColorField")) return;
      const ownTags = [...file.text.matchAll(/<([A-Z][\w.]*)/g)].map(
        (m) => m[1],
      );
      const singleSite =
        ownTags.filter((tag) => tag === "ColorField").length === 1;
      if (singleSite && file.text.includes("<ColorField {...props}")) {
        offenders.push(file.rel);
      }
    });
    expect(offenders, "files that only re-export the owner").toEqual([]);
  });

  it("collapses the five measured box shapes to the owner's two arms", () => {
    // The deleted h-11 swatch class may not come back inside a card either.
    expect(
      ALL.filter(
        (f) =>
          f.rel !== OWNER && /h-11 rounded-lg border outline-none/.test(f.text),
      ).map((f) => f.rel),
      "cards still hand-writing the h-11 swatch",
    ).toEqual([]);
    expect(H11_FILES.length).toBe(5);
    expect(containing("toColorInputValue").sort()).toEqual([OWNER]);
    // The helper watermark's four sites called by hand is folded, not copied.
    expect(containing("getColorInputValue")).toEqual([]);
  });
});

describe("ColorField — the owner contract", () => {
  it("associates the caption with the swatch, which 19 of 19 sites lacked", async () => {
    const owner = await loadOwner();
    const html = renderToStaticMarkup(
      createElement(owner.default, {
        label: "Text Color",
        value: "#ff0000",
        onChange: () => undefined,
      }),
    );
    const htmlFor = /<label[^>]*\sfor="([^"]+)"/.exec(html)?.[1];
    const inputId = /<input[^>]*\sid="([^"]+)"/.exec(html)?.[1];
    expect(htmlFor, "the label declares a target").toBeTypeOf("string");
    expect(inputId, "the swatch carries a matching id").toBeTypeOf("string");
    expect(inputId, "label and swatch are associated").toBe(htmlFor);
    expect(html).toContain('type="color"');
    expect(html).toContain(">Text Color<");
  });

  it("ships one height and one frame for the plain arm, disabled only when asked", async () => {
    const owner = await loadOwner();
    const plain = renderToStaticMarkup(
      createElement(owner.default, {
        label: "Custom Background",
        value: "#ffffff",
        onChange: () => undefined,
      }),
    );
    const input = /<input[^>]*>/.exec(plain)?.[0] ?? "";
    expect(/class="([^"]*)"/.exec(input)?.[1]).toBe(
      "w-full h-10 rounded-lg border outline-none disabled:opacity-50",
    );
    expect(input, "no disabled attribute without the prop").not.toContain(
      ' disabled=""',
    );

    const disabled = renderToStaticMarkup(
      createElement(owner.default, {
        label: "Background canvas",
        value: "#ffffff",
        disabled: true,
        onChange: () => undefined,
      }),
    );
    expect(disabled).toContain(' disabled=""');
  });

  it("links the hint only when there is one", async () => {
    const owner = await loadOwner();
    const without = renderToStaticMarkup(
      createElement(owner.default, {
        label: "Background canvas",
        value: "#ffffff",
        onChange: () => undefined,
      }),
    );
    expect(without).not.toContain("aria-describedby");

    const withHint = renderToStaticMarkup(
      createElement(owner.default, {
        label: "Background canvas",
        value: "#ffffff",
        onChange: () => undefined,
        hint: "Full Page capture ignores this canvas background.",
      }),
    );
    const describedBy = /aria-describedby="([^"]+)"/.exec(withHint)?.[1];
    expect(describedBy, "the swatch points at the hint").toBeTypeOf("string");
    expect(withHint).toContain(`id="${describedBy}"`);
    expect(withHint).toContain("Full Page capture ignores this canvas");
  });

  it("renders the companion arm beside a hex box, as app-icon shipped it", async () => {
    const owner = await loadOwner();
    const html = renderToStaticMarkup(
      createElement(owner.default, {
        label: "Badge Color",
        value: "#5c7cfa",
        onChange: () => undefined,
        children: createElement("input", { type: "text", value: "#5c7cfa" }),
      }),
    );
    expect(html).toContain('class="flex items-center gap-3"');
    const swatch = /<input[^>]*type="color"[^>]*>/.exec(html)?.[0] ?? "";
    expect(/class="([^"]*)"/.exec(swatch)?.[1]).toBe(
      "w-16 h-10 rounded-lg cursor-pointer border",
    );
    const companion = /<input(?![^>]*type="color")[^>]*>/.exec(html)?.[0] ?? "";
    expect(companion, "the companion keeps rendering after the swatch").toContain(
      'type="text"',
    );
    expect(html.indexOf('type="text"')).toBeGreaterThan(
      html.indexOf('type="color"'),
    );
  });

  it("paints the declared fallback for anything that is not a full hex", async () => {
    const owner = await loadOwner();
    // The defect this fold owns: `input[type=color]` silently shows #000000 for
    // a value the state still holds, so an unguarded companion text box can put
    // `#f` in a card and leave a swatch that disagrees with it on screen.
    const cases: Array<[string | null | undefined, string, string]> = [
      ["#123456", "#000000", "#123456"],
      ["123456", "#ffffff", "#ffffff"],
      ["#f", "#ffffff", "#ffffff"],
      ["not-a-color", "#5c7cfa", "#5c7cfa"],
      [undefined, "#000000", "#000000"],
      ["rgb(18, 52, 86)", "#000000", "#123456"],
    ];
    for (const [value, fallback, expected] of cases) {
      expect(
        owner.toColorInputValue(value, fallback),
        `${String(value)} with fallback ${fallback}`,
      ).toBe(expected);
      const html = renderToStaticMarkup(
        createElement(owner.default, {
          label: "Hex",
          value,
          fallback,
          onChange: () => undefined,
        }),
      );
      expect(
        html,
        "the swatch never disagrees with its fallback",
      ).toContain(`value="${expected}"`);
    }
  });
});

describe("thumbnail-creator — the one enumerated exemption", () => {
  it("names its swatch in place, with no new copy and no layout change", () => {
    const source = read(THUMBNAIL);
    expect(count(source, 'type="color"')).toBe(1);
    // The group caption is now also the swatch's accessible name; it was the
    // only text there, and inventing a caption for one control is not this
    // batch's call to make.
    expect(source).toContain("const swatchId = useId();");
    expect(flattened(source)).toContain(
      '<label htmlFor={swatchId} className="block text-sm font-medium"',
    );
    expect(flattened(source)).toContain(
      '<input id={swatchId} type="color" value={bgColor}',
    );
    expect(source).toContain("Color Palette");
    expect(source).toContain("grid grid-cols-7 gap-2");
  });
});
