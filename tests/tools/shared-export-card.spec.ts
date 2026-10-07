import { expect, test, type Locator, type Page } from "@playwright/test";
import { appUrl, FIXTURES, realErrors, trackErrors } from "../helpers/app";

// PG-09. `tests/unit/export-card-single-source.test.ts` proves every export card
// composes `CreatorExportCardShell` and that no card re-authors its box, heading,
// caption or metadata grid. What only the browser can prove is that the 24 routes
// still show what they showed before the fold, plus the two deltas the fold
// recorded. This table is the rendered census (`.scratch/s2p09`: all 24 routes at
// 1280 and at 390, at rest and after one real upload), read once before the fold
// and re-read after. The caption, cell and button columns are byte-identical
// across the two reads; only the box padding/shadow and the metadata track count
// at 1280 moved, and only for the routes flagged here.
//
// One column of that census was wrong and is corrected here: `/html-to-image`'s
// buttons. It renders its built-in document by itself, so `disabled={!capturedCanvas}`
// clears with no user action, and both census reads caught the page mid-render and
// recorded "disabled". Full-suite contention re-ordered that race and said so. The
// pin below is the settled state, and the route is flagged `settles` so the wait is
// explicit instead of incidental. Same lesson as `shared-color-field.spec.ts`'s
// "counting before the chunk lands measures an empty column", from the other side:
// counting before a self-render lands measures the pre-render product.
//
// Button names are `textContent`, not the accessible name, because two cards put a
// description paragraph inside the button (bluearchive-logo's format grid) and the
// census measured them the same way on both sides of the fold. A trailing "?"
// means disabled at rest.
//
// One row of this table has since moved on purpose, and says so: `/ico-converter`'s
// caption and button label were rewritten by PG-33 (`reports/114`) when its export
// stopped being one file per selected size. Every other row is still the byte-level
// fold census.

type CardFacts = {
  heading: string;
  description: string | null;
  cells: string[];
  buttons: string[];
  /** Declared `grid-cols-2 md:grid-cols-4` before the fold; now 2 tracks. */
  was4Up?: boolean;
  /** Was a 16px box with no card shadow before the fold; now the shell's box. */
  wasPlainBox?: boolean;
  /**
   * The route renders itself — `html-to-image` paints its built-in document and
   * `disabled={!capturedCanvas}` clears with no user action — so the button list
   * is only stable *after* it settles. Read early, the same route answers the
   * opposite question; the throwaway census did exactly that and this table first
   * copied its answer.
   */
  settles?: boolean;
};

