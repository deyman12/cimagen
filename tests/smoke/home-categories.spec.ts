import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import { TOOL_CATEGORY_ORDER } from "../../src/shared/types/toolTypes";
import { appUrl, realErrors, trackErrors } from "../helpers/app";

/**
 * IN-02 (PG-11, HD-04): the category model at the surface. Four claims, all of
 * them about what the page and the search box actually do, because the data half
 * (`tests/unit/tool-category-ledger.test.ts`) can only prove the field exists:
 *
 *  - the catalogue renders one NAMED section per category, in
 *    `TOOL_CATEGORY_ORDER`, so the group order is declared, not array order;
 *  - every card sits in the section its own category names, with the shuffle on
 *    and with it off (a grouping that keyed off the wrong field, or that let a
 *    tool render in two sections, is invisible to a count-only assertion);
 *  - a category heading counts its own cards, and those cards are the `h4`
 *    titles under it (the "children, not siblings" claim `home-explore.spec.ts`
 *    makes about the whole catalogue, stated per section);
 *  - a category WORD is a search term, in three measured shapes: "stylize" is in
 *    no title, tag or description anywhere, so its seven results can only come
 *    from the category index; "create" is a word the Create tools' own prose
 *    already uses, so it checks the index adds nothing spurious; and "edit" is
 *    the ordering claim — the five Edit tools land ahead of the one Create tool
 *    that merely uses the word in its description, and one of those five (Face
 *    Blur) is in the set ONLY on the strength of its category.
 *
 * Recorded rather than asserted, because the measurement contradicts the tidy
 * version: for "convert", the two Stylize tools tagged "converter"
 * (tag-startsWith 300 + description 150 + tokens) outscore a bare category match
 * (exact 380 + token 60), so two true Convert tools sit at ranks 6 and 7. That is
 * the ladder behaving as designed — a tool that calls itself a converter is a
 * stronger statement than the bucket it is filed in — and the loose tag is HD-04
 * vocabulary, not something to out-argue by inflating the weight.
 */

const here = path.dirname(fileURLToPath(import.meta.url));
const toolsSource = fs.readFileSync(
  path.join(here, "..", "..", "src", "content", "tools.ts"),
  "utf8",
);

/** `category` precedes `href` in every entry, so one scan keeps them paired. */
const entries = [
  ...toolsSource.matchAll(
    /category:\s*"([^"]+)",[\s\S]*?href:\s*"([^"]+)"/g,
  ),
].map((match) => ({ category: match[1]!, href: match[2]! }));

const toolsOf = (category: string) =>
  entries
    .filter((entry) => entry.category === category)
    .map((entry) => entry.href);

/** The live section list: heading text, the tool links inside it, title level. */
const readSections = () => {
  const sections = [...document.querySelectorAll("#catalogue section")];
  return sections.map((section) => {
    const labelledBy = section.getAttribute("aria-labelledby");
    const heading = labelledBy
      ? document.getElementById(labelledBy)?.textContent ?? null
      : null;
    return {
      heading: (heading ?? "").replace(/\s+/g, " ").trim(),
      hrefs: [...section.querySelectorAll("a")]
        .map((a) => (a.getAttribute("href") ?? "").replace(/^\/cimagen/, ""))
        .filter((href) => /^\/[a-z0-9-]+$/.test(href)),
      h3: section.querySelectorAll("h3").length,
      h4: section.querySelectorAll("h4").length,
    };
  });
};

async function waitForSections(page: import("@playwright/test").Page) {
  await expect
    .poll(
      async () =>
        (await page.evaluate(readSections)).reduce(
          (total, section) => total + section.hrefs.length,
          0,
        ),
      { message: "every tool rendered inside a category section", timeout: 20_000 },
    )
    .toBe(entries.length);
  return page.evaluate(readSections);
}

/** The search component's own box, so catalogue links cannot pollute a result. */
const searchPanel = (page: import("@playwright/test").Page) =>
  page.locator("div.max-w-2xl").filter({ has: page.locator("#tool-search") });

