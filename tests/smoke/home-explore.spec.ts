import { expect, test } from "@playwright/test";
import { appRoutes, nonCatalogueRoutes } from "../../src/app/routes";
import { appUrl, realErrors, trackErrors } from "../helpers/app";

/**
 * D3 (mandate §5): the homepage is a brand/hero that hands over to the
 * catalogue, and the catalogue stays the product. Four things are pinned here,
 * all of them absent or wrong before the item was un-parked:
 *
 *  - the hero ends in ONE explicit action, a native `#catalogue` anchor;
 *  - that anchor actually moves the page (the hand-over is not decorative);
 *  - the catalogue is a landmark — one `h2` over the tool grid, cards below it —
 *    so the 29 titles are children of "All tools" instead of 29 siblings of the
 *    `h1` (measured: the shipped page had no heading between them at all). IN-02
 *    added a level under that `h2`: one `h3` per category, card titles as `h4`;
 *    the per-category grouping itself is pinned in `home-categories.spec.ts`.
 *  - the hero carries no tool links, so there is no second, drifting copy of
 *    the catalogue above the catalogue (and `home-order.spec.ts` reads tool
 *    links across the whole page, in DOM order, so a duplicated grid anywhere
 *    outside the catalogue still shows up there).
 */

const PHONE = { width: 390, height: 844 };

/**
 * "Above the fold" is only meaningful against the window the test actually
 * runs in, so the fold is read from the live viewport rather than repeated
 * here as a second copy of the config's 1280x900.
 */
const foldHeight = (page: import("@playwright/test").Page) =>
  page.viewportSize()?.height ?? 0;

/** Document-order position of the first authored tool link, relative to #catalogue. */
const CATALOGUE_ORDER = () => {
  const section = document.getElementById("catalogue");
  const links = [...document.querySelectorAll<HTMLElement>("main a")].filter(
    (a) => /^\/cimagen\/[a-z0-9-]+$/.test(a.getAttribute("href") ?? ""),
  );
  const inside = links.filter(
    (a) => section !== null && (section.compareDocumentPosition(a) & Node.DOCUMENT_POSITION_CONTAINED_BY) !== 0,
  );
  return {
    toolLinks: links.length,
    insideCatalogue: inside.length,
    headings: {
      h1: document.querySelectorAll("main h1").length,
      h2: [...document.querySelectorAll("main h2")].map((h) =>
        (h.textContent ?? "").replace(/\s+/g, " ").trim(),
      ),
      h3: [...document.querySelectorAll("main h3")].map((h) =>
        (h.textContent ?? "").replace(/\s+/g, " ").trim(),
      ),
      h4: document.querySelectorAll("main h4").length,
    },
  };
};

