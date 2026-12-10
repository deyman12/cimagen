import { expect, test } from "@playwright/test";
import { appUrl, FIXTURES, realErrors, trackErrors } from "../helpers/app";
import { downloadBytes, fingerprintImage } from "../helpers/artifact";

/**
 * The per-tool contract for `/image-histogram`.
 *
 * The fixture is 100x100, half black and half white, so every channel —
 * luminance included — has mean 127.50, standard deviation 127.50, and
 * exactly 50% of its pixels in each end bin. The chart export must be the
 * chart's own fixed 960x480 canvas.
 */

test.describe("image-histogram: the tool surface", () => {
  test("a half-black image reads 50% clipping both ways and exports the chart", async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const errors = trackErrors(page);
    await page.goto(appUrl("/image-histogram"), {
      waitUntil: "domcontentloaded",
    });
    await expect(
      page.getByText("Upload an image to read its histogram"),
    ).toBeVisible({ timeout: 20_000 });

    await page
      .locator('input[type="file"]')
      .setInputFiles(FIXTURES.histogramSample);

    await expect(page.getByText("Mean 127.50").first()).toBeVisible({
      timeout: 30_000,
    });
    await expect(
      page.getByText("Shadows clipped 50.00%").first(),
    ).toBeVisible();
    await expect(
      page.getByText("Highlights clipped 50.00%").first(),
    ).toBeVisible();

    const exportButton = page.getByRole("button", {
      name: "Download chart PNG",
    });
    const chart = await downloadBytes(page, () => exportButton.click(), {
      extension: "png",
    });
    expect(chart.name).toBe("histogram-sample_histogram.png");
    const print = await fingerprintImage(page, chart.bytes);
    expect([print.width, print.height]).toEqual([960, 480]);

    expect(realErrors(errors), "no console or network failures").toEqual([]);
  });
});
