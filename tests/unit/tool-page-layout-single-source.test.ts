import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join, relative, sep } from "node:path";

import { createElement, type FunctionComponent } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

/**
 * Stage 1 item 4: the 26 features that each hand-wrote the same two-column page
 * shell now share `src/shared/ui/ToolPageLayout.tsx` (`reports/68`).
 *
 * Three claims, proved separately:
 *
 * 1. EQUIVALENCE. `fixtures/tool-page-layout-pre-merge/*` holds the 26 originals
 *    verbatim as they stood at `50c7b5d`. Each one is rendered beside the shared
 *    shell over the same slots and the grid subtree must agree — the shell may add
 *    the wrapper and the status banner around it, it may not restyle the grid.
 * 2. LEDGER. One frozen row per tool records the knobs the census measured
 *    (columns, gap, sidebar stacking, max width, padding) and every migrated page
 *    must still state exactly that row. A page editing its own geometry to something
 *    the app never measured fails here, not in a browser.
 * 3. SINGLE SOURCE. No feature owns a `*Layout.tsx` any more, no feature writes a
 *    shell grid of its own outside the three pages the census excluded, and every
 *    consumer imports the shared module.
 *
 * The three excluded pages (advanced-cropper, meme-generator, watermark-tool) are
 * recorded, not converted: reports/68 §5 measured a `lg:` breakpoint, a JS-chosen
 * third column and a left column with no `min-w-0` respectively, and bending the
 * contract to absorb an accidental local deviation is what §4 forbids.
 *
 * The Tailwind literal check is not pedantry: v4 only emits a utility it can see in
 * source at build time, so a shell that composed `xl:grid-cols-[…]` from numbers
 * would render one column on every page and fail nothing but the layout.
 */

const ROOT = join(__dirname, "..", "..");
const SHARED_PATH = join(ROOT, "src", "shared", "ui", "ToolPageLayout.tsx");
const FIXTURE_DIR = join(__dirname, "fixtures", "tool-page-layout-pre-merge");

const DEFAULT_MAX_WIDTH = "1760px";
const DEFAULT_PADDING = "px-4 sm:px-6 lg:px-8 py-8";
const DEFAULT_GAP = "gap-8";

const OUTLIERS = ["advanced-cropper", "meme-generator", "watermark-tool"];

