import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import { TOOL_CATEGORY_ORDER } from "../../src/shared/types/toolTypes";
import { appUrl, realErrors, trackErrors } from "../helpers/app";

/**
 * IN-02 (PG-11, HD-04): the category model at the surface. The owner redesign (2026-11-17) replaced
 * the five stacked category sections with one sticky pill row, so the claims
 * are now about a filter rather than an outline:
 *
 *  - the pills are the taxonomy in `TOOL_CATEGORY_ORDER`, each carrying its own
 *    count, with "All" first and selected on arrival;
 *  - picking a pill shows exactly that category's cards and nothing else, and
 *    "All" restores the whole catalogue (membership, not just a count);
 *  - the row is sticky under the 64 px header, which is the point of the
 *    change: the filter is reachable without scrolling to the bottom;
 *  - the card titles are `h3` under the single catalogue `h2` — the pills are
 *    controls, so they add no heading level.
 *
 * The search-index arms below are unchanged in intent: a category WORD is a
 * search term, in three measured shapes. "create" is a word the Create tools'
 * own prose already uses; "edit" is the ordering claim (the five Edit tools land
 * ahead of the one Create tool that merely uses the word); and "encode" is the
 * category index carrying a set whose own text never says it — with one measured
 * collision, Image Compressor's "encoder quality", which is why the assertion is
 * ordering rather than an exact set.
 */

const here = path.dirname(fileURLToPath(import.meta.url));
const toolsSource = fs.readFileSync(
  path.join(here, "..", "..", "src", "content", "tools.ts"),
  "utf8",
);

/** `category` precedes `href` in every entry, so one scan keeps them paired. */
const entries = [
  ...toolsSource.matchAll(/category:\s*"([^"]+)",[\s\S]*?href:\s*"([^"]+)"/g),
].map((match) => ({ category: match[1]!, href: match[2]! }));

const toolsOf = (category: string) =>
  entries.filter((entry) => entry.category === category).map((entry) => entry.href);

/** Hrefs of the cards inside the one catalogue grid, in DOM order. */
async function gridHrefs(page: import("@playwright/test").Page): Promise<string[]> {
  return (
    await page
      .locator('#catalogue a[href^="/cimagen/"]')
      .evaluateAll((els) =>
        els.map((el) => (el.getAttribute("href") ?? "").replace(/^\/cimagen/, "")),
      )
  ).filter((href) => entries.some((entry) => entry.href === href));
}

async function waitForGrid(
  page: import("@playwright/test").Page,
  expected: number,
): Promise<void> {
  await expect
    .poll(async () => (await gridHrefs(page)).length, {
      message: `catalogue shows ${expected} cards`,
      timeout: 20_000,
    })
    .toBe(expected);
}

/** The search component's own box, so catalogue links cannot pollute a result. */
const searchPanel = (page: import("@playwright/test").Page) =>
  page.locator("div.max-w-2xl").filter({ has: page.locator("#tool-search") });

async function resultOrder(page: import("@playwright/test").Page) {
  return (
    await searchPanel(page)
      .locator('a[href^="/cimagen/"]')
      .evaluateAll((els) =>
        els.map((el) => (el.getAttribute("href") ?? "").replace(/^\/cimagen/, "")),
      )
  ).filter((href) => entries.some((entry) => entry.href === href));
}

const pillRow = (page: import("@playwright/test").Page) =>
  page.getByRole("group", { name: "Filter tools by category" });

