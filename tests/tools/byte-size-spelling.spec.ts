import { expect, test, type Page } from "@playwright/test";
import { appUrl, realErrors, trackErrors, FIXTURES } from "../helpers/app";
import { uploadFile } from "../helpers/upload";

/**
 * PG-41 — the byte-size spelling two tools share, observed where a user reads it.
 *
 * The row opened as *"how many ways does this product say `1.41 MB`?"* and the
 * answer is on the table in `reports/124`: four surfaces, three spellings. Two of
 * those surfaces (`/image-compressor`, `/image-resizer`) produced the same string
 * from byte-identical code, so that pair is now one owner
 * (`shared/lib/fileValidation.ts`'s `bytesLabel`) and this file is the arm that
 * says so at the surface rather than in a source grep — an identity claim about
 * rendered text has to be watched as text (EV-173).
 *
 * The other two surfaces are *deliberate* disagreements, not misses:
 * `/metadata-viewer` drops the decimal above 10 KB and `/watermark-tool` drops it
 * in the MB band, so both print `1.4 MB` for the file these two print `1.41 MB`.
 * Choosing between them is copy, which is HD-07's to decide and not a cleanup
 * (§32: no behaviour change riding along with a fold), so the divergence is
 * asserted here as visible fact. If someone folds it without a copy decision, the
 * metadata arm goes red and the change has to be argued rather than slipped in.
 */

/** The lazy chunk has to land before a DOM reading means anything. */
async function openTool(page: Page, route: string): Promise<void> {
  await page.goto(appUrl(route), { waitUntil: "domcontentloaded" });
  await expect
    .poll(
      () => page.locator("main").evaluate((el) => el.textContent?.trim().length ?? 0),
      { message: `${route} rendered`, timeout: 20_000 },
    )
    .toBeGreaterThan(40);
  await page.waitForSelector('input[type="file"]', { timeout: 15_000 });
}

/**
 * The exact size of each fixture, and the string the shared owner must produce
 * for it. `file.size` is what both tools are handed, so this is one number, not
 * a decode artefact: compressor reads `file.size` into its "Original" cell
 * (`useImageCompressor.ts:89`) and the resizer queue reads the same field into
 * each row (`useImageResizer.ts:139`).
 */
const FILES = [
  { fixture: "facePhoto", bytes: 1_481_495, label: "1.41 MB" },
  { fixture: "smallImage", bytes: 39_540, label: "38.6 KB" },
  { fixture: "textImage", bytes: 19_195, label: "18.7 KB" },
] as const;

/** The span text the compressor's preview card prints. */
const originalCell = (page: Page, label: string) =>
  page.getByText(new RegExp(`^Original\\s+${label.replace(".", "\\.")}$`)).first();

/** The queue row's meta line: `<size> · <what happened to its numbers>`. */
const queueRow = (page: Page, label: string) =>
  page.getByText(new RegExp(`^${label.replace(".", "\\.")} · `)).first();

test.describe("byte-size spelling at the surface", () => {
  test("the two folded tools print one file's size as one string", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    for (const file of FILES) {
      const errors = trackErrors(page);
      const path = FIXTURES[file.fixture];

      await openTool(page, "/image-compressor");
      await uploadFile(page, path);
      await expect(
        originalCell(page, file.label),
        `compressor prints ${file.bytes} B as ${file.label}`,
      ).toBeVisible({ timeout: 30_000 });

      await openTool(page, "/image-resizer");
      await uploadFile(page, path);
      await expect(
        queueRow(page, file.label),
        `resizer prints the same ${file.bytes} B as ${file.label}`,
      ).toBeVisible({ timeout: 30_000 });

      expect(realErrors(errors), file.fixture).toEqual([]);
      await page.goto(appUrl("/"), { waitUntil: "domcontentloaded" });
    }
  });

  test("the same file is one string across both tools, read as text", async ({
    page,
  }) => {
    // The fold's whole promise is that no batch row can disagree with the card
    // above it. Asserted as a comparison of what the two pages actually said, so
    // a future edit that moves one of the two numbers is caught even if it moves
    // the expected value in this file too.
    test.setTimeout(120_000);
    const errors = trackErrors(page);
    const path = FIXTURES.facePhoto;

    await openTool(page, "/image-compressor");
    await uploadFile(page, path);
    await expect(originalCell(page, "1.41 MB")).toBeVisible({ timeout: 30_000 });
    const compressorText = (await originalCell(page, "1.41 MB").textContent()) ?? "";

    await openTool(page, "/image-resizer");
    await uploadFile(page, path);
    await expect(queueRow(page, "1.41 MB")).toBeVisible({ timeout: 30_000 });
    const resizerText = (await queueRow(page, "1.41 MB").textContent()) ?? "";

    expect(
      compressorText.replace(/^Original\s+/, "").trim(),
      "the two pages agree on the size string",
    ).toBe(resizerText.split(" · ")[0]?.trim());
    expect(realErrors(errors)).toEqual([]);
  });

  test("metadata-viewer keeps its own spelling — a copy decision, not a fold", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const errors = trackErrors(page);
    await openTool(page, "/metadata-viewer");
    await uploadFile(page, FIXTURES.facePhoto);

    await expect(
      page.getByText(/^1\.4 MB$/).first(),
      "the viewer rounds to one decimal below 10 units and prints 1.4 MB",
    ).toBeVisible({ timeout: 30_000 });
    await expect(
      page.getByText(/^1\.41 MB$/).first(),
      "and that is not the shared owner's string for this file",
    ).toHaveCount(0);
    expect(realErrors(errors)).toEqual([]);
  });

  test("metadata-viewer's KB band diverges too — 39 KB where the pair says 38.6 KB", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const errors = trackErrors(page);
    await openTool(page, "/metadata-viewer");
    await uploadFile(page, FIXTURES.smallImage);

    await expect(
      page.getByText(/^39 KB$/).first(),
      "above 10 KB the viewer drops the decimal entirely",
    ).toBeVisible({ timeout: 30_000 });
    await expect(
      page.getByText(/^38\.6 KB$/).first(),
      "the folded pair's string for the same file",
    ).toHaveCount(0);
    expect(realErrors(errors)).toEqual([]);
  });
});