async function resultOrder(page: import("@playwright/test").Page) {
  return (
    await searchPanel(page)
      .locator('a[href^="/cimagen/"]')
      .evaluateAll((els) =>
        els.map(
          (el) => (el.getAttribute("href") ?? "").replace(/^\/cimagen/, ""),
        ),
      )
  ).filter((href) => entries.some((entry) => entry.href === href));
}

test.describe("home catalogue categories", () => {
  test.beforeEach(() => {
    expect(entries.length, "catalogue source parsed").toBeGreaterThan(20);
  });

  test("one named section per category, in the declared order", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await page.goto(appUrl("/"), { waitUntil: "domcontentloaded" });

    const sections = await waitForSections(page);
    const labels = TOOL_CATEGORY_ORDER.map(
      (category) => `${category} (${toolsOf(category).length})`,
    );
    expect(
      sections.map((section) => section.heading),
      "section headings are the taxonomy, in TOOL_CATEGORY_ORDER",
    ).toEqual(labels);

    // "Named section" is an accessibility-tree claim: an unnamed <section> is a
    // bare group, so without aria-labelledby -> the h3 these lookups find nothing.
    for (const label of labels) {
      await expect(
        page.getByRole("region", { name: label, exact: true }),
      ).toHaveCount(1);
    }
    expect(realErrors(errors)).toEqual([]);
  });

  test("each section holds exactly its own tools, shuffled or not", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await page.goto(appUrl("/"), { waitUntil: "domcontentloaded" });

    // Default state: the seeded shuffle is on, and grouping must survive it.
    const shuffled = await waitForSections(page);
    for (const category of TOOL_CATEGORY_ORDER) {
      const section = shuffled.find((item) =>
        item.heading.startsWith(`${category} (`),
      );
      expect(section, `${category} has a section`).toBeDefined();
      expect(
        [...section!.hrefs].sort(),
        `${category} holds its own tools and nothing else`,
      ).toEqual(toolsOf(category).sort());
    }

    const total = shuffled.reduce((sum, section) => sum + section.hrefs.length, 0);
    expect(total, "no card renders in two sections").toBe(entries.length);

    // Off state: the same membership, plus each section in authored sub-order.
    await page.getByRole("button", { name: /shuffle/i }).click();
    const authoredSections = await waitForSections(page);
    for (const category of TOOL_CATEGORY_ORDER) {
      const section = authoredSections.find((item) =>
        item.heading.startsWith(`${category} (`),
      );
      expect(
        section!.hrefs,
        `${category} keeps the authored order inside itself`,
      ).toEqual(toolsOf(category));
    }
    expect(realErrors(errors)).toEqual([]);
  });

  test("a category heading counts the titles it contains", async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto(appUrl("/"), { waitUntil: "domcontentloaded" });

    for (const section of await waitForSections(page)) {
      const count = Number(section.heading.match(/\((\d+)\)$/)?.[1]);
      expect(
        Number.isFinite(count),
        `${section.heading} ends in a count`,
      ).toBe(true);
      expect(count, `${section.heading} matches its own card count`).toBe(
        section.hrefs.length,
      );
      // One h3 (the heading itself) and one h4 per card: the titles are
      // descendants of this section, which is the claim the flat grid could not
      // make. A heading emitted outside the section, or a card title still
      // marked h3, both fail here rather than in a page-wide count.
      expect(section.h3, `${section.heading} has one heading`).toBe(1);
      expect(section.h4, `${section.heading} titles sit one level below`).toBe(
        section.hrefs.length,
      );
    }
    expect(realErrors(errors)).toEqual([]);
  });

  test("a category word that no prose uses finds that category", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await page.goto(appUrl("/"), { waitUntil: "domcontentloaded" });

    await page.locator("#tool-search").fill("stylize");
    const header = searchPanel(page).getByText(/matching tools/);
    await expect(header).toBeVisible();

    const stylize = toolsOf("Stylize");
    // Seven is the ledger's number for this category; the panel announces it
    // before the list is expanded, so this is the count and not a slice of it.
    await expect(header).toContainText(`${stylize.length} matching tools`);
    await searchPanel(page)
      .getByRole("button", { name: /show more/i })
      .click();
    const results = await resultOrder(page);
    expect(
      [...results].sort(),
      "the category index alone answers this query",
    ).toEqual([...stylize].sort());
    expect(realErrors(errors)).toEqual([]);
  });

  test("a category word agrees with the prose that already uses it", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await page.goto(appUrl("/"), { waitUntil: "domcontentloaded" });

    // Measured: "create" is a word the Create tools' own descriptions use (and no
    // other tool's), so this is the control on the opposite side of the last test
    // — the category index must not smuggle anything in. If the score started
    // from a mis-paired field, or if a tool were filed under two categories, the
    // nine here would stop being the nine of the ledger.
    await page.locator("#tool-search").fill("create");
    const header = searchPanel(page).getByText(/matching tools/);
    await expect(header).toBeVisible();
    const create = toolsOf("Create");
    await expect(header).toContainText(`${create.length} matching tools`);
    await searchPanel(page)
      .getByRole("button", { name: /show more/i })
      .click();
    const results = await resultOrder(page);
    expect(
      [...results].sort(),
      "the result set is exactly the Create category",
    ).toEqual([...create].sort());
    expect(realErrors(errors)).toEqual([]);
  });

  test("a category is complete, and it ranks ahead of the word used in prose", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await page.goto(appUrl("/"), { waitUntil: "domcontentloaded" });

    // Both halves of this were measured before they were written. "edit" is the
    // clean case: the five Edit tools answer first and one Create tool
    // (bluearchive-logo) is in the set because its description uses the word.
    // Face Blur is the load-bearing card — no title, tag or description of it
    // contains "edit", so it is in these results ONLY because of the category.
    // Delete the category term from the score and the first assertion fails on
    // a missing card, not on an ordering nicety.
    await page.locator("#tool-search").fill("edit");
    const header = searchPanel(page).getByText(/matching tools/);
    await expect(header).toBeVisible();
    const edit = toolsOf("Edit");
    await searchPanel(page)
      .getByRole("button", { name: /show more/i })
      .click();
    const results = await resultOrder(page);
    expect(
      Number((await header.textContent())?.match(/(\d+) matching/)?.[1]),
      "the prose-only tool is part of this result set, so the ordering is a real competition",
    ).toBeGreaterThan(edit.length);

    for (const href of edit) {
      expect(
        results.includes(href),
        `${href} is found by its category even though its text never says "edit"`,
      ).toBe(true);
    }
    const lastCategoryHit = Math.max(...edit.map((href) => results.indexOf(href)));
    const proseOnly = results.filter((href) => !edit.includes(href));
    expect(
      proseOnly.length,
      "exactly one tool is here on the strength of its description"
    ).toBe(1);
    expect(
      results.indexOf(proseOnly[0]!),
      "and it lands below every Edit tool",
    ).toBeGreaterThan(lastCategoryHit);
    expect(realErrors(errors)).toEqual([]);
  });

  test("a category word inside a longer query still finds the tools whose text never says it", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await page.goto(appUrl("/"), { waitUntil: "domcontentloaded" });

    // The whole-query term cannot fire here: the query is two words, so the only
    // thing that can put a tool in this list on category grounds is the per-token
    // term. Measured both ways before it was written — with that term neutralised
    // the set is EIGHT tools and the two that vanish are Face Blur and Image
    // Upscaler, whose catalogue text contains neither "edit" nor "photo". They are
    // in these results because they belong to Edit and for no other reason, which
    // is the whole point of indexing the category.
    await page.locator("#tool-search").fill("edit photo");
    const header = searchPanel(page).getByText(/matching tools/);
    await expect(header).toBeVisible();
    await searchPanel(page)
      .getByRole("button", { name: /show more/i })
      .click();
    const results = await resultOrder(page);
    for (const href of toolsOf("Edit")) {
      expect(
        results.includes(href),
        `${href} is reachable through its category in a two-word query`,
      ).toBe(true);
    }
    expect(realErrors(errors)).toEqual([]);
  });
});
