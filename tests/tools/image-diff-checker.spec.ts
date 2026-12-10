import { expect, test } from "@playwright/test";
import { appUrl, FIXTURES, realErrors, trackErrors } from "../helpers/app";
import { downloadBytes, fingerprintImage } from "../helpers/artifact";

/**
 * The per-tool contract for `/image-diff-checker`.
 *
 * The fixtures are a 64x64 field of (10,20,30) whose after twin recolours a
 * 10x10 block at (20,30) to (200,20,30) — a +190 red step, far over the
 * default threshold of 16. The tool must therefore report exactly 100
 * changed pixels (2.44%), bound them to that block, and export a 64x64 PNG
 * carrying exactly 100 highlight pixels.
 */

test.describe("image-diff-checker: the tool surface", () => {
  test("two images compare to the fixture's known change and export it", async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const errors = trackErrors(page);
    await page.goto(appUrl("/image-diff-checker"), {
      waitUntil: "domcontentloaded",
    });
    await expect(
      page.getByText("Upload the before image, or drop it here"),
    ).toBeVisible({ timeout: 20_000 });

    const inputs = page.locator('input[type="file"]');
    await inputs.nth(0).setInputFiles(FIXTURES.diffBefore);
    await inputs.nth(1).setInputFiles(FIXTURES.diffAfter);

    // The share is stated twice by design: the stats grid and the export
    // card's metadata both carry it.
    await expect(page.getByText("2.44%").first()).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.getByText("10 × 10 at 20, 30")).toBeVisible();
    await expect(page.getByText("1.55")).toBeVisible();

    const exportButton = page.getByRole("button", {
      name: "Download diff PNG",
    });
    const diff = await downloadBytes(page, () => exportButton.click(), {
      extension: "png",
    });
    expect(diff.name).toBe("diff-before_diff.png");
    const print = await fingerprintImage(page, diff.bytes);
    expect([print.width, print.height]).toEqual([64, 64]);
    expect(print.redPixels).toBe(100);

    expect(realErrors(errors), "no console or network failures").toEqual([]);
  });
});
