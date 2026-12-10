import { expect, test } from "@playwright/test";
import { appUrl, FIXTURES, realErrors, trackErrors } from "../helpers/app";
import { downloadBytes, fingerprintImage } from "../helpers/artifact";

/**
 * The per-tool contract for `/color-picker`.
 *
 * The fixture is 100x100: left half pure red (255,0,0), right half pure
 * blue (0,0,255). A click at a quarter of the canvas width must therefore
 * read #FF0000 and a click at three quarters #0000FF, both samples must
 * land in the history, and the exported strip must hold one 160px swatch
 * per sample.
 */

test.describe("color-picker: the tool surface", () => {
  test("clicks sample the fixture's two halves and export the strip", async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const errors = trackErrors(page);
    await page.goto(appUrl("/color-picker"), {
      waitUntil: "domcontentloaded",
    });
    await expect(
      page.getByText("Upload an image to pick colors from it"),
    ).toBeVisible({ timeout: 20_000 });

    await page
      .locator('input[type="file"]')
      .setInputFiles(FIXTURES.pickerSample);

    const canvas = page.locator("canvas").first();
    await expect(canvas).toBeVisible({ timeout: 30_000 });
    const box = await canvas.boundingBox();
    expect(box, "the sampling canvas has a box").not.toBeNull();

    await page.mouse.click(box!.x + box!.width * 0.25, box!.y + box!.height * 0.5);
    await expect(page.getByText("#FF0000").first()).toBeVisible({
      timeout: 10_000,
    });

    await page.mouse.click(box!.x + box!.width * 0.75, box!.y + box!.height * 0.5);
    await expect(page.getByText("#0000FF").first()).toBeVisible({
      timeout: 10_000,
    });
    await expect(page.getByText("Sample history (2)")).toBeVisible();

    const exportButton = page.getByRole("button", {
      name: "Download palette PNG",
    });
    const strip = await downloadBytes(page, () => exportButton.click(), {
      extension: "png",
    });
    expect(strip.name).toBe("picker-sample_colors.png");
    const print = await fingerprintImage(page, strip.bytes);
    expect([print.width, print.height]).toEqual([320, 156]);

    expect(realErrors(errors), "no console or network failures").toEqual([]);
  });
});