const CARDS: Record<string, CardFacts> = {
  "/advanced-cropper": {
    heading: "Export",
    description: null,
    cells: [],
    buttons: ["PNG?", "JPG?", "WEBP?"],
    wasPlainBox: true,
  },
  "/app-icon-generator": {
    heading: "Export",
    description:
      "Download a ZIP package with Android and iOS app icon assets once an image is uploaded.",
    cells: ["Android", "App", "Badge", "Background"],
    buttons: ["Download ZIP?"],
  },
  "/blackpink-creator": {
    heading: "Export",
    description:
      "The export is enabled once text is entered. The preview renders automatically.",
    cells: ["Text", "Canvas", "Ready", "Style"],
    buttons: ["PNG?", "JPG?", "WEBP?"],
  },
  "/bluearchive-logo": {
    heading: "Export",
    description:
      "Preview updates automatically. Download the current composition or copy a PNG to the clipboard.",
    cells: ["Left", "Right", "Transparent", "Size"],
    buttons: [
      "PNGLossless export with alpha support.",
      "PNGLossless export with alpha support.",
      "JPGSmaller file size with a white background.",
      "WEBPCompressed export with good quality at smaller sizes.",
      "Download PNG",
      "Copy PNG",
    ],
  },
  "/color-palette-extractor": {
    heading: "Export",
    description:
      "Copy or download the extracted palette in simple text, CSS variable, or JSON forms.",
    cells: ["Colors", "Samples", "Average", "Sort"],
    buttons: [
      "Copy HEX list?",
      "Copy CSS vars?",
      "Download TXT?",
      "Download JSON?",
    ],
  },
  "/duotone-creator": {
    heading: "Export",
    description:
      "Export is enabled once an image is uploaded. Preview updates live as you switch between duotone modes.",
    cells: ["Filter", "Image", "Classic", "Reverse"],
    buttons: ["PNG?", "JPG?", "WEBP?"],
  },
  "/html-to-image": {
    heading: "Export Image",
    description:
      "Download the currently rendered capture using the active viewport, scale, and presentation settings.",
    cells: ["Image size", "Viewport", "Capture", "Scale"],
    buttons: ["PNG", "JPG", "WEBP"],
    was4Up: true,
    wasPlainBox: true,
    settles: true,
  },
  "/ico-converter": {
    heading: "Export",
    description:
      "Bundles every selected size into one .ico file once an image is uploaded and cropped.",
    cells: ["Source", "Crop", "Sizes", "Format"],
    buttons: ["Download ICO?"],
  },
  "/image-to-ansi-art": {
    heading: "Export",
    description:
      "Copy the terminal-ready ANSI output or download text and preview-image exports.",
    cells: ["Cells", "Rows", "Characters", "Format"],
    buttons: [
      "Copy ANSI?",
      "Copy formatted?",
      "Download TXT?",
      "Download ANSI?",
      "Download PNG Preview?",
    ],
    was4Up: true,
  },
  "/image-to-ascii": {
    heading: "Export",
    description:
      "Export the current ASCII result directly as text or rendered image output. No extra create step required.",
    cells: ["Columns", "Lines", "Characters", "Color"],
    buttons: ["Copy Text?", "Download TXT?", "PNG?", "JPG?", "WEBP?"],
  },
  "/image-to-emoji-mosaic": {
    heading: "Export",
    description:
      "Copy the emoji mosaic text or export it as text, JSON tile data, or rendered image formats.",
    cells: ["Grid", "Emoji Count", "Dataset", "Background"],
    buttons: [
      "Copy emoji text?",
      "Download TXT?",
      "PNG?",
      "JPG?",
      "WEBP?",
      "JSON tile map?",
    ],
    was4Up: true,
  },
  "/image-to-line-art": {
    heading: "Export",
    description:
      "Download the processed line-art image using the current background and output scale settings.",
    cells: ["Preview", "Coverage", "Mode", "Scale"],
    buttons: ["PNG?", "JPG?", "WEBP?"],
    was4Up: true,
  },
  "/image-to-pixel": {
    heading: "Export",
    description:
      "Download the current pixel-art result in raster, SVG, or raw JSON tile data.",
    cells: ["Pixels", "Scale", "Palette", "Grid"],
    buttons: ["PNG?", "Pixel PNG?", "SVG?", "JSON?"],
  },
  "/lowres-generator": {
    heading: "Export",
    description:
      "Download the processed low-resolution image as JPG, PNG, or WEBP using the current settings.",
    cells: ["Status", "Output", "Level", "Effects"],
    buttons: ["JPG?", "PNG?", "WEBP?"],
  },
  "/metadata-viewer": {
    heading: "Export",
    description:
      "Copy or download the current metadata result, or save a clean image without embedded metadata.",
    cells: ["Method", "Fields", "GPS", "Camera"],
    buttons: [
      "Copy JSON?",
      "Download JSON?",
      "Copy Parsed Text?",
      "Download TXT?",
      "Download Without Metadata?",
    ],
  },
  "/ocr-reader": {
    heading: "Export",
    description:
      "Copy the recognized text or export the current editable result as TXT or JSON.",
    cells: ["Language", "Characters", "Words", "Lines"],
    buttons: ["Copy Text?", "Download TXT?", "Copy JSON?", "Download JSON?"],
  },
  "/paperwriter-creator": {
    heading: "Export",
    description:
      "Exports become available once pages are generated from your text.",
    cells: ["Pages", "Current", "Characters", "Ready"],
    buttons: ["Current Page?", "Download All?"],
  },
  "/pdf-converter": {
    heading: "Export",
    description:
      "Download the current image stack as a single PDF using the active page and layout settings.",
    cells: ["Pages", "Size", "Orientation", "Layout"],
    buttons: ["Download PDF?"],
  },
  "/phlogo-creator": {
    heading: "Export",
    description:
      "Export is enabled once both text fields are filled. Preview updates automatically.",
    cells: ["Left", "Right", "Ready", "Style"],
    buttons: ["PNG?", "JPG?", "WEBP?"],
  },
  "/pokemon-card-creator": {
    heading: "Export",
    description:
      "Export becomes available once title, description, and image are provided.",
    cells: ["Template", "Resize", "Title", "Image"],
    buttons: ["PNG?", "JPG?", "WEBP?"],
  },
  "/statistic-frame-creator": {
    heading: "Export",
    description:
      "Export is enabled once an image is uploaded. The preview preserves the source aspect ratio while staying page-safe.",
    cells: ["Image", "Aspect", "Top", "Bottom"],
    buttons: ["PNG?", "JPG?", "WEBP?"],
  },
  "/svg-converter": {
    heading: "Export",
    description: "Export stays enabled once a valid SVG preview exists.",
    cells: ["Mode", "Colors", "Detail", "Output"],
    buttons: ["Download SVG?"],
  },
  "/thumbnail-creator": {
    heading: "Export",
    description:
      "The export stays disabled until title text is entered. Preview updates live as you type.",
    cells: ["Size", "Text", "Background", "Ready"],
    buttons: ["PNG?", "JPG?", "WEBP?"],
  },
  "/wasted-creator": {
    heading: "Export",
    description: "Export stays enabled only after you upload an image.",
    cells: ["Image", "Overlay", "Style", "Ready"],
    buttons: ["PNG?", "JPG?", "WEBP?"],
  },
};

