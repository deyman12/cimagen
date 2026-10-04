// IN-10 (mandate HD-05): the discovery edge table, its resolution, and its
// opt-in wiring.
//
// The measured starting point (`reports/78`): the catalogue has no relationship
// data at all, and the obvious mechanical answer — rank tools by tag overlap —
// was measured and rejected. `generator` sits on 11 of 29 tools and `converter`
// on 9, so an overlap ranking returns the whole category, and the only pairs
// surviving a two-or-more-overlap threshold are same-category pairs the category
// already names. What discriminates is a tag shared by *exactly two* tools: there
// are nine, five of which name a real job family and four of which name a
// homonym or an incidental verb. So the table is authored, and this ledger is the
// record of that authoring — the five accepted edges, the four refused, and the
// failure a future edit hits if an edge is added or dropped without being
// adjudicated first.
//
// What this layer can prove: the table's exact contents, that it is symmetric and
// resolvable against the real catalogue, that an unlinked id resolves to nothing,
// and which page files hold a call site. What it cannot prove: that the card is
// *visible* on an adopted page or *absent* on the other 19 — those are render
// claims, so they live in tests/smoke/related-tools.spec.ts.
import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

import { tools } from "../../src/content/tools.js";
import { toolRelationships } from "../../src/content/toolRelationships.js";
import { getRelatedTools } from "../../src/shared/lib/relatedTools.js";

const FEATURES_DIR = join(process.cwd(), "src", "features");

/** The five pairs `reports/78` accepted, written out rather than derived. */
const ACCEPTED_PAIRS: [string, string][] = [
  ["statistic-frame", "wasted"], // tag `overlay`
  ["metadata", "color-palette-extractor"], // tag `metadata`
  ["pokemoncard", "meme-generator"], // tag `template`
  ["ico-converter", "app-icon-generator"], // tag `app icon`
  ["image-to-ascii", "image-to-ansi-art"], // tag `terminal`
];

/**
 * The four tags that also sit on exactly two tools and were refused. Each reason
 * is a claim about the *tools*, so dropping one of these edges is a product
 * decision, not a tidy-up — which is why the refusals are pinned as data.
 */
const REFUSED_PAIRS: { pair: [string, string]; tag: string; reason: string }[] =
  [
    {
      pair: ["phlogo", "watermark-tool"],
      tag: "brand",
      reason:
        "logo parody makes an image *about* a brand; watermark protects one. Opposite intents.",
    },
    {
      pair: ["image-to-ascii", "html-to-image"],
      tag: "export",
      reason:
        "`export` is a verb every tool has; here it only means both can emit a file.",
    },
    {
      pair: ["image-to-emoji-mosaic", "face-blur"],
      tag: "mosaic",
      reason:
        "one mosaic is a stylised tile output, the other is pixelation applied to hide a face.",
    },
    {
      pair: ["face-blur", "background-remover"],
      tag: "offline",
      reason:
        "`offline` is a runtime property of the model, not a relationship between jobs.",
    },
  ];

function pageFilesRenderingTheCard(): string[] {
  const found: string[] = [];
  for (const feature of readdirSync(FEATURES_DIR)) {
    const dir = join(FEATURES_DIR, feature);
    if (!statSync(dir).isDirectory()) continue;
    for (const entry of readdirSync(dir)) {
      if (!entry.endsWith("Page.tsx")) continue;
      const file = join(dir, entry);
      if (readFileSync(file, "utf8").includes("<RelatedToolsCard")) {
        found.push(`src/features/${feature}/${entry}`);
      }
    }
  }
  return found.sort();
}

/**
 * Page file -> the id it opts in as. Written out because a page pointing at its
 * neighbour's id renders the right card for the wrong page, and nothing derived
 * from the table would notice.
 */
const CALL_SITES: Record<string, string> = {
  "src/features/app-icon-generator/AppIconGeneratorPage.tsx":
    "app-icon-generator",
  "src/features/color-palette-extractor/ColorPaletteExtractorPage.tsx":
    "color-palette-extractor",
  "src/features/ico-converter/IcoConverterPage.tsx": "ico-converter",
  "src/features/image-to-ansi-art/ImageToAnsiArtPage.tsx": "image-to-ansi-art",
  "src/features/image-to-ascii/ImageToAsciiConverterPage.tsx": "image-to-ascii",
  "src/features/meme-generator/MemeGeneratorPage.tsx": "meme-generator",
  "src/features/metadata-viewer/MetadataViewerPage.tsx": "metadata",
  "src/features/pokemon-card-creator/PokemonCardCreatorPage.tsx": "pokemoncard",
  "src/features/statistic-frame-creator/StatisticFrameCreatorPage.tsx":
    "statistic-frame",
  "src/features/wasted-creator/WastedCreatorPage.tsx": "wasted",
};

