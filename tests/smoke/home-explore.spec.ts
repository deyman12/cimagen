import { expect, test } from "@playwright/test";
import { appRoutes, nonCatalogueRoutes } from "../../src/app/routes";
import { appUrl, realErrors, trackErrors } from "../helpers/app";

/**
 * D3 (mandate §5): the homepage is a brand/hero that hands over to the
 * catalogue, and the catalogue stays the product. The owner redesign removed the
 * "Explore tools" button — the catalogue is the next thing on the page and the
 * sticky filter pills are the way into it — so the hand-over claims are now:
 *
 *  - the hero ends in the search box and the quick-access strip, with no second
 *    "explore" button competing for the same job;
 *  - the catalogue is a landmark — one `h2` over the tool grid, card titles as
 *    `h3` beneath it — so the 32 titles are children of "All tools" instead of
 *    32 siblings of the `h1`;
 *  - on a fresh visit no tool link lives outside the catalogue, so there is no
 *    second, drifting copy of the grid above it (the quick-access strip is
 *    empty until a tool is opened or pinned);
 *  - the phone width still fits: search and filters without a sideways scroll.
 */

const PHONE = { width: 390, height: 844 };

/**
 * "Above the fold" is only meaningful against the window the test actually
 * runs in, so the fold is read from the live viewport rather than repeated
 * here as a second copy of the config's 1280x900.
 */
const foldHeight = (page: import("@playwright/test").Page) => page.viewportSize()?.height ?? 0;

/** Document-order position of the authored tool links, relative to #catalogue. */
const CATALOGUE_ORDER = () => {
  const section = document.getElementById("catalogue");
  const links = [...document.querySelectorAll<HTMLElement>("main a")].filter(
    (a) => /^\/cimagen\/[a-z0-9-]+$/.test(a.getAttribute("href") ?? ""),
  );
  const inside = links.filter(
    (a) =>
      section !== null &&
      (section.compareDocumentPosition(a) & Node.DOCUMENT_POSITION_CONTAINED_BY) !== 0,
  );
  return {
    toolLinks: links.length,
    insideCatalogue: inside.length,
    headings: {
      h1: document.querySelectorAll("main h1").length,
      h2: [...document.querySelectorAll("main h2")].map((h) =>
        (h.textContent ?? "").replace(/\s+/g, " ").trim(),
      ),
      h3: document.querySelectorAll("main h3").length,
    },
  };
};

test.describe("home hero hands over to the catalogue (D3)", () => {
  test("the hero offers search and quick access, not a second explore button", async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto(appUrl("/"), { waitUntil: "domcontentloaded" });

    // The removed control: no link or button anywhere claims to "explore".
    await expect(
      page.getByRole("link", { name: /explore tools/i }),
    ).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: /explore tools/i }),
    ).toHaveCount(0);

    // What replaced it: the search box and the quick-access strip, both above
    // the fold, so a visitor's next action is reachable without scrolling.
    const search = page.locator("#tool-search");
    await expect(search).toBeVisible();
    const searchBox = await search.boundingBox();
    expect(searchBox, "search has a box").not.toBeNull();
    expect(
      searchBox!.y + searchBox!.height,
      "the search box is reachable without scrolling",
    ).toBeLessThan(foldHeight(page));

    await expect(page.getByText("Recently Used / Pinned")).toBeVisible();
    await expect(
      page.getByText("Tools you open or pin appear here."),
    ).toBeVisible();

    // The hero is one search field, not a row of competing buttons.
    await expect(page.locator("#tool-search")).toHaveCount(1);
    expect(realErrors(errors)).toEqual([]);
  });

  test("the catalogue is a landmark and the hero holds no tool links", async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto(appUrl("/"), { waitUntil: "domcontentloaded" });

    // The cards are the tools, so the surfaces the catalogue deliberately does
    // not carry (`nonCatalogueRoutes`, linked from the footer instead) are not in
    // this count — see the same exclusion in `tests/smoke/routes.spec.ts`.
    const toolRouteCount = appRoutes.filter(
      (r) => r.path !== "/" && !nonCatalogueRoutes.includes(r.path),
    ).length;
    await expect
      .poll(async () => (await page.evaluate(CATALOGUE_ORDER)).insideCatalogue, {
        message: "every tool card rendered",
        timeout: 20_000,
      })
      .toBe(toolRouteCount);

    const order = await page.evaluate(CATALOGUE_ORDER);
    // A fresh visit has an empty quick-access strip, so every tool link on the
    // page is a card in the catalogue — no second copy above it.
    expect(order.toolLinks, "no tool link outside #catalogue").toBe(order.insideCatalogue);
    // One h1, exactly one h2 (the catalogue), and the tool titles beneath it.
    expect(order.headings.h1).toBe(1);
    expect(order.headings.h2).toHaveLength(1);
    expect(order.headings.h2[0], "the single h2 is the catalogue").toMatch(/^All tools/);
    // The count is a separate clause of the heading, not fused into the word:
    // a JSX newline collapses, so without an explicit separator a screen reader
    // announces "All tools29".
    expect(order.headings.h2[0]).toMatch(/^All tools \(\d+\)$/);
    // "Landmark" is a claim about the accessibility tree, not about the `section`
    // element: an unnamed <section> is a bare group. The name comes from
    // aria-labelledby -> the h2, and without it this lookup finds nothing.
    await expect(page.getByRole("region", { name: /^All tools/ })).toHaveCount(1);
    // The pills replaced the per-category headings, so the card titles come
    // straight after the catalogue h2: one h3 per card, no heading level used
    // for the filter row (a filter is a control, not a section).
    expect(order.headings.h3, "every card title is an h3").toBe(toolRouteCount);
    expect(realErrors(errors)).toEqual([]);
  });

  test("phone width: the hero still fits and nothing overflows", async ({ page }) => {
    await page.setViewportSize(PHONE);
    const errors = trackErrors(page);
    await page.goto(appUrl("/"), { waitUntil: "domcontentloaded" });

    await expect(page.locator("#tool-search")).toBeVisible();
    await expect(
      page.getByRole("group", { name: "Filter tools by category" }),
    ).toBeVisible();

    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
      "no horizontal overflow at 390px",
    ).toBeLessThanOrEqual(PHONE.width);
    expect(realErrors(errors)).toEqual([]);
  });
});
