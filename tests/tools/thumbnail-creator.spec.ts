import { expect, test, type Page } from "@playwright/test";
import { appUrl, realErrors, trackErrors } from "../helpers/app";
import {
  downloadBytes,
  expectPixelsChanged,
  expectRepaintGate,
  fingerprintImage,
  type ArtifactFingerprint,
} from "../helpers/artifact";

/**
 * PG-31 — the per-tool contract for `/thumbnail-creator`.
 *
 * This route has carried more roadmap attention than most — PG-13's completed
 * render pass, the HD-06 measurement, the owner-pending EX-08 thumbnails — and all
 * of it looked at the preview. The exported file had never been opened. Measured on
 * the built app (`.scratch/pg31-export-probe.mjs`, `.scratch/pg31-detail4.mjs`):
 * with a title typed into the page's only textarea the export is 800×400 — the
 * thumbnail ratio the tool is named for — and it is named after the title
 * (`a-thumbnail-title.png`, `other-title-entirely.png`); the single colour control
 * paints the artifact, taking the red channel from 0 to 315,809 pixels.
 *
 * Both of those measurements originally needed a canvas wait: on the first PG-31 run
 * the retitled export kept the first title's checksum and the red picker left 0 red
 * pixels in the file, because the name and the state change immediately while the
 * canvas arrived behind the debounce. PG-35 closed that window in the product, so
 * this spec now reads freshness from the export button itself — the old expectations
 * are still the claim, they are simply no longer reachable by a stale frame.
 */

const pngButton = (page: Page) =>
  page.getByRole("button", { name: "PNG", exact: true });

/** PG-36 attached the "Title Text" caption, so the name reaches the textarea. */
const titleField = (page: Page) => page.getByLabel("Title Text", { exact: true });

async function openThumbnail(page: Page, title: string): Promise<void> {
  await page.goto(appUrl("/thumbnail-creator"), { waitUntil: "domcontentloaded" });
  await expect(titleField(page)).toBeVisible({ timeout: 20_000 });
  await titleField(page).fill(title);
  await expect(
    pngButton(page),
    "export enables once the thumbnail has a title",
  ).toBeEnabled({ timeout: 30_000 });
}

async function exportThumb(page: Page) {
  await expect
    .poll(() => pngButton(page).isEnabled(), { message: "still exportable" })
    .toBe(true);
  const file = await downloadBytes(page, () => pngButton(page).click(), {
    extension: "png",
  });
  const fingerprint: ArtifactFingerprint = await fingerprintImage(page, file.bytes);
  return { name: file.name, fingerprint };
}

test.describe("thumbnail-creator: the tool surface", () => {
  test("the title decides the file's name and its pixels", async ({ page }) => {
    test.setTimeout(150_000);
    const errors = trackErrors(page);
    await openThumbnail(page, "A THUMBNAIL TITLE");

    const first = await exportThumb(page);
    expect(first.name, "the slug of the title becomes the filename").toBe(
      "a-thumbnail-title.png",
    );
    expect(
      [first.fingerprint.width, first.fingerprint.height],
      "a thumbnail is 800×400 whatever it says on it"
    ).toEqual([800, 400]);

    await expectRepaintGate(
      pngButton(page),
      () => titleField(page).fill("OTHER TITLE ENTIRELY"),
      "the new title paints",
    );
    const second = await exportThumb(page);
    expect(second.name, "a new title renames the artifact").toBe(
      "other-title-entirely.png",
    );
    expect(
      [second.fingerprint.width, second.fingerprint.height],
      "without resizing it"
    ).toEqual([800, 400]);
    expectPixelsChanged(first.fingerprint, second.fingerprint, "the first title for the second");

    expect(realErrors(errors), "no console or network failures").toEqual([]);
  });

  test("the colour control paints the exported pixels", async ({ page }) => {
    test.setTimeout(150_000);
    const errors = trackErrors(page);
    await openThumbnail(page, "A THUMBNAIL TITLE");

    const before = await exportThumb(page);
    expect(
      before.fingerprint.redPixels,
      "the default palette has nothing a viewer would call red"
    ).toBe(0);

    const colour = page.locator('input[type="color"]').first();
    expect(await colour.inputValue(), "the picker starts from the dark default").toBe(
      "#020617",
    );
    await expectRepaintGate(
      pngButton(page),
      () => colour.fill("#ff0000"),
      "the picked colour paints",
    );
    const after = await exportThumb(page);
    expect(
      after.fingerprint.redPixels,
      `"${await colour.inputValue()}" reaches the file (${after.fingerprint.redPixels} red pixels of ${after.fingerprint.width * after.fingerprint.height})`
    ).toBeGreaterThan(100_000);
    expectPixelsChanged(before.fingerprint, after.fingerprint, "default colour to red");

    expect(realErrors(errors)).toEqual([]);
  });
});
