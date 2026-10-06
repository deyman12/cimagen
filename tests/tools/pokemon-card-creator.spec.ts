import { expect, test, type Page } from "@playwright/test";
import { appUrl, FIXTURES, realErrors, trackErrors } from "../helpers/app";
import { uploadFile } from "../helpers/upload";
import {
  canvasSignature,
  downloadBytes,
  expectPixelsChanged,
  fingerprintImage,
  waitForNewRender,
  type ArtifactFingerprint,
} from "../helpers/artifact";

/**
 * PG-31 — the per-tool contract for `/pokemon-card-creator`.
 *
 * `shared-export-card`, `export-formats` and `job-progress` pass through here; the
 * card itself was never opened. Its own parameters are the title, the four template
 * plates and the three image-resize methods, and all three change the file.
 *
 * Measured on the built app (`.scratch/pg31-export-probe.mjs`,
 * `.scratch/pg31-detail4.mjs`): with an 840×566 upload, title "PIKACHU" and a
 * description, the export is `pokemon_card_PIKACHU.png` at 420×590; the title
 * "SQUIRTLE" is a different picture under its own name; template "2" is a bigger
 * plate — 756×1058; and switching the resize method to "Crop" repaints that plate
 * without resizing it.
 *
 * The captions ("Card Title", "Description", "Card Template", "Image Resize
 * Method") are unattached `<label>`s, so the fields are taken in layout order and
 * the template plate by the number it shows. Each change below is followed by a
 * wait for the card to repaint: on the first PG-31 run the renames landed in the
 * filename while the pixels were still the previous frame (PG-35).
 */

const pngButton = (page: Page) =>
  page.getByRole("button", { name: "PNG", exact: true });

const titleField = (page: Page) => page.locator('main input[type="text"]').first();

async function openCard(page: Page, title: string): Promise<string> {
  await page.goto(appUrl("/pokemon-card-creator"), { waitUntil: "domcontentloaded" });
  const atRest = await canvasSignature(page);
  await uploadFile(page, FIXTURES.textImage);
  await titleField(page).fill(title);
  await page.locator("main textarea").first().fill("A small mouse pokemon.");
  await expect(
    pngButton(page),
    "export enables once the card has its picture and its words",
  ).toBeEnabled({ timeout: 30_000 });
  return waitForNewRender(page, atRest, "the card is drawn");
}

async function exportCard(page: Page) {
  await expect
    .poll(() => pngButton(page).isEnabled(), { message: "still exportable" })
    .toBe(true);
  const file = await downloadBytes(page, () => pngButton(page).click(), {
    extension: "png",
  });
  const fingerprint: ArtifactFingerprint = await fingerprintImage(page, file.bytes);
  return { name: file.name, fingerprint };
}

test.describe("pokemon-card-creator: the tool surface", () => {
  test("the title is printed on the card and written into its name", async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const errors = trackErrors(page);
    const rendered = await openCard(page, "PIKACHU");

    const first = await exportCard(page);
    expect(first.name, "the card carries its title into the filename").toBe(
      "pokemon_card_PIKACHU.png",
    );
    expect(first.fingerprint.width, "the default plate").toBe(420);
    expect(
      first.fingerprint.height,
      "is a card, not a canvas the size of the upload",
    ).toBe(590);

    await titleField(page).fill("SQUIRTLE");
    await waitForNewRender(page, rendered, "the new title is printed");
    const second = await exportCard(page);
    expect(second.name, "a new title renames the artifact").toBe(
      "pokemon_card_SQUIRTLE.png",
    );
    expect(
      [second.fingerprint.width, second.fingerprint.height],
      "on the same plate"
    ).toEqual([420, 590]);
    expectPixelsChanged(first.fingerprint, second.fingerprint, "title PIKACHU to SQUIRTLE");

    expect(realErrors(errors), "no console or network failures").toEqual([]);
  });

  test("the template plate and the resize method are the tool's own choices", async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const errors = trackErrors(page);
    let rendered = await openCard(page, "PIKACHU");
    const templateOne = await exportCard(page);

    await page.getByRole("button", { name: "2", exact: true }).click();
    rendered = await waitForNewRender(page, rendered, "template 2 paints its plate");
    const templateTwo = await exportCard(page);
    expect(
      [templateTwo.fingerprint.width, templateTwo.fingerprint.height],
      "template 2 is a larger plate, so the export grows with it"
    ).toEqual([756, 1058]);
    expectPixelsChanged(
      templateOne.fingerprint,
      templateTwo.fingerprint,
      "template 1 to template 2",
    );

    await page.getByRole("button", { name: "Crop", exact: true }).click();
    await waitForNewRender(page, rendered, "the Crop method redraws the picture");
    const cropped = await exportCard(page);
    expect(
      [cropped.fingerprint.width, cropped.fingerprint.height],
      "the resize method fits the picture inside the plate, it does not resize the plate"
    ).toEqual([templateTwo.fingerprint.width, templateTwo.fingerprint.height]);
    expectPixelsChanged(
      templateTwo.fingerprint,
      cropped.fingerprint,
      "resize method to Crop",
    );

    expect(realErrors(errors)).toEqual([]);
  });
});
