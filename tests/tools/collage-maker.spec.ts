import { expect, test } from "@playwright/test";
import { appUrl, FIXTURES, realErrors, trackErrors } from "../helpers/app";
import { downloadBytes, fingerprintImage } from "../helpers/artifact";

/**
 * The per-tool contract for `/collage-maker`.
 *
 * The tool's promise is geometry again: the canvas is exactly the planned
 * size — cells of 600px plus the gap around and between them. Three
 * images in the default grid plan 2 × 2, so the export must measure
 * 1236 × 1236 at the default 12px gap; the same three in a single row
 * must measure 1848 × 624. A renderer that forgot the outer gap, or
 * planned a 3 × 1 grid, fails both numbers.
 */

test.describe("collage-maker: the tool surface", () => {
  test("the export canvas is the planned size in grid and row layouts", async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const errors = trackErrors(page);
    await page.goto(appUrl("/collage-maker"), {
      waitUntil: "domcontentloaded",
    });
    await expect(
      page.getByText("Upload two or more images to build a collage"),
    ).toBeVisible({ timeout: 20_000 });

    await page.locator('input[type="file"]').setInputFiles([
      FIXTURES.smallImage,
      FIXTURES.textImage,
      FIXTURES.smallImage,
    ]);
    const pngButton = page.getByRole("button", { name: "PNG", exact: true });
    await expect(pngButton).toBeEnabled({ timeout: 30_000 });
    await expect(page.getByText("3 of 9 images")).toBeVisible();

    const grid = await downloadBytes(page, () => pngButton.click(), {
      extension: "png",
    });
    const gridPrint = await fingerprintImage(page, grid.bytes);
    expect([gridPrint.width, gridPrint.height]).toEqual([1236, 1236]);

    await page.getByRole("button", { name: "Single Row", exact: true }).click();
    await expect(pngButton).toBeEnabled({ timeout: 30_000 });
    const row = await downloadBytes(page, () => pngButton.click(), {
      extension: "png",
    });
    const rowPrint = await fingerprintImage(page, row.bytes);
    expect([rowPrint.width, rowPrint.height]).toEqual([1848, 624]);

    expect(realErrors(errors), "no console or network failures").toEqual([]);
  });
});
