import { expect, test, type Page } from "@playwright/test";
import { appUrl, realErrors, trackErrors } from "../helpers/app";
import {
  exportFingerprint,
  expectRepaintGate,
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
 * The name used to arrive before the pixels did: `PNG` enabled on the text state
 * while the canvas was still behind its debounce, so a prompt click downloaded the
 * previous sentence's picture under the new sentence's name — measured here on the
 * first PG-31 run, where two different words produced the same `checksum`, and
 * recorded as PG-35. That is fixed, and these specs now read the button as the
 * settle signal rather than the canvas: `exportPng` below waits for the gate to
 * reopen, and `retyping` asserts it closes on the way.
 */

/**
 * PG-36 attached the card's "Your Text" caption, so the field is reachable by
 * name. Before that the caption was an unattached `<label>` with no `htmlFor` and
 * the input carried no `aria-label` (measured in the DOM, and the same gap PG-24
 * recorded for the colour family), which left the placeholder as its only handle
 * — a handle that renames itself whenever the copy does.
 */
const text = (page: Page) => page.getByLabel("Your Text", { exact: true });
const pngButton = (page: Page) =>
  page.getByRole("button", { name: "PNG", exact: true });

async function openBlackpink(page: Page): Promise<void> {
  await page.goto(appUrl("/blackpink-creator"), { waitUntil: "domcontentloaded" });
  await expect(text(page)).toBeVisible({ timeout: 20_000 });
}

/** New words over a painted picture: the export gate closes for the repaint. */
async function retype(page: Page, words: string): Promise<void> {
  await expectRepaintGate(
    pngButton(page),
    () => text(page).fill(words),
    `“${words}” paints`,
  );
}

async function exportPng(page: Page, words: string) {
  await expect(
    pngButton(page),
    `“${words}” enables export only once its own picture is painted`,
  ).toBeEnabled({ timeout: 30_000 });
  return exportFingerprint(page, () => pngButton(page).click());
}

test.describe("blackpink-creator: the tool surface", () => {
  test("the words the user types become the file, name and pixels both", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const errors = trackErrors(page);
    await openBlackpink(page);

    await text(page).fill("HELLO WORLD");
    const first = await exportPng(page, "HELLO WORLD");
    expect(first.name, "the download is named after the text").toBe(
      "blackpink_HELLO_WORLD.png",
    );
    expect(first.fingerprint.width, "the canvas is measured from the text").toBe(
      2500,
    );
    expect(first.fingerprint.height).toBe(650);

    await retype(page, "TOTALLY DIFFERENT");
    const second = await exportPng(page, "TOTALLY DIFFERENT");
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
