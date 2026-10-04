import { expect, test } from "@playwright/test";
import { appUrl, realErrors, trackErrors } from "../helpers/app";

/**
 * IN-10 (mandate HD-05): the discovery edge, at the surface.
 *
 * The data half (`tests/unit/related-tools-ledger.test.ts`) can only prove the
 * table exists and resolves. What only a browser can prove is the three things
 * HD-05 actually asks for:
 *
 *  - an adopting page RENDERS the card, with the neighbour's own title and
 *    category, pointing at the neighbour's route — the call site is a string in
 *    a file until something reads it off the page;
 *  - clicking it moves the user to that tool and the relation reads back the
 *    same way from there, so the symmetric table is a symmetric experience;
 *  - a page with no authored edge renders NO card at all. This is the opt-in
 *    proof, and it is aimed at the specific shortcut `reports/78` measured and
 *    rejected: `face-blur`, `watermark-tool` and `html-to-image` each share a
 *    tag with another tool (`mosaic`/`offline`, `brand`, `export`), so a
 *    tag-overlap resolver would put a card on all of them. An empty card is what
 *    the `related.length === 0` guard is there to refuse.
 *
 * Titles and routes are written out below rather than imported from
 * `src/content/`, because an assertion that re-reads the same file it is checking
 * stays green through a relabel — the failure this layer exists to catch.
 */

const CARD_HEADING = "Related tools";

/** route -> the one tool its authored edge names. */
const ADOPTING: {
  route: string;
  relatedTitle: string;
  relatedCategory: string;
  relatedRoute: string;
}[] = [
  {
    route: "/statistic-frame-creator",
    relatedTitle: "Wasted Generator",
    relatedCategory: "Create",
    relatedRoute: "/wasted-creator",
  },
  {
    route: "/wasted-creator",
    relatedTitle: "Statistic Frame Generator",
    relatedCategory: "Create",
    relatedRoute: "/statistic-frame-creator",
  },
  {
    route: "/metadata-viewer",
    relatedTitle: "Color Palette Extractor",
    relatedCategory: "Read",
    relatedRoute: "/color-palette-extractor",
  },
  {
    route: "/color-palette-extractor",
    relatedTitle: "Metadata Viewer",
    relatedCategory: "Read",
    relatedRoute: "/metadata-viewer",
  },
  {
    route: "/pokemon-card-creator",
    relatedTitle: "Meme Generator",
    relatedCategory: "Create",
    relatedRoute: "/meme-generator",
  },
  {
    route: "/meme-generator",
    relatedTitle: "Pokemon Card",
    relatedCategory: "Create",
    relatedRoute: "/pokemon-card-creator",
  },
  {
    route: "/ico-converter",
    relatedTitle: "App Icon Generator",
    relatedCategory: "Convert",
    relatedRoute: "/app-icon-generator",
  },
  {
    route: "/app-icon-generator",
    relatedTitle: "Image to ICO",
    relatedCategory: "Convert",
    relatedRoute: "/ico-converter",
  },
  {
    route: "/image-to-ascii",
    relatedTitle: "Image to ANSI Art",
    relatedCategory: "Stylize",
    relatedRoute: "/image-to-ansi-art",
  },
  {
    route: "/image-to-ansi-art",
    relatedTitle: "Image to ASCII",
    relatedCategory: "Stylize",
    relatedRoute: "/image-to-ascii",
  },
];

/**
 * Pages that share a tag with exactly one other tool and were refused anyway.
 * Each `because` is the tag that would have made them neighbours.
 */
const REFUSED_ROUTE_REASONS: { route: string; because: string }[] = [
  { route: "/face-blur", because: "`mosaic` with Image to Emoji Mosaic" },
  { route: "/image-to-emoji-mosaic", because: "`mosaic` with Face Blur" },
  { route: "/background-remover", because: "`offline` with Face Blur" },
  { route: "/watermark-tool", because: "`brand` with P*or*n Hub Logo" },
  { route: "/phlogo-creator", because: "`brand` with Watermark Tool" },
  { route: "/html-to-image", because: "`export` with Image to ASCII" },
];

/**
 * Two locators, deliberately. `card` is STRUCTURAL (a nav that contains the
 * heading), so an absence assertion cannot be satisfied by a broken label — the
 * first draft keyed everything off `getByRole("navigation", { name })` and found
 * zero cards on every route, adopted or not, because the heading had no `id` for
 * the `aria-labelledby` to resolve. That is the vacuity this shape refuses, and
 * it is why the landmark query is asserted only where it can go red for a real
 * reason (the named-landmark test below).
 */
const cardHeading = (page: import("@playwright/test").Page) =>
  page.getByRole("heading", { name: CARD_HEADING, exact: true });

const card = (page: import("@playwright/test").Page) =>
  page.locator("nav").filter({ has: cardHeading(page) });