test.describe("home hero hands over to the catalogue (D3)", () => {
  test("the hero ends in one working Explore action, above the fold", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await page.goto(appUrl("/"), { waitUntil: "domcontentloaded" });

    const cta = page.getByRole("link", { name: /explore tools/i });
    await expect(cta).toBeVisible();
    const box = await cta.boundingBox();
    expect(box, "CTA has a box").not.toBeNull();
    expect(
      box!.y + box!.height,
      "the hero action is reachable without scrolling",
    ).toBeLessThan(foldHeight(page));

    // A native anchor, not a router link and not a click handler: it works with
    // JS-free scrolling and keeps the browser's own focus/URL behaviour.
    expect(await cta.getAttribute("href")).toBe("#catalogue");
    // The hero is one action, not a row of competing buttons.
    await expect(
      page.locator("main a[href='#catalogue'], main button[href='#catalogue']"),
    ).toHaveCount(1);
    expect(realErrors(errors)).toEqual([]);
  });

  test("Explore moves the page to the catalogue landmark", async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto(appUrl("/"), { waitUntil: "domcontentloaded" });
    const heading = page.getByRole("heading", { name: /^all tools/i });
    await expect(heading).toHaveCount(1);
    // Where the section starts before the hand-over. It has to sit outside the
    // landing band, or "the click moved the page" would be unfalsifiable. Read
    // from the same element the settle below reports, so the two are comparable.
    const before = (await page.locator("#catalogue").boundingBox())!.y;
    expect(
      before,
      "the catalogue is not already at its landing position",
    ).toBeGreaterThan(160);

    await page.getByRole("link", { name: /explore tools/i }).click();
    // Smooth scrolling is a preference-gated nicety, so the destination has to
    // be read once the page has STOPPED moving. A plain band poll is not enough
    // — a scroll that lands at 0 crosses the 60..160 window on its way there,
    // which is exactly how the first version of this arm let a mutant through.
    // Six identical frames (~100 ms) is the settle; the value it returns is the
    // landing, and the landing is the claim: `scroll-mt-24` puts the section
    // below the sticky 64px header instead of underneath it.
    const landed = await page.evaluate(
      () =>
        new Promise<number>((resolve) => {
          let last = -1;
          let still = 0;
          const tick = () => {
            const y = Math.round(window.scrollY);
            still = y === last ? still + 1 : 0;
            last = y;
            if (still > 5) {
              const el = document.getElementById("catalogue");
              resolve(el ? Math.round(el.getBoundingClientRect().top) : Number.NaN);
            } else {
              requestAnimationFrame(tick);
            }
          };
          requestAnimationFrame(tick);
        }),
    );
    expect(landed, "settles below the sticky header").toBeGreaterThan(60);
    expect(landed, "settles inside the viewport").toBeLessThan(160);
    expect(landed, "the hand-over moved the page").toBeLessThan(before);
    await expect(heading).toBeInViewport();
    expect(realErrors(errors)).toEqual([]);
  });

  test("the catalogue is a landmark and the hero holds no tool links", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await page.goto(appUrl("/"), { waitUntil: "domcontentloaded" });

    // The cards are the tools, so the surfaces the catalogue deliberately does
    // not carry (`nonCatalogueRoutes`, linked from the footer instead) are not in
    // this count — see the same exclusion in `tests/smoke/routes.spec.ts`.
    const toolRouteCount = appRoutes.filter(
      (r) => r.path !== "/" && !nonCatalogueRoutes.includes(r.path),
    ).length;
    await expect
      .poll(async () => (await page.evaluate(CATALOGUE_ORDER)).toolLinks, {
        message: "every tool card rendered",
        timeout: 20_000,
      })
      .toBeGreaterThanOrEqual(toolRouteCount);

    const order = await page.evaluate(CATALOGUE_ORDER);
    expect(order.insideCatalogue, "no tool link outside #catalogue").toBe(
      order.toolLinks,
    );
    // One h1, exactly one h2 (the catalogue), and the tool titles beneath it.
    expect(order.headings.h1).toBe(1);
    expect(order.headings.h2).toHaveLength(1);
    expect(order.headings.h2[0], "the single h2 is the catalogue").toMatch(
      /^All tools/,
    );
    // The count is a separate clause of the heading, not fused into the word:
    // a JSX newline collapses, so without an explicit separator a screen reader
    // announces "All tools29".
    expect(order.headings.h2[0]).toMatch(/^All tools \(\d+\)$/);
    // "Landmark" is a claim about the accessibility tree, not about the `section`
    // element: an unnamed <section> is a bare group. The name comes from
    // aria-labelledby -> the h2, and without it this lookup finds nothing.
    await expect(
      page.getByRole("region", { name: /^All tools/ }),
    ).toHaveCount(1);
    // IN-02 put a level between the catalogue and the cards, so the titles the
    // first version of this spec counted as h3 are h4 now. Both halves are the
    // same claim it was making — that the 29 titles are DESCENDANTS of a heading
    // structure rather than 29 siblings of the h1 — and each fails on its own:
    // a card that lost its heading, a category heading rendered as h4, and a
    // catalogue that dropped back to a flat grid are three different mutants.
    expect(order.headings.h4, "every card title is an h4").toBe(order.toolLinks);
    expect(
      order.headings.h3.length,
      "h3 is the category level, not the card level",
    ).toBeLessThan(order.toolLinks);
    for (const heading of order.headings.h3) {
      expect(heading, "each category heading carries its own count").toMatch(
        /\(\d+\)$/,
      );
    }
    expect(realErrors(errors)).toEqual([]);
  });

  test("phone width: the hand-over still fits and nothing overflows", async ({
    page,
  }) => {
    await page.setViewportSize(PHONE);
    const errors = trackErrors(page);
    await page.goto(appUrl("/"), { waitUntil: "domcontentloaded" });

    const cta = page.getByRole("link", { name: /explore tools/i });
    await expect(cta).toBeVisible();
    const box = await cta.boundingBox();
    expect(box, "CTA has a box").not.toBeNull();
    expect(
      box!.y + box!.height,
      "the hero action is reachable without scrolling on a phone",
    ).toBeLessThan(foldHeight(page));

    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
      "no horizontal overflow at 390px",
    ).toBeLessThanOrEqual(PHONE.width);
    expect(realErrors(errors)).toEqual([]);
  });
});