/** The measured knobs of every migrated shell, transcribed from `50c7b5d`. */
const SHELL_LEDGER = [
  { feature: "app-icon-generator", columns: "xl:grid-cols-[minmax(0,1.25fr)_420px]", gap: "gap-8", stackRight: true, maxWidth: "1760px", padding: "px-4 sm:px-6 lg:px-8 py-8" },
  { feature: "background-remover", columns: "xl:grid-cols-[minmax(0,1.35fr)_380px]", gap: "gap-8", stackRight: false, maxWidth: "1680px", padding: "px-4 sm:px-6 lg:px-8 py-8" },
  { feature: "blackpink-creator", columns: "xl:grid-cols-[minmax(0,1.2fr)_420px]", gap: "gap-8", stackRight: true, maxWidth: "1760px", padding: "px-4 sm:px-6 lg:px-8 py-8" },
  { feature: "bluearchive-logo", columns: "xl:grid-cols-[minmax(0,1.4fr)_420px]", gap: "gap-8", stackRight: true, maxWidth: "1760px", padding: "px-4 sm:px-6 lg:px-8 py-8" },
  { feature: "color-palette-extractor", columns: "xl:grid-cols-[minmax(0,1.3fr)_420px]", gap: "gap-8", stackRight: true, maxWidth: "1760px", padding: "px-4 sm:px-6 lg:px-8 py-8" },
  { feature: "duotone-creator", columns: "xl:grid-cols-[minmax(0,1.2fr)_420px]", gap: "gap-8", stackRight: true, maxWidth: "1760px", padding: "px-4 sm:px-6 lg:px-8 py-8" },
  { feature: "face-blur", columns: "xl:grid-cols-[minmax(0,1.45fr)_460px]", gap: "gap-10", stackRight: false, maxWidth: "1760px", padding: "px-4 sm:px-6 lg:px-8 py-8" },
  { feature: "html-to-image", columns: "xl:grid-cols-[minmax(0,1.35fr)_420px]", gap: "gap-8", stackRight: false, maxWidth: "1520px", padding: "px-4 sm:px-6 lg:px-8 py-6" },
  { feature: "ico-converter", columns: "xl:grid-cols-[minmax(0,1.2fr)_420px]", gap: "gap-8", stackRight: true, maxWidth: "1760px", padding: "px-4 sm:px-6 lg:px-8 py-8" },
  { feature: "image-compressor", columns: "xl:grid-cols-[minmax(0,1.35fr)_440px]", gap: "gap-8", stackRight: false, maxWidth: "1760px", padding: "px-4 sm:px-6 lg:px-8 py-8" },
  { feature: "image-resizer", columns: "xl:grid-cols-[minmax(0,1.35fr)_440px]", gap: "gap-8", stackRight: false, maxWidth: "1760px", padding: "px-4 sm:px-6 lg:px-8 py-8" },
  { feature: "image-to-ansi-art", columns: "xl:grid-cols-[minmax(0,1.35fr)_440px]", gap: "gap-8", stackRight: false, maxWidth: "1760px", padding: "px-4 sm:px-6 lg:px-8 py-8" },
  { feature: "image-to-ascii", columns: "xl:grid-cols-[minmax(0,1.35fr)_440px]", gap: "gap-8", stackRight: true, maxWidth: "1760px", padding: "px-4 sm:px-6 lg:px-8 py-8" },
  { feature: "image-to-emoji-mosaic", columns: "xl:grid-cols-[minmax(0,1.35fr)_440px]", gap: "gap-8", stackRight: false, maxWidth: "1760px", padding: "px-4 sm:px-6 lg:px-8 py-8" },
  { feature: "image-to-line-art", columns: "xl:grid-cols-[minmax(0,1.35fr)_440px]", gap: "gap-8", stackRight: false, maxWidth: "1760px", padding: "px-4 sm:px-6 lg:px-8 py-8" },
  { feature: "image-to-pixel", columns: "xl:grid-cols-[minmax(0,1.3fr)_440px]", gap: "gap-8", stackRight: true, maxWidth: "1760px", padding: "px-4 sm:px-6 lg:px-8 py-8" },
  { feature: "image-upscaler", columns: "xl:grid-cols-[minmax(0,1.35fr)_440px]", gap: "gap-8", stackRight: false, maxWidth: "1760px", padding: "px-4 sm:px-6 lg:px-8 py-8" },
  { feature: "lowres-generator", columns: "xl:grid-cols-[minmax(0,1.35fr)_440px]", gap: "gap-8", stackRight: false, maxWidth: "1760px", padding: "px-4 sm:px-6 lg:px-8 py-8" },
  { feature: "metadata-viewer", columns: "xl:grid-cols-[minmax(0,1.4fr)_420px]", gap: "gap-8", stackRight: false, maxWidth: "1760px", padding: "px-4 sm:px-6 lg:px-8 py-8" },
  { feature: "ocr-reader", columns: "xl:grid-cols-[minmax(0,1.45fr)_420px]", gap: "gap-8", stackRight: false, maxWidth: "1840px", padding: "px-4 sm:px-6 lg:px-8 py-8" },
  { feature: "paperwriter-creator", columns: "xl:grid-cols-[minmax(0,1.2fr)_420px]", gap: "gap-8", stackRight: true, maxWidth: "1760px", padding: "px-4 sm:px-6 lg:px-8 py-8" },
  { feature: "pdf-converter", columns: "xl:grid-cols-[minmax(0,1.45fr)_420px]", gap: "gap-8", stackRight: false, maxWidth: "1840px", padding: "px-4 sm:px-6 lg:px-8 py-8" },
  { feature: "phlogo-creator", columns: "xl:grid-cols-[minmax(0,1.2fr)_420px]", gap: "gap-8", stackRight: true, maxWidth: "1760px", padding: "px-4 sm:px-6 lg:px-8 py-8" },
  { feature: "pokemon-card-creator", columns: "xl:grid-cols-[minmax(0,1.2fr)_440px]", gap: "gap-8", stackRight: true, maxWidth: "1760px", padding: "px-4 sm:px-6 lg:px-8 py-8" },
  { feature: "statistic-frame-creator", columns: "xl:grid-cols-[minmax(0,1.2fr)_420px]", gap: "gap-8", stackRight: true, maxWidth: "1760px", padding: "px-4 sm:px-6 lg:px-8 py-8" },
  { feature: "svg-converter", columns: "xl:grid-cols-[minmax(0,1.2fr)_420px]", gap: "gap-8", stackRight: true, maxWidth: "1760px", padding: "px-4 sm:px-6 lg:px-8 py-8" },
  { feature: "thumbnail-creator", columns: "xl:grid-cols-[minmax(0,1.2fr)_420px]", gap: "gap-8", stackRight: true, maxWidth: "1760px", padding: "px-4 sm:px-6 lg:px-8 py-8" },
  { feature: "wasted-creator", columns: "xl:grid-cols-[minmax(0,1.2fr)_420px]", gap: "gap-8", stackRight: true, maxWidth: "1760px", padding: "px-4 sm:px-6 lg:px-8 py-8" },
];

