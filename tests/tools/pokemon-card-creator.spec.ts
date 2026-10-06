import { expect, test, type Page } from "@playwright/test";
import { appUrl, FIXTURES, realErrors, trackErrors } from "../helpers/app";
import { uploadFile } from "../helpers/upload";
import {
  downloadBytes,
  expectPixelsChanged,
  expectRepaintGate,
  fingerprintImage,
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
 * the template plate by the number it shows. On the first PG-31 run the rename
 * landed in the filename while the pixels were still the previous frame —
 * `pokemon_card_SQUIRTLE.png` carrying PIKACHU's bytes (PG-35). The gate now covers
 * the paint and the template load, so `recompose` below asserts it closing.
 */

const pngButton = (page: Page) =>
  page.getByRole("button", { name: "PNG", exact: true });

// PG-36 attached the card's captions, so both text surfaces are reachable by name.
const titleField = (page: Page) => page.getByLabel("Card Title", { exact: true });

async function openCard(page: Page, title: string): Promise<void> {
  await page.goto(appUrl("/pokemon-card-creator"), { waitUntil: "domcontentloaded" });
  await uploadFile(page, FIXTURES.textImage);
  await titleField(page).fill(title);
  await page.getByLabel("Description", { exact: true }).fill("A small mouse pokemon.");
  await expect(
    pngButton(page),
    "export enables once the card has been drawn",
  ).toBeEnabled({ timeout: 30_000 });
}

/** A new parameter over a drawn card: the export gate closes for the repaint. */
async function recompose(page: Page, what: string, change: () => Promise<void>) {
  await expectRepaintGate(pngButton(page), change, what);
}

async function exportCard(page: Page) {
  await expect(pngButton(page), "still exportable").toBeEnabled({
    timeout: 30_000,
  });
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
    await openCard(page, "PIKACHU");

    const first = await exportCard(page);
    expect(first.name, "the card carries its title into the filename").toBe(
      "pokemon_card_PIKACHU.png",
    );
    expect(first.fingerprint.width, "the default plate").toBe(420);
    expect(
      first.fingerprint.height,
      "is a card, not a canvas the size of the upload",
    ).toBe(590);

    await recompose(page, "the new title is printed", () =>
      titleField(page).fill("SQUIRTLE"),
    );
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
    await openCard(page, "PIKACHU");
    const templateOne = await exportCard(page);

    await recompose(page, "template 2 paints its plate", () =>
      page.getByRole("button", { name: "2", exact: true }).click(),
    );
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

    await recompose(page, "the Crop method redraws the picture", () =>
      page.getByRole("button", { name: "Crop", exact: true }).click(),
    );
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