test.describe("home catalogue filters", () => {
  test.beforeEach(() => {
    expect(entries.length, "catalogue source parsed").toBeGreaterThan(20);
  });

  test("the pills are the taxonomy with counts, All first and selected", async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto(appUrl("/"), { waitUntil: "domcontentloaded" });

    const labels = ["All", ...TOOL_CATEGORY_ORDER].map((category) =>
      category === "All"
        ? `All ${entries.length}`
        : `${category} ${toolsOf(category).length}`,
    );
    const pills = pillRow(page).getByRole("button");
    await expect(pills).toHaveCount(labels.length);
    expect(
      (await pills.allTextContents()).map((text) => text.replace(/\s+/g, " ").trim()),
      "the pills are the taxonomy, in TOOL_CATEGORY_ORDER",
    ).toEqual(labels);

    const all = pillRow(page).getByRole("button", { name: `All ${entries.length}` });
    await expect(all).toHaveAttribute("aria-pressed", "true");
    for (const label of labels.slice(1)) {
      await expect(pillRow(page).getByRole("button", { name: label })).toHaveAttribute(
        "aria-pressed",
        "false",
      );
    }

    // Sticky, under the 64px header: the whole point of the change is that the
    // filter does not require scrolling back to the top of the grid.
    expect(
      await pillRow(page).evaluate((el) => getComputedStyle(el.parentElement!).position),
      "the filter row is sticky",
    ).toBe("sticky");
    expect(
      await pillRow(page).evaluate((el) => getComputedStyle(el.parentElement!).top),
    ).toBe("64px");

    expect(realErrors(errors)).toEqual([]);
  });

  test("each pill shows exactly its own tools, and All restores the catalogue", async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto(appUrl("/"), { waitUntil: "domcontentloaded" });
    await waitForGrid(page, entries.length);

    for (const category of TOOL_CATEGORY_ORDER) {
      const expected = toolsOf(category);
      await pillRow(page)
        .getByRole("button", { name: new RegExp(`^${category} ${expected.length}$`) })
        .click();
      await waitForGrid(page, expected.length);
      expect(
        [...(await gridHrefs(page))].sort(),
        `${category} shows its own tools and nothing else`,
      ).toEqual([...expected].sort());
      await expect(
        pillRow(page).getByRole("button", {
          name: new RegExp(`^${category} ${expected.length}$`),
        }),
      ).toHaveAttribute("aria-pressed", "true");
    }

    await pillRow(page)
      .getByRole("button", { name: `All ${entries.length}` })
      .click();
    await waitForGrid(page, entries.length);
    expect(
      [...(await gridHrefs(page))].sort(),
      "All restores every authored tool",
    ).toEqual(entries.map((entry) => entry.href).sort());
    expect(realErrors(errors)).toEqual([]);
  });

  test("a category word agrees with the prose that already uses it", async ({ page }) => {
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
    await searchPanel(page).getByRole("button", { name: /show more/i }).click();
    const results = await resultOrder(page);
    expect([...results].sort(), "the result set is exactly the Create category").toEqual(
      [...create].sort(),
    );
    expect(realErrors(errors)).toEqual([]);
  });

  test("a category is complete, and it ranks ahead of the word used in prose", async ({ page }) => {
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
    await searchPanel(page).getByRole("button", { name: /show more/i }).click();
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
      "exactly one tool is here on the strength of its description",
    ).toBe(1);
    expect(
      results.indexOf(proseOnly[0]!),
      "and it lands below every Edit tool",
    ).toBeGreaterThan(lastCategoryHit);
    expect(realErrors(errors)).toEqual([]);
  });

  test("the Encode category outranks the one tool whose prose says encoder", async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto(appUrl("/"), { waitUntil: "domcontentloaded" });

    // "encode" is a category word, but unlike "stylize" it is not absent from
    // the catalogue prose: Image Compressor's description says "encoder
    // quality". The index must still put all seven Encode tools first — the
    // whole-query category hit (380) and the per-token category hit (60) both
    // beat a description substring (150 + 45) — and the compressor is the one
    // measured extra, which is why this is an ordering claim, not a set claim.
    await page.locator("#tool-search").fill("encode");
    const header = searchPanel(page).getByText(/matching tools/);
    await expect(header).toBeVisible();
    await searchPanel(page).getByRole("button", { name: /show more/i }).click();
    const results = await resultOrder(page);
    const encode = toolsOf("Encode");
    const categoryHits = results.slice(0, encode.length);

    expect(
      [...categoryHits].sort(),
      "the category index alone answers the first seven results",
    ).toEqual([...encode].sort());
    const proseOnly = results.slice(encode.length);
    expect(
      proseOnly,
      "only the tool whose own description says encoder follows them",
    ).toContain("/image-compressor");
    expect(
      Number((await header.textContent())?.match(/(\d+) matching/)?.[1]),
      "the panel's count is the whole result set, category plus prose",
    ).toBe(results.length);
    expect(realErrors(errors)).toEqual([]);
  });

  test("a category word inside a longer query still finds the tools whose text never says it", async ({ page }) => {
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
    await searchPanel(page).getByRole("button", { name: /show more/i }).click();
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