const read = (rel: string): string =>
  readFileSync(join(ROOT, rel), "utf8").replace(/\r\n/g, "\n");

const pageFileOf = (feature: string): string => {
  const dir = join(ROOT, "src", "features", feature);
  const name = readdirSync(dir).find((f) => f.endsWith("Page.tsx"));
  if (!name) throw new Error(`${feature}: no *Page.tsx`);
  return `src/features/${feature}/${name}`;
};

/** Fixture name -> the original file it froze. */
const fixtureNameOf = (feature: string): string => {
  const name = readdirSync(FIXTURE_DIR).find((f) => f.startsWith(`${feature}--`));
  if (!name) throw new Error(`${feature}: no golden fixture`);
  return name;
};

/**
 * The grid subtree the originals owned. `renderToStaticMarkup` has no leading
 * whitespace to trim and never self-closes a `<div>`, so counting `<div` against
 * `</div>` from the first `<div class="grid ` is exact.
 */
function gridSubtree(markup: string): string {
  const start = markup.indexOf('<div class="grid ');
  if (start < 0) throw new Error("no grid div in markup");
  let depth = 0;
  let i = start;
  while (i < markup.length) {
    if (markup.startsWith("<div", i)) {
      depth += 1;
      i = markup.indexOf(">", i) + 1;
    } else if (markup.startsWith("</div>", i)) {
      depth -= 1;
      i += 6;
      if (depth === 0) return markup.slice(start, i);
    } else {
      i += 1;
    }
  }
  throw new Error("unbalanced grid markup");
}

type SlotProps = { left: unknown; right: unknown };

/** Render through the reconciler so a component gets its props the same way a page does. */
function render(component: FunctionComponent<object>, props: object): string {
  return renderToStaticMarkup(createElement(component, props));
}

const slots = (): SlotProps => ({
  left: createElement("div", { "data-slot": "left" }),
  right: createElement("div", { "data-slot": "right" }),
});

