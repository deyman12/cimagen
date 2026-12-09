import { expect, test } from "@playwright/test";
import { appUrl, FIXTURES, realErrors, trackErrors } from "../helpers/app";
import { downloadBytes, fingerprintImage } from "../helpers/artifact";

/**
 * The per-tool contract for `/gif-maker`.
 *
 * The tool's promise is a real animated GIF at the first frame's shape:
 * both fixtures are uploaded, and the download must open with the GIF89a
 * header and measure 128 x 128 (the first fixture's size). An export
 * that produced a static image, or the second frame's shape, fails.
 */

test.describe("gif-maker: the tool surface", () => {
  test("two images encode into one animated GIF at the first frame's size", async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const errors = trackErrors(page);
    await page.goto(appUrl("/gif-maker"), {
      waitUntil: "domcontentloaded",
    });
    await expect(
      page.getByText("Upload images to build an animated GIF, or paste one"),
    ).toBeVisible({ timeout: 20_000 });

    await page
      .locator('input[type="file"]')
      .first()
      .setInputFiles([FIXTURES.smallImage, FIXTURES.textImage]);
    const gifButton = page.getByRole("button", { name: "Download GIF" });
    await expect(gifButton).toBeEnabled({ timeout: 30_000 });
    await expect(page.getByText("2 of 30 frames")).toBeVisible();

    const gif = await downloadBytes(page, () => gifButton.click(), {
      extension: "gif",
    });
    expect(gif.suggestedFilename).toBe("small-image.gif");
    expect(gif.bytes.subarray(0, 6).toString("ascii")).toBe("GIF89a");
    const print = await fingerprintImage(page, gif.bytes);
    expect([print.width, print.height]).toEqual([128, 128]);

    expect(realErrors(errors), "no console or network failures").toEqual([]);
  });
});