async function openRoute(
  page: import("@playwright/test").Page,
  route: string,
  errors: string[],
) {
  await page.goto(appUrl(route), { waitUntil: "domcontentloaded" });
  // The page itself, not just the shell: every tool page paints its content
  // after the lazy chunk lands, so a card measured before it would be measured
  // against the LoadingFallback. This is the same settle the route smoke uses.
  await expect
    .poll(
      () =>
        page.evaluate(
          () => (document.querySelector("main")?.textContent ?? "").trim().length,
        ),
      { message: `${route} renders its own content`, timeout: 20_000 },
    )
    .toBeGreaterThan(40);
  expect(realErrors(errors), `${route} loads clean`).toEqual([]);
}

test.describe("related tools (IN-10 / HD-05)", () => {
  test("every adopting page renders the card its edge names", async ({
    page,
  }) => {
    for (const entry of ADOPTING) {
      const errors = trackErrors(page);
      await openRoute(page, entry.route, errors);

      const cardEl = card(page);
      await expect(
        cardEl,
        `${entry.route} renders a ${CARD_HEADING} card`,
      ).toHaveCount(1);

      const links = cardEl.getByRole("link");
      await expect(links).toHaveCount(1);
      const link = links.first();
      await expect(link).toHaveText(
        // The two spans are separate text nodes, so the DOM text has the
        // whitespace between them; Playwright collapses it to one space.
        `${entry.relatedTitle} ${entry.relatedCategory}`,
      );
      await expect(
        link,
        `${entry.route} points at its neighbour's route`,
      ).toHaveAttribute("href", `/cimagen${entry.relatedRoute}`);
      expect(realErrors(errors), `${entry.route} stays clean`).toEqual([]);
    }
  });

  test("the card is a named landmark whose link is reachable by that name", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await openRoute(page, "/ico-converter", errors);

    // The heading must actually head the region: `aria-labelledby` pointing at an
    // id nothing owns leaves the nav unnamed, and a screen reader reads a bare
    // "navigation". This is the claim, and it is the arm that caught the defect
    // this phase shipped with (the h2 had no `id` for the first pass).
    await expect(
      page.getByRole("navigation", { name: CARD_HEADING, exact: true }),
      "the card is a named landmark, not just a box with a title in it",
    ).toHaveCount(1);
    await expect(card(page)).toHaveCount(1);
    await expect(
      page.getByRole("link", { name: /App Icon Generator/ }),
    ).toBeVisible();

    const heading = page.getByRole("heading", {
      name: CARD_HEADING,
      exact: true,
    });
    await expect(heading).toHaveCount(1);
    await expect(heading).toHaveAttribute("id", "related-tools-heading");
    expect(realErrors(errors)).toEqual([]);
  });

  test("clicking the card walks to the related tool, which points back", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await openRoute(page, "/ico-converter", errors);

    await card(page)
      .getByRole("link", { name: /App Icon Generator/ })
      .click();
    await expect(page).toHaveURL(/\/cimagen\/app-icon-generator$/);
    await expect(page.locator("h1")).toContainText("App Icon");

    // Symmetry at the surface, not in the table: the destination's own card
    // names the page the user just left.
    const back = card(page).getByRole("link", { name: /Image to ICO/ });
    await expect(back).toBeVisible();
    await back.click();
    await expect(page).toHaveURL(/\/cimagen\/ico-converter$/);
    await expect(
      card(page).getByRole("link", { name: /App Icon Generator/ }),
    ).toBeVisible();
    expect(realErrors(errors)).toEqual([]);
  });

  test("a page whose only shared tag was refused renders no card", async ({
    page,
  }) => {
    for (const { route, because } of REFUSED_ROUTE_REASONS) {
      const errors = trackErrors(page);
      await openRoute(page, route, errors);

      await expect(
        card(page),
        `${route} is not opt-in; a card here would come from ${because}`,
      ).toHaveCount(0);
      await expect(
        page.getByText(CARD_HEADING, { exact: true }),
        `${route} says nothing about related tools`,
      ).toHaveCount(0);
      expect(realErrors(errors), `${route} stays clean`).toEqual([]);
    }
  });

  test("the homepage and a plain tool page carry no card either", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await page.goto(appUrl("/"), { waitUntil: "domcontentloaded" });
    await expect(page.locator("#catalogue")).toBeVisible({ timeout: 20_000 });
    await expect(card(page)).toHaveCount(0);

    // /ocr-reader is the census's other proof: 19 of 29 tools have no edge, and
    // this one shares no tag with anything, so it is the emptiest case there is.
    await openRoute(page, "/ocr-reader", errors);
    await expect(card(page)).toHaveCount(0);
    expect(realErrors(errors)).toEqual([]);
  });
});
