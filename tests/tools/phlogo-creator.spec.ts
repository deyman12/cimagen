import { expect, test, type Page } from "@playwright/test";
import { appUrl, realErrors, trackErrors } from "../helpers/app";
import {
  canvasSignature,
  downloadBytes,
  expectPixelsChanged,
  fingerprintImage,
  waitForNewRender,
} from "../helpers/artifact";

/**
 * PG-31 — the per-tool contract for `/phlogo-creator`.
 *
 * The route is a specimen in `shared-export-card`, `export-formats` and
 * `per-format-export-flag`, and in every one of them the camera is on the buttons.
 * This tool has two words — one white, one in the orange box — and nothing pinned
 * that either of them reaches the file, or that the canvas is measured from them.
 *
 * Measured on the built app (`.scratch/pg31-export-probe.mjs`,
 * `.scratch/pg31-detail4.mjs`): "LEFT"/"RIGHT" export
 * `phlogo_LEFT_RIGHT.png` at 761×600; replacing the left word with "ZZZZ" exports
 * `phlogo_ZZZZ_RIGHT.png` at 776×600 — the logo grows with its own lettering — and
 * the pixels differ. Both fields are text inputs under unattached captions
 * ("Left Text (White)", "Right Text (Orange Box)"), so `getByLabel` cannot name
 * them and the specs take them in the order the card lays them out.
 *
 * The name is written from state at click time while the canvas is still behind its
 * debounce, so `fill` without a repaint wait downloads the old logo under the new
 * name — measured on the first PG-31 run, where the second export was still 761
 * wide with the first export's checksum (PG-35).
 */

const pngButton = (page: Page) =>
  page.getByRole("button", { name: "PNG", exact: true });

const fields = (page: Page) => page.locator('main input[type="text"]');

async function openPhlogo(page: Page, left: string, right: string): Promise<string> {
  await page.goto(appUrl("/phlogo-creator"), { waitUntil: "domcontentloaded" });
  await expect(fields(page), "the card offers two word fields").toHaveCount(2);
  const atRest = await canvasSignature(page);
  await fields(page).nth(0).fill(left);
  await fields(page).nth(1).fill(right);
  await expect(
    pngButton(page),
    "export enables once both halves of the logo are written",
  ).toBeEnabled({ timeout: 30_000 });
  return waitForNewRender(page, atRest, "the first composition paints");
}

async function exportLogo(page: Page) {
  const file = await downloadBytes(page, () => pngButton(page).click(), {
    extension: "png",
  });
  return { name: file.name, fingerprint: await fingerprintImage(page, file.bytes) };
}

test.describe("phlogo-creator: the tool surface", () => {
  test("the left word is in the name, the canvas and the pixels", async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const errors = trackErrors(page);
    const rendered = await openPhlogo(page, "LEFT", "RIGHT");

    const first = await exportLogo(page);
    expect(first.name, "the file is named after both words").toBe(
      "phlogo_LEFT_RIGHT.png",
    );
    expect(first.fingerprint.width, "the default composition").toBe(761);
    expect(first.fingerprint.height, "the plate is 761 wide by 600 tall").toBe(600);

    await fields(page).nth(0).fill("ZZZZ");
    await waitForNewRender(page, rendered, "the new left word paints");
    const second = await exportLogo(page);
    expect(second.name, "a new left word renames the artifact").toBe(
      "phlogo_ZZZZ_RIGHT.png",
    );
    expect(
      second.fingerprint.width,
      "and a different width, because the canvas is measured from the lettering",
    ).toBe(776);
    expect(second.fingerprint.height, "the plate height does not move").toBe(600);
    expectPixelsChanged(
      first.fingerprint,
      second.fingerprint,
      "LEFT to ZZZZ",
    );

    expect(realErrors(errors), "no console or network failures").toEqual([]);
  });

  test("the right word is its own control, not a copy of the left", async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const errors = trackErrors(page);
    const rendered = await openPhlogo(page, "ALPHA", "BETA");

    const before = await exportLogo(page);
    expect(before.name, "both words are written into the name").toContain("BETA");

    await fields(page).nth(1).fill("GAMMA");
    await waitForNewRender(page, rendered, "the new right word paints");
    const after = await exportLogo(page);
    expect(after.name, "the right field renames the artifact on its own").toContain(
      "GAMMA",
    );
    expect(after.name, "and the left field's word survives the change").toContain(
      "ALPHA",
    );
    expect(
      after.fingerprint.height,
      "changing a word is not a resize of the plate",
    ).toBe(before.fingerprint.height);
    expectPixelsChanged(
      before.fingerprint,
      after.fingerprint,
      "right word BETA to GAMMA",
    );

    expect(realErrors(errors)).toEqual([]);
  });
});
