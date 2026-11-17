import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import { appUrl, realErrors, trackErrors } from "../helpers/app";

/**
 * D3a home grid order. The defect: `shuffleTools` re-ran a `Math.random`
 * Fisher-Yates on every mount, so the catalogue reshuffled on each reload and
 * the opt-out reset to ON as soon as the page remounted. Contract now: the
 * order changes only on explicit user action, and the toggle state (and the
 * shuffled order itself) survives reloads and navigation.
 *
 * The owner redesign removed the per-category sections, so the unshuffled state is the
 * catalogue's authored array order — one grid, no regrouping step to compare
 * against. The shuffle still runs over that array, which is what makes the ON
 * and OFF states different orders of the same set.
 *
 * The authored order is the `href` sequence in the catalogue source: tools.ts
 * uses Vite's `import.meta.env.BASE_URL` and cannot be imported by the
 * Playwright runner, so the order is read from its text.
 */

const here = path.dirname(fileURLToPath(import.meta.url));
const toolsSource = fs.readFileSync(
  path.join(here, "..", "..", "src", "content", "tools.ts"),
  "utf8",
);

const authored = [
  ...toolsSource.matchAll(/href:\s*"([^"]+)"/g),
].map((match) => match[1]!);

async function collectToolOrder(
  page: import("@playwright/test").Page,
): Promise<string[]> {
  // Scoped to the catalogue: the quick-access strip above it also links tools,
  // and those links are recency-ordered, not part of the grid's order.
  const hrefs = await page
    .locator('#catalogue a[href^="/cimagen/"]')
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

/**
 * The shuffle control no longer carries a switch; its state is the arrow. ON is
 * the icon rotated to point left and painted green, OFF is the unrotated grey
 * arrow — so the DOM claim is the transform, not a knob position.
 */
async function toggleState(page: import("@playwright/test").Page) {
  const toggle = page.getByRole("button", { name: /shuffle/i });
  const iconStyle =
    (await toggle.locator("svg").first().getAttribute("style")) ?? "";
  return {
    ariaPressed: await toggle.getAttribute("aria-pressed"),
    isOn: iconStyle.includes("rotate(180deg)"),
  };
}

test.describe("home grid order", () => {
  test.beforeEach(() => {
    // The ordering this spec asserts against is derived from the source text,
    // so a parse that silently returns few entries would make every claim below
    // pass on a stub.
    expect(authored.length, "catalogue source parsed").toBeGreaterThan(20);
  });

  test("default order is shuffled and stable across reloads", async ({
    page,
  }) => {
    const errors = trackErrors(page);

    await page.goto(appUrl("/"), { waitUntil: "domcontentloaded" });
    const first = await readGrid(page);
    expect(first, "fresh visit shows a shuffled order").not.toEqual(authored);

    await page.reload({ waitUntil: "domcontentloaded" });
    expect(await readGrid(page), "reload replays the same order").toEqual(
      first,
    );

    expect(await toggleState(page)).toEqual({
      ariaPressed: "true",
      isOn: true,
    });
    expect(realErrors(errors)).toEqual([]);
  });

  test("off state survives leaving the page and returning", async ({
    page,
  }) => {
    const errors = trackErrors(page);

    await page.goto(appUrl("/"), { waitUntil: "domcontentloaded" });
    await readGrid(page);
    await page.getByRole("button", { name: /shuffle/i }).click();
    expect(
      await readGrid(page),
      "off shows the authored catalogue order",
    ).toEqual(authored);

    await page.locator('a[href="/cimagen/face-blur"]').first().click();
    await expect(page).toHaveURL(/face-blur/);
    await page.goBack();
    expect(await readGrid(page), "off is still off after the remount").toEqual(
      authored,
    );
    expect(await toggleState(page)).toEqual({
      ariaPressed: "false",
      isOn: false,
    });

    expect(realErrors(errors)).toEqual([]);
  });

  test("explicit re-enable reshuffles and the new order persists", async ({
    page,
  }) => {
    const errors = trackErrors(page);

    await page.goto(appUrl("/"), { waitUntil: "domcontentloaded" });
    const beforeOff = await readGrid(page);
    const toggle = page.getByRole("button", { name: /shuffle/i });

    await toggle.click();
    await toggle.click();
    const afterOn = await readGrid(page);
    expect(afterOn, "re-enabling is an explicit reshuffle").not.toEqual(
      beforeOff,
    );
    expect(afterOn, "enabled state is shuffled").not.toEqual(authored);

    await page.reload({ waitUntil: "domcontentloaded" });
    expect(
      await readGrid(page),
      "the new order persists across reloads",
    ).toEqual(afterOn);
    expect(await toggleState(page)).toEqual({
      ariaPressed: "true",
      isOn: true,
    });

    expect(realErrors(errors)).toEqual([]);
  });
});