const ROUTES = Object.keys(CARDS);

/** The one box the owner paints. */
const SHELL_BOX_CLASS = "rounded-xl border p-5 space-y-4";

async function openCard(page: Page, route: string, width = 1280): Promise<Locator> {
  await page.setViewportSize({ width, height: 900 });
  await page.goto(appUrl(route), { waitUntil: "load" });
  await page.waitForSelector("h1");
  const heading = CARDS[route]!.heading;
  // Exactly one export card on the route, and it is the owner's box.
  const boxes = page
    .locator("div.rounded-xl")
    .filter({ has: page.getByRole("heading", { name: heading, exact: true }) });
  await expect(boxes, `${route}: one "${heading}" card`).toHaveCount(1);
  const card = boxes.first();
  await expect(card, `${route}: the shared box`).toHaveClass(SHELL_BOX_CLASS);
  return card;
}

const trackCount = (grid: Locator) =>
  grid.evaluate(
    (el) => getComputedStyle(el).gridTemplateColumns.trim().split(/\s+/).length,
  );

const buttonNames = (card: Locator) =>
  card
    .locator("button")
    .evaluateAll((nodes) =>
      nodes.map(
        (n) =>
          `${(n.textContent ?? "").trim()}${
            (n as HTMLButtonElement).disabled ? "?" : ""
          }`,
      ),
    );

