import { readFileSync, readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";

import { createElement, type FunctionComponent } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

/**
 * PG-28: the companion hex text box beside a `ColorField` swatch has one owner
 * (`src/shared/ui/HexColorInput.tsx`), and it owns the *commit rule* — not the
 * colour owner.
 *
 * Census at `reports/96` found three hand-written `#rrggbb` inputs. The two in
 * app-icon-generator wrote the raw keystroke into state with no validation at
 * all, so `#f`, `#12` or `#gggggg` was a legitimate stored colour until the
 * renderer disagreed — and colour state is what export reads, not just the
 * swatch paint `ColorField` normalises. thumbnail-creator guarded the shape
 * (`/^#[0-9a-fA-F]{0,6}$/`) so garbage never landed, but committed nothing on
 * blur and let an incomplete `#12` sit in state.
 *
 * `ColorField` cannot fix this: it owns what the *swatch paints*, and the remedy
 * is "a commit rule owned by whoever holds the value", which is the text box,
 * not a new prop on the colour owner. So the box mirrors `NumberField`'s draft
 * contract — typing a complete value commits live so previews keep moving, an
 * in-progress or invalid draft commits nothing and is not snapped over mid-word,
 * and blur normalises a real hex or discards the draft back to the last
 * committed colour.
 *
 * The three arms below are the split the numeric family uses: this file proves
 * the fold (every site routes through the owner), the pure normaliser, and the
 * owner's source contract. That the *events* honour it — that an incomplete
 * draft really does not reach state and `#abc` really does normalise on blur —
 * is `tests/tools/shared-hex-color-input.spec.ts`, because only the browser sees
 * a keystroke.
 */

const ROOT = join(__dirname, "..", "..");
const OWNER = "src/shared/ui/HexColorInput.tsx";
const OWNER_ABS = join(ROOT, "src", "shared", "ui", "HexColorInput.tsx");
const COLOR_OWNER = "src/shared/ui/ColorField.tsx";
const APPICON =
  "src/features/app-icon-generator/components/AppIconSettingsCard.tsx";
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

/** Whitespace collapsed, so a prop split over source lines is one shape here. */
const flattened = (source: string): string => source.replace(/\s+/g, " ");

/**
 * Count every `<HexColorInput …>` tag in a source string. Matches the opening
 * angle bracket, so the `import HexColorInput from …` line is not mistaken for a
 * call site.
 */
function countHexInputs(source: string): number {
  return (source.match(/<HexColorInput[\s/>]/g) ?? []).length;
}

/**
 * Every `<ColorField …>` block — self-closing or with a companion child — copied
 * from `color-field-single-source.test.ts` so this guard can prove a hand-written
 * text companion is refused inside the colour owner's own call sites. Strings and
 * `{…}` expressions are skipped, so neither `fallback="#ffffff"` nor
 * `onChange({ color: value })` is mistaken for a tag boundary.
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

/** The three sites that had a hand-written hex companion, with the owner's count. */
const SITES: Array<{ file: string; count: number }> = [
  { file: APPICON, count: 2 },
  { file: THUMBNAIL, count: 1 },
];

type OwnerModule = {
  default: FunctionComponent<Record<string, unknown>>;
  normalizeHexColor: (raw: string) => string | null;
};

const loadOwner = async (): Promise<OwnerModule> =>
  (await import(OWNER_ABS.replace(/\\/g, "/"))) as unknown as OwnerModule;

describe("HexColorInput — census: what may still hand-write a hex companion", () => {
  it("the walk sees src and the tag counter is non-vacuous", () => {
    expect(ALL.length).toBeGreaterThan(400);
    expect(
      ALL.filter((f) => f.rel.includes("features/")).length,
    ).toBeGreaterThan(100);
    expect(read(OWNER)).toContain("export default function HexColorInput");
    // The counter is what the per-site arms are built on; a planted pair proves
    // it matches, and an absent tag proves it does not fire on nothing.
    expect(countHexInputs('<HexColorInput value="#fff" />\n<HexColorInput/>')).toBe(
      2,
    );
    expect(countHexInputs('<div><ColorField value="#fff" /></div>')).toBe(0);
    // It must not count the import line.
    expect(
      countHexInputs('import HexColorInput from "x";\n<HexColorInput />'),
    ).toBe(1);
  });

  it("counts every folded site, so one cannot be deleted instead of migrated", () => {
    const live = ALL.filter(
      (f) => f.rel !== OWNER && countHexInputs(f.text) > 0,
    )
      .map((f) => [f.rel, countHexInputs(f.text)] as [string, number])
      .sort((a, b) => (a[0]! < b[0]! ? -1 : 1));

    const expected = SITES.map((s) => [s.file, s.count] as [string, number]).sort(
      (a, b) => (a[0]! < b[0]! ? -1 : 1),
    );
    expect(live, "HexColorInput call sites per file").toEqual(expected);
    expect(
      live.reduce((total, [, n]) => total + n, 0),
      "total folded sites",
    ).toBe(3);
  });

  it("refuses a hand-written text companion inside any ColorField block", () => {
    const offenders: string[] = [];
    ALL.forEach((file) => {
      if (file.rel === OWNER || file.rel === COLOR_OWNER) return;
      colorFieldBlocks(file.text).forEach((block) => {
        if (flattened(block).includes('type="text"') && !block.includes("<HexColorInput")) {
          offenders.push(`${file.rel}: a ColorField still hand-writes its hex box`);
        }
      });
    });
    expect(offenders).toEqual([]);
  });

  it("thumbnail-creator's swatch keeps its own pair, and its box is the owner", () => {
    // The palette group stays a hand-written swatch (PG-21 exemption), but the
    // companion that used to hand-roll `/^#[0-9a-fA-F]{0,6}$/` is now the owner.
    const source = read(THUMBNAIL);
    expect(source).toContain('type="color"');
    expect(source).toContain("<HexColorInput");
    expect(source).not.toContain('type="text"');
    // The exact old anti-pattern must not survive anywhere — it was replaced,
    // not copied into the owner.
    expect(containing("/^#[0-9a-fA-F]{0,6}$/")).toEqual([]);
  });

  it("is the only definer of the commit rule, and consumers import the module", () => {
    expect(containing("export function normalizeHexColor").sort()).toEqual([OWNER]);
    const offenders: string[] = [];
    ALL.forEach((file) => {
      if (file.rel === OWNER) return;
      if (countHexInputs(file.text) === 0) return;
      if (!file.text.includes("shared/ui/HexColorInput.tsx")) {
        offenders.push(`${file.rel} renders <HexColorInput> without importing it`);
      }
    });
    expect(offenders).toEqual([]);
    expect(
      ALL.filter(
        (f) => f.rel !== OWNER && f.rel.endsWith("HexColorInput.tsx"),
      ).map((f) => f.rel),
      "per-feature clones",
    ).toEqual([]);
  });
});

describe("HexColorInput — the normaliser", () => {
  it("accepts #rgb/#rrggbb, lowercases, and rejects everything incomplete", async () => {
    const owner = await loadOwner();
    const cases: Array<[string, string | null]> = [
      ["#aabbcc", "#aabbcc"],
      ["#AABBCC", "#aabbcc"],
      ["#abc", "#aabbcc"],
      ["#FFF", "#ffffff"],
      [" #ffffff ", "#ffffff"],
      ["#123456", "#123456"],
      // Incomplete and invalid drafts normalise to null so blur discards them.
      ["#12", null],
      ["#f", null],
      ["#", null],
      ["", null],
      ["ff0000", null],
      ["#gggggg", null],
      ["#abcd1234", null],
      ["not-a-color", null],
      ["#ff00", null],
    ];
    const accepted = cases.filter(([, out]) => out !== null).length;
    const refused = cases.filter(([, out]) => out === null).length;
    expect(accepted, "the table is not vacuously all-null").toBeGreaterThan(0);
    expect(refused, "the table is not vacuously all-pass").toBeGreaterThan(0);
    for (const [raw, expected] of cases) {
      expect(owner.normalizeHexColor(raw), `normalizeHexColor(${JSON.stringify(raw)})`).toBe(
        expected,
      );
    }
  });
});

describe("HexColorInput — the owner contract (source)", () => {
  const src = read(OWNER);

  it("commits a complete value live and never the raw draft", () => {
    // Live-commit is gated on a full hex; there is no bare `onChange(raw)` or
    // `onChange(event.target.value)` that would smuggle `#f` into state.
    expect(src).toContain("HEX6.test(raw.trim())");
    expect(src).not.toMatch(/onChange\(event\.target\.value\)/);
    expect(src).not.toMatch(/onChange\(raw\)/);
  });

  it("on blur normalises or discards, and always releases the draft", () => {
    expect(src).toContain("normalizeHexColor(draft ?? \"\")");
    expect(src).toContain("setDraft(null)");
    // A null normalisation must not call onChange — the invalid draft is dropped.
    expect(src).toContain("if (normalized !== null && normalized !== value)");
  });

  it("mirrors the NumberField draft model it is named after", () => {
    // The state that shows the draft or the committed value, exactly as
    // shared/ui/NumberField.tsx does, so an in-progress word is not snapped back.
    expect(src).toContain("useState<string | null>(null)");
    expect(src).toContain("const display = draft ?? value;");
    expect(src).toContain("value={display}");
  });
});

describe("HexColorInput — the owner contract (rendered)", () => {
  it("renders a text box that shows the committed value and names itself", async () => {
    const owner = await loadOwner();
    const html = renderToStaticMarkup(
      createElement(owner.default, {
        value: "#ff0000",
        "aria-label": "Background colour hex",
        onChange: () => undefined,
      }),
    );
    expect(html).toContain('type="text"');
    expect(html).toContain('value="#ff0000"');
    expect(html).toContain('placeholder="#000000"');
    expect(html).toContain('aria-label="Background colour hex"');
    expect(html).toContain('spellCheck="false"');
    expect(html).toContain('autoComplete="off"');
    // The default frame the census sites used — no card hand-writes it again.
    expect(html).toContain(
      "w-32 px-3 py-2 rounded-lg border text-sm font-mono",
    );
  });

  it("honours an overridden className and placeholder, and never invents a value", async () => {
    const owner = await loadOwner();
    const html = renderToStaticMarkup(
      createElement(owner.default, {
        value: "#ffffff",
        placeholder: "#rrggbb",
        className: "flex-1 custom-frame",
        onChange: () => undefined,
      }),
    );
    expect(html).toContain('class="flex-1 custom-frame"');
    expect(html).not.toContain("w-32 px-3");
    expect(html).toContain('placeholder="#rrggbb"');
    // No typing, no blur: the committed value is what renders, not a fallback.
    expect(html).toContain('value="#ffffff"');
  });
});