describe("shared ToolPageLayout — the 26 originals are frozen", () => {
  const fixtureFiles = readdirSync(FIXTURE_DIR).filter((name) => name.endsWith(".tsx"));

  it("keeps every original as a golden", () => {
    // 26 frozen originals + two born-in-the-shell rows: `image-compressor` (EX-01)
    // and `image-resizer` (EX-02) never hand-wrote a shell, so their goldens state
    // the contract the shell renders rather than freezing history. They keep the
    // equivalence arm honest for the 28th consumer the same way the ledger does
    // for the other 27.
    expect(fixtureFiles.length).toBe(28);
    for (const name of fixtureFiles) {
      const source = readFileSync(join(FIXTURE_DIR, name), "utf8");
      expect(source, `${name} is a component`).toMatch(/export default function/);
      // The shape the fold assumed: grid, left cell, right cell — three class
      // strings and a min-w-0 left column. A golden that stops matching it makes
      // the equivalence arm vacuous, so it is asserted, not assumed.
      expect([...source.matchAll(/className="([^"]+)"/g)].length, `${name} has 3 class strings`).toBe(3);
      expect(source, `${name} pins its left column`).toContain('className="min-w-0"');
      expect(name, `${name} came from src/features`).toContain("--");
    }
  });

  it("has one golden per ledger row and no golden without a row", () => {
    const fromLedger = new Set(SHELL_LEDGER.map((r) => r.feature));
    const fromFixtures = new Set(fixtureFiles.map((f) => f.split("--")[0]));
    expect([...fromFixtures].sort()).toEqual([...fromLedger].sort());
  });
});

describe("shared ToolPageLayout — equivalence against the 26 originals", () => {
  it("renders the same grid as every original", async () => {
    const shared = (await import(SHARED_PATH.replace(/\\/g, "/"))).default as
      FunctionComponent<object>;

    const divergences: string[] = [];

    for (const row of SHELL_LEDGER) {
      const fixturePath = join(FIXTURE_DIR, fixtureNameOf(row.feature)).replace(/\\/g, "/");
      const original = (await import(fixturePath)).default as FunctionComponent<object>;
      const props = slots();

      const originalGrid = gridSubtree(render(original, props));
      const sharedGrid = gridSubtree(
        render(shared, {
          left: props.left,
          right: props.right,
          columns: row.columns,
          gap: row.gap,
          stackRight: row.stackRight,
        }),
      );

      // One declared difference: bluearchive-logo wrote the sidebar stack without
      // the self-start token the other 25 wrote. reports/68 §3 measured that token
      // inert — the grid's own `items-start` already puts the column where
      // self-start asks — so the shell states it once, fixed. Equalise it here and
      // nowhere else, so the fold cannot hide any other class drift.
      const normalized =
        row.feature === "bluearchive-logo"
          ? originalGrid.replace('class="space-y-4"', 'class="xl:self-start space-y-4"')
          : originalGrid;

      if (normalized !== sharedGrid) {
        divergences.push(
          `${row.feature}\n  original: ${normalized}\n  shared:   ${sharedGrid}`,
        );
      }
    }

    expect(divergences, "grid divergences").toEqual([]);
  });

  it("defaults the knobs the majority of pages share", async () => {
    const shared = (await import(SHARED_PATH.replace(/\\/g, "/"))).default as
      FunctionComponent<object>;
    const markup = render(shared, {
      ...slots(),
      // columns is required; every other knob is deliberately omitted.
      columns: "xl:grid-cols-[minmax(0,1.2fr)_420px]",
    });

    // 22 of 26 shells were 1760px wide, 25 of 26 gap-8 and 25 of 26 py-8, so those
    // are the defaults; the exceptions are written as props by their own pages.
    expect(markup).toContain("max-width:1760px");
    expect(gridSubtree(markup)).toContain("gap-8 items-start");
    expect(markup).toContain("lg:px-8 py-8 animate-fade-in");
    // 11 pages omit `stackRight`, so the default is load-bearing for them: a shell
    // that stacked the sidebar unless told otherwise would restyle those 11 layouts
    // and only this assertion would notice.
    expect(gridSubtree(markup), "the default sidebar does not stack").not.toContain(
      "space-y-4",
    );
  });

  it("puts header, status banner, grid and children in that order", async () => {
    const shared = (await import(SHARED_PATH.replace(/\\/g, "/"))).default as
      FunctionComponent<object>;
    const markup = render(shared, {
      ...slots(),
      columns: "xl:grid-cols-[minmax(0,1.2fr)_420px]",
      header: createElement("nav", { "data-slot": "header" }),
      error: "encoder refused",
      children: createElement("canvas", { "data-slot": "child" }),
    });

    const at = (needle: string): number => markup.indexOf(needle);
    expect(at('data-slot="header"')).toBeLessThan(at('role="alert"'));
    expect(at('role="alert"')).toBeLessThan(at('<div class="grid '));
    // `children` is the hidden export canvas of eight pages: it must land after the
    // grid closes, not inside a column, or it inherits a column's width.
    const grid = gridSubtree(markup);
    const gridEnd = at(grid) + grid.length;
    expect(at('data-slot="child"'), "children render after the grid").toBeGreaterThan(gridEnd);
    expect(markup.slice(gridEnd).trimEnd().endsWith("</div>"), "and inside the shell wrapper").toBe(true);
    expect(markup).toContain("encoder refused");
    // Without an error the banner must not render at all — 26 pages relied on that.
    expect(
      render(shared, { ...slots(), columns: "xl:grid-cols-[minmax(0,1.2fr)_420px]" }),
    ).not.toContain('role="alert"');
  });
});

describe("shared ToolPageLayout — the ledger", () => {
  it("pins each tool to its measured knobs", () => {
    expect(SHELL_LEDGER.length).toBe(28);

    for (const row of SHELL_LEDGER) {
      const pageRel = pageFileOf(row.feature);
      const source = read(pageRel);
      const call = /<ToolPageLayout\n([\s\S]*?)\n\s{6}(?:\/>|>)/.exec(source);
      expect(call, `${pageRel} renders the shell`).not.toBeNull();
      const block = call![1]!;

      expect(block, `${row.feature}: columns`).toContain(`columns="${row.columns}"`);
      if (row.gap !== DEFAULT_GAP) {
        expect(block, `${row.feature}: non-default gap present`).toContain(`gap="${row.gap}"`);
      } else {
        expect(block, `${row.feature}: default gap omitted`).not.toMatch(/gap="/);
      }
      expect(block.includes("stackRight"), `${row.feature}: stackRight`).toBe(row.stackRight);
      if (row.maxWidth !== DEFAULT_MAX_WIDTH) {
        expect(block, `${row.feature}: maxWidth`).toContain(`maxWidth="${row.maxWidth}"`);
      } else {
        expect(block, `${row.feature}: default maxWidth omitted`).not.toMatch(/maxWidth="/);
      }
      if (row.padding !== DEFAULT_PADDING) {
        expect(block, `${row.feature}: padding`).toContain(`padding="${row.padding}"`);
      } else {
        expect(block, `${row.feature}: default padding omitted`).not.toMatch(/padding="/);
      }
      // The page must still route its own status text through the shell.
      expect(block, `${row.feature}: error slot wired`).toMatch(/error=\{/);
    }
  });

  it("keeps every columns value the ledger uses inside the shell's union", () => {
    const source = read("src/shared/ui/ToolPageLayout.tsx");
    const offenders = SHELL_LEDGER.map((r) => r.columns).filter(
      (value) => !new RegExp(`"${value.replace(/[[\]().]/g, (c) => `\\${c}`)}"`).test(source),
    );
    expect(
      [...new Set(offenders)],
      "Tailwind only emits a utility it can see in source, so a class the shell does not state literally does not exist",
    ).toEqual([]);
  });

  it("states the padding and gap literals the ledger uses in the shell source", () => {
    const source = read("src/shared/ui/ToolPageLayout.tsx");
    for (const value of [...new Set(SHELL_LEDGER.map((r) => r.gap))]) {
      expect(source, `gap literal ${value}`).toContain(`"${value}"`);
    }
    for (const value of [...new Set(SHELL_LEDGER.map((r) => r.padding))]) {
      expect(source, `padding literal ${value}`).toContain(`"${value}"`);
    }
  });
});

describe("shared ToolPageLayout — single source", () => {
  it("leaves no per-feature page shell under src/features", () => {
    const offenders = readdirSync(join(ROOT, "src", "features"), { recursive: true })
      .filter((entry): entry is string => typeof entry === "string")
      .filter((entry) => entry.endsWith("Layout.tsx"));
    expect(offenders, "feature-local Layout files").toEqual([]);
  });

  it("keeps the three census-excluded pages as the only hand-written shells", () => {
    const shellGrid = /grid grid-cols-1 (?:xl|lg):grid-cols-\[/;
    const writers: string[] = [];
    for (const entry of readdirSync(join(ROOT, "src", "features"))) {
      const name = readdirSync(join(ROOT, "src", "features", entry)).find((f) =>
        f.endsWith("Page.tsx"),
      );
      if (!name) continue;
      // Scoped to the page file, because that is where a page shell lives. A card
      // that splits its own preview into two columns (pdf-converter writes
      // `xl:grid-cols-[320px_minmax(0,1fr)]` inside PdfPreviewCard.tsx:69) is a
      // different shape with a different owner: reports/68 §6 records it as an
      // adjacent repetition, this contract does not absorb it.
      if (shellGrid.test(read(`src/features/${entry}/${name}`))) writers.push(entry);
    }
    // A fourth hand-written page shell shows up as an extra entry, not as a
    // matching count.
    expect(writers.sort(), "pages still writing their own shell grid").toEqual(
      [...OUTLIERS].sort(),
    );
  });

  it("points every shell consumer at the shared module", () => {
    const offenders: string[] = [];
    const walk = (directory: string): void => {
      for (const entry of readdirSync(directory, { withFileTypes: true })) {
        const full = join(directory, entry.name);
        if (entry.isDirectory()) {
          walk(full);
          continue;
        }
        if (!entry.name.endsWith(".tsx")) continue;
        const source = readFileSync(full, "utf8");
        for (const match of source.matchAll(/from\s+"([^"]*ToolPageLayout\.tsx)"/g)) {
          if (!match[1]!.endsWith("shared/ui/ToolPageLayout.tsx")) {
            offenders.push(`${relative(ROOT, full).split(sep).join("/")} -> ${match[1]}`);
          }
        }
      }
    };
    walk(join(ROOT, "src", "features"));
    expect(offenders, "shell imports that are not the shared module").toEqual([]);
  });

  it("is imported by exactly the 28 ledger pages", () => {
    const consumers = SHELL_LEDGER.filter((row) =>
      read(pageFileOf(row.feature)).includes("<ToolPageLayout"),
    );
    expect(consumers.length).toBe(28);
    expect(existsSync(SHARED_PATH)).toBe(true);
  });
});