test.describe("PG-09 export-card chrome has one owner", () => {
  test("the census covers the 24 routes the fold measured, and both delta lists", () => {
    // Non-vacuity for the table-driven tests below: if these lists silently
    // emptied, every per-route test would pass on nothing.
    expect(ROUTES).toHaveLength(24);
    expect(
      ROUTES.filter((r) => CARDS[r]!.was4Up).sort(),
      "routes that declared a 4-up metadata grid before the fold",
    ).toEqual([
      "/html-to-image",
      "/image-to-ansi-art",
      "/image-to-emoji-mosaic",
      "/image-to-line-art",
    ]);
    expect(
      ROUTES.filter((r) => CARDS[r]!.wasPlainBox).sort(),
      "routes outside the shared box before the fold",
    ).toEqual(["/advanced-cropper", "/html-to-image"]);
    expect(
      ROUTES.filter((r) => CARDS[r]!.description === null),
      "the one card that never had a caption",
    ).toEqual(["/advanced-cropper"]);
    expect(
      ROUTES.filter((r) => CARDS[r]!.cells.length !== 4),
      "the one card that renders no metadata",
    ).toEqual(["/advanced-cropper"]);
    expect(
      ROUTES.filter((r) => CARDS[r]!.heading !== "Export"),
      "the one card with its own heading wording",
    ).toEqual(["/html-to-image"]);
    expect(
      ROUTES.filter((r) => CARDS[r]!.settles),
      "the one route that renders itself, so its controls are live with no user action",
    ).toEqual(["/html-to-image"]);
  });

  for (const route of ROUTES) {
    test(`the ${route} card is the owner's, with its own payload`, async ({
      page,
    }) => {
      const facts = CARDS[route]!;
      const errors = trackErrors(page);
      const card = await openCard(page, route);

      const box = await card.evaluate((el) => {
        const cs = getComputedStyle(el);
        return { padding: cs.paddingTop, shadow: cs.boxShadow !== "none" };
      });
      expect(box, `${route}: 20px + shadow`).toEqual({
        padding: "20px",
        shadow: true,
      });

      if (facts.description) {
        await expect(card.locator("p").first(), `${route}: caption`).toHaveText(
          facts.description,
        );
      } else {
        // The fold did not invent a caption for the one card that never had one.
        expect(
          await card.locator("p").count(),
          `${route}: no caption added`,
        ).toBe(0);
      }

      if (facts.cells.length === 0) {
        expect(
          await card.locator("div.grid").count(),
          `${route}: renders no grid for nothing`,
        ).toBe(0);
      } else {
        const grid = card.locator("div.grid").first();
        await expect(
          grid.locator("> div > p:first-child"),
          `${route}: cell captions`,
        ).toHaveText(facts.cells);
        // The recorded delta, visible at the surface: these four cards declared
        // `grid-cols-2 md:grid-cols-4` and now declare the owner's 2-up. The rest
        // already said exactly this, so for them nothing moved.
        await expect(grid, `${route}: one grid class`).toHaveClass(
          "grid grid-cols-2 gap-3",
        );
        expect(await trackCount(grid), `${route}: tracks at 1280`).toBe(2);
        await page.setViewportSize({ width: 390, height: 844 });
        await expect
          .poll(() => trackCount(grid), `${route}: tracks at 390`)
          .toBe(2);
        await page.setViewportSize({ width: 1280, height: 900 });
      }

      if (facts.settles) {
        await expect
          .poll(() => buttonNames(card), {
            message: `${route}: controls after its own render lands`,
          })
          .toEqual(facts.buttons);
      } else {
        expect(await buttonNames(card), `${route}: payload`).toEqual(facts.buttons);
      }
      expect(realErrors(errors), `${route}: no page errors`).toEqual([]);
    });
  }

  const UPLOAD_CASES: Array<{ route: string; cells: string[] }> = [
    { route: "/advanced-cropper", cells: [] },
    {
      route: "/color-palette-extractor",
      cells: ["Colors", "Samples", "Average", "Sort"],
    },
    {
      route: "/image-to-ascii",
      cells: ["Columns", "Lines", "Characters", "Color"],
    },
    {
      route: "/image-to-emoji-mosaic",
      cells: ["Grid", "Emoji Count", "Dataset", "Background"],
    },
    {
      // The census' 2 -> 3 rows: the ANSI result adds a fifth item once it
      // exists, so the owner's 2-up wraps to a third row. That is payload growing
      // inside the grid, not a fifth card shape.
      route: "/image-to-ansi-art",
      cells: ["Cells", "Rows", "Characters", "Format", "Charset"],
    },
  ];

  for (const { route, cells } of UPLOAD_CASES) {
    test(`a real result reaches the ${route} card through the owner`, async ({
      page,
    }) => {
      const facts = CARDS[route]!;
      const errors = trackErrors(page);
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.goto(appUrl(route), { waitUntil: "load" });
      await page.waitForSelector("h1");
      await page
        .locator('input[type="file"]')
        .first()
        .setInputFiles(FIXTURES.smallImage);

      const card = page
        .locator("div.rounded-xl")
        .filter({
          has: page.getByRole("heading", { name: facts.heading, exact: true }),
        })
        .first();
      await expect(card, `${route}: still the shared box`).toHaveClass(
        SHELL_BOX_CLASS,
      );

      // Poll, not sleep: the controls go live when the route's own processing
      // lands, and the labels must not change on the way.
      const live = facts.buttons.map((name) => name.replace(/\?$/, ""));
      await expect
        .poll(() => buttonNames(card), {
          message: `${route}: every export control is live with a result`,
        })
        .toEqual(live);

      if (cells.length) {
        const grid = card.locator("div.grid").first();
        await expect(
          grid.locator("> div > p:first-child"),
          `${route}: captions after upload`,
        ).toHaveText(cells);
        const dashRemaining = () =>
          grid
            .locator("> div > p:nth-child(2)")
            .evaluateAll((nodes) =>
              nodes.some((n) => (n.textContent ?? "").trim() === "-"),
            );
        await expect
          .poll(dashRemaining, {
            message: `${route}: placeholders became measurements`,
          })
          .toBe(false);
      }
      expect(realErrors(errors), `${route}: no page errors`).toEqual([]);
    });
  }
});
