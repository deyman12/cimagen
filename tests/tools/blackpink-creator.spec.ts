import { expect, test, type Page } from "@playwright/test";
import { appUrl, realErrors, trackErrors } from "../helpers/app";
import {
  canvasSignature,
  exportFingerprint,
  waitForNewRender,
} from "../helpers/artifact";

/**
 * PG-31 — the per-tool contract for `/blackpink-creator`.
 *
 * This route appeared in four other specs, and every one of them was looking at
 * something else: `shared-export-card` counts its card, `export-formats` and
 * `per-format-export-flag` count its buttons, `export-single-flight` clicks them
 * twice. None asserted that the tool's single parameter — the words — reaches the
 * file. Measured on the built app (`.scratch/pg31-export-probe.mjs`): an empty
 * page has no artifact to give, `HELLO WORLD` exports a 2500×650 PNG named
 * `blackpink_HELLO_WORLD.png`, and `TOTALLY DIFFERENT` exports 3271×650 under its
 * own name.
 *
 * The name arrives before the pixels do. `PNG` enables on the text state while the
 * canvas is still behind its debounce, so a prompt click downloads the previous
 * sentence's picture under the new sentence's name — measured here on the first
 * PG-31 run (`checksum` identical across two different words), and recorded as
 * PG-35. The wait below is the reason these assertions mean the tool rather than
 * the race.
 */

/**
 * The settings card's caption is an unattached `<label>` with no `htmlFor` and the
 * input carries no `aria-label` (measured in the DOM, and the same gap PG-24
 * recorded for the colour family), so `getByLabel` cannot reach it. The
 * placeholder is the input's own handle.
 */
const text = (page: Page) => page.locator('input[placeholder="Enter text..."]');
const pngButton = (page: Page) =>
  page.getByRole("button", { name: "PNG", exact: true });

async function openBlackpink(page: Page): Promise<string> {
  await page.goto(appUrl("/blackpink-creator"), { waitUntil: "domcontentloaded" });
  await expect(text(page)).toBeVisible({ timeout: 20_000 });
  return canvasSignature(page);
}

async function exportPng(page: Page, words: string, previous: string) {
  await text(page).fill(words);
  const rendered = await waitForNewRender(page, previous, `“${words}” paints`);
  await expect(pngButton(page), `${words} enables export`).toBeEnabled({
    timeout: 20_000,
  });
  const file = await exportFingerprint(page, () => pngButton(page).click());
  return { ...file, rendered };
}

test.describe("blackpink-creator: the tool surface", () => {
  test("the words the user types become the file, name and pixels both", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const errors = trackErrors(page);
    const atRest = await openBlackpink(page);

    const first = await exportPng(page, "HELLO WORLD", atRest);
    expect(first.name, "the download is named after the text").toBe(
      "blackpink_HELLO_WORLD.png",
    );
    expect(first.fingerprint.width, "the canvas is measured from the text").toBe(
      2500,
    );
    expect(first.fingerprint.height).toBe(650);

    const second = await exportPng(page, "TOTALLY DIFFERENT", first.rendered);
    expect(second.name, "a new sentence renames the artifact").toBe(
      "blackpink_TOTALLY_DIFFERENT.png",
    );
    expect(
      second.fingerprint.checksum,
      "longer text is a wider picture, not the same picture with a new label",
    ).not.toBe(first.fingerprint.checksum);
    expect(second.fingerprint.width).toBeGreaterThan(first.fingerprint.width);

    expect(realErrors(errors), "no console or network failures").toEqual([]);
  });

  test("an empty text box offers no export to click", async ({ page }) => {
    const errors = trackErrors(page);
    await openBlackpink(page);

    await expect(text(page)).toHaveValue("");
    await expect(
      pngButton(page),
      "the tool refuses to invent a picture of nothing",
    ).toBeDisabled();
    expect(realErrors(errors)).toEqual([]);
  });
});