describe("related tools ledger (IN-10 / HD-05)", () => {
  it("holds exactly the five adjudicated pairs, in both directions", () => {
    const expected = ACCEPTED_PAIRS.flatMap(([a, b]) => [
      [a, [b]] as const,
      [b, [a]] as const,
    ]);
    const actual = Object.entries(toolRelationships)
      .map(([key, value]) => [key, [...value]] as const)
      .sort((x, y) => (x[0] < y[0] ? -1 : 1));
    expect(actual).toEqual(
      [...expected]
        .map(([key, value]) => [key, [...value]] as const)
        .sort((x, y) => (x[0] < y[0] ? -1 : 1)),
    );
  });

  it("names a real tool id at every key and every target", () => {
    const ids = new Set(tools.map((tool) => tool.id));
    for (const [key, targets] of Object.entries(toolRelationships)) {
      expect(ids.has(key), `key ${key}`).toBe(true);
      for (const target of targets) {
        expect(ids.has(target), `${key} -> ${target}`).toBe(true);
      }
    }
  });

  it("is symmetric: an edge is never one-directional", () => {
    // HD-05 accepts "these do the same job", which is symmetric by nature. A
    // one-way row would be a *next step* claim, and that needs its own evidence
    // per edge — so a directional edit here is refused by this arm, not by a
    // comment.
    for (const [key, targets] of Object.entries(toolRelationships)) {
      for (const target of targets) {
        expect(
          toolRelationships[target] ?? [],
          `${target} points back at ${key}`,
        ).toContain(key);
      }
    }
  });

  it("never relates a tool to itself", () => {
    for (const [key, targets] of Object.entries(toolRelationships)) {
      expect(targets, key).not.toContain(key);
    }
  });

  it("keeps the four refused homonym pairs out of the table", () => {
    for (const { pair, tag, reason } of REFUSED_PAIRS) {
      const [a, b] = pair;
      expect(toolRelationships[a] ?? [], `${a} vs ${b}: ${reason}`).not.toContain(
        b,
      );
      expect(toolRelationships[b] ?? [], `${b} vs ${a}: ${reason}`).not.toContain(
        a,
      );
      // Non-vacuous: the refusal is about a tag that really does connect them,
      // otherwise this arm would be pinning a pair that was never a candidate.
      const shared = tools
        .find((tool) => tool.id === a)!
        .tags.filter((t) => tools.find((tool) => tool.id === b)!.tags.includes(t));
      expect(shared, `${a} + ${b} share ${tag}`).toContain(tag);
    }
  });

  it("resolves a linked tool to the exact card text the page will show", () => {
    // Written out rather than re-read from `tools.ts`: an assertion that derives
    // its expectation from the same file it is checking stays green through a
    // relabel, and this is the arm that has to see one.
    expect(getRelatedTools("ico-converter")).toEqual([
      expect.objectContaining({
        id: "app-icon-generator",
        title: "App Icon Generator",
        href: "/app-icon-generator",
        category: "Convert",
      }),
    ]);
    expect(getRelatedTools("app-icon-generator").map((tool) => tool.id)).toEqual([
      "ico-converter",
    ]);
  });

  it("resolves the tools with no authored relation to nothing at all", () => {
    // The other half of "opt-in": 19 of 29 tools have no edge, and the card must
    // not be handed a fabricated neighbour to fill the space.
    const unlinked = tools
      .map((tool) => tool.id)
      .filter((id) => !(id in toolRelationships));
    expect(unlinked).toHaveLength(19);
    for (const id of ["ocr-reader", "watermark-tool", "pdf-converter"]) {
      expect(getRelatedTools(id), id).toEqual([]);
    }
    expect(getRelatedTools("not-a-tool-id")).toEqual([]);
  });

  it("is rendered by exactly the ten adopting pages and by no other page", () => {
    // Ungated on purpose: this walks every page file, so a page that quietly
    // drops its call site changes the list rather than going unchecked, and a
    // page that adopts a card without an adjudicated edge fails here first.
    expect(pageFilesRenderingTheCard()).toEqual(Object.keys(CALL_SITES).sort());
  });

  it("passes each adopting page its own tool id, not the neighbouring one", () => {
    for (const file of pageFilesRenderingTheCard()) {
      const source = readFileSync(join(process.cwd(), file), "utf8");
      const ids = [
        ...source.matchAll(/<RelatedToolsCard\s+sourceId="([^"]+)"/g),
      ].map((match) => match[1]);
      expect(ids, `${file} has exactly one call site`).toHaveLength(1);
      const sourceId = ids[0] ?? "";
      expect(sourceId, `${file} opts in as the tool it belongs to`).toBe(
        CALL_SITES[file],
      );
      expect(
        toolRelationships[sourceId],
        `${sourceId} has an authored edge to render`,
      ).toBeDefined();
    }
  });
});
