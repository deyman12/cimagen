import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import { TOOL_CATEGORY_ORDER } from "../../src/shared/types/toolTypes";
import { appUrl, realErrors, trackErrors } from "../helpers/app";

/**
 * D3a home grid order. The defect: `shuffleTools` re-ran a `Math.random`
 * Fisher-Yates on every mount, so the catalogue reshuffled on each reload and
 * the opt-out toggle reset to ON as soon as the page remounted. Contract now:
 * the order changes only on explicit user action, and the toggle state (and
 * the shuffled order itself) survives reloads and navigation.
 *
 * IN-02 re-shapes what the unshuffled order looks like on the page: the shuffle
 * runs over the flat array and the sections are derived from that result, so the
 * off state is the authored order *within* each category, with the categories in
 * `TOOL_CATEGORY_ORDER`. `grouped` below is that sequence, built from the same
 * two sources the page uses (array order and the declared group order), so this
 * still reads the DOM rather than a description of it.
 *
 * The authored (unshuffled) order is the `href` sequence in the catalogue
 * source: tools.ts uses Vite's `import.meta.env.BASE_URL` and cannot be
 * imported by the Playwright runner, so the order is read from its text.
 */

const here = path.dirname(fileURLToPath(import.meta.url));
const toolsSource = fs.readFileSync(
  path.join(here, "..", "..", "src", "content", "tools.ts"),
  "utf8",
);

/** `category` precedes `href` in every entry, so one scan keeps them paired. */
const entries = [...toolsSource.matchAll(/category:\s*"([^"]+)",[\s\S]*?href:\s*"([^"]+)"/g)].map(
  (match) => ({ category: match[1]!, href: match[2]! }),
);

const authored = entries.map((entry) => entry.href);

const grouped = TOOL_CATEGORY_ORDER.flatMap((category) =>
  entries
    .filter((entry) => entry.category === category)
    .map((entry) => entry.href),
);

async function collectToolOrder(
  page: import("@playwright/test").Page,
): Promise<string[]> {
  const hrefs = await page
    .locator('a[href^="/cimagen/"]')
    .evaluateAll((els) =>
      els
        .map((el) => el.getAttribute("href"))
        .filter((href): href is string => href !== null),
    );
  return hrefs
    .map((href) => href.replace(/^\/cimagen/, ""))
    .filter((href) => authored.includes(href));
}

async function readGrid(page: import("@playwright/test").Page) {
  await expect
    .poll(async () => (await collectToolOrder(page)).length, {
      message: "tool grid fully rendered",
      timeout: 20_000,
    })
    .toBe(authored.length);
  return collectToolOrder(page);
}

async function toggleState(page: import("@playwright/test").Page) {
  const toggle = page.getByRole("button", { name: /shuffle/i });
  const knobStyle =
    (await toggle
      .locator("span")
      .evaluateAll((els) => els.map((el) => el.getAttribute("style") ?? "")))
      .find((style) => style.includes("translateX")) ?? "";
  return {
    ariaPressed: await toggle.getAttribute("aria-pressed"),
    isOn: knobStyle.includes("translateX(16px)"),
  };
}

test.describe("home grid order", () => {
  test.beforeEach(() => {
    // Both orderings this spec asserts against are derived from the source text,
    // so a parse that silently returns few entries would make every claim below
    // pass on a stub. And if grouping were a no-op, "off shows grouped order"
    // would be the same assertion as "off shows authored order".
    expect(entries.length, "catalogue source parsed").toBeGreaterThan(20);
    expect(grouped).toHaveLength(authored.length);
    expect(grouped, "the grouped order differs from the array order").not.toEqual(
      authored,
    );
  });

  test("default order is shuffled and stable across reloads", async ({ page }) => {
    const errors = trackErrors(page);

    await page.goto(appUrl("/"), { waitUntil: "domcontentloaded" });
    const first = await readGrid(page);
    expect(first, "fresh visit shows a shuffled order").not.toEqual(grouped);

    await page.reload({ waitUntil: "domcontentloaded" });
    expect(await readGrid(page), "reload replays the same order").toEqual(first);

    expect(await toggleState(page)).toEqual({ ariaPressed: "true", isOn: true });
    expect(realErrors(errors)).toEqual([]);
  });

  test("off state survives leaving the page and returning", async ({ page }) => {
    const errors = trackErrors(page);

    await page.goto(appUrl("/"), { waitUntil: "domcontentloaded" });
    await readGrid(page);
    await page.getByRole("button", { name: /shuffle/i }).click();
    expect(await readGrid(page), "off shows the grouped authored order").toEqual(
      grouped,
    );

    await page.locator('a[href="/cimagen/face-blur"]').first().click();
    await expect(page).toHaveURL(/face-blur/);
    await page.goBack();
    expect(
      await readGrid(page),
      "off is still off after the remount",
    ).toEqual(grouped);
    expect(await toggleState(page)).toEqual({ ariaPressed: "false", isOn: false });

    expect(realErrors(errors)).toEqual([]);
  });

  test("explicit re-enable reshuffles and the new order persists", async ({ page }) => {
    const errors = trackErrors(page);

    await page.goto(appUrl("/"), { waitUntil: "domcontentloaded" });
    const beforeOff = await readGrid(page);
    const toggle = page.getByRole("button", { name: /shuffle/i });

    await toggle.click();
    await toggle.click();
    const afterOn = await readGrid(page);
    expect(afterOn, "re-enabling is an explicit reshuffle").not.toEqual(beforeOff);
    expect(afterOn, "enabled state is shuffled").not.toEqual(grouped);

    await page.reload({ waitUntil: "domcontentloaded" });
    expect(await readGrid(page), "the new order persists across reloads").toEqual(afterOn);
    expect(await toggleState(page)).toEqual({ ariaPressed: "true", isOn: true });

    expect(realErrors(errors)).toEqual([]);
  });
});

