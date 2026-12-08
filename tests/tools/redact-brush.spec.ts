import { expect, test } from "@playwright/test";
import { appUrl, FIXTURES, realErrors, trackErrors } from "../helpers/app";
import { uploadFile } from "../helpers/upload";
import {
  downloadBytes,
  expectPixelsChanged,
  fingerprintImage,
} from "../helpers/artifact";

/**
 * The per-tool contract for `/redact-brush`.
 *
 * The tool's promise is that a marked region is actually hidden in the
 * export and that undo actually un-hides it. The spec exports the
 * untouched upload (baseline), drags a solid region over the middle,
 * exports again and requires a different picture of the same size, then
 * undoes the region and requires the export to be the baseline picture
 * byte-for-byte at the pixel level — the same checksum, not merely a
 * similar one.
 */

test.describe("redact-brush: the tool surface", () => {
  test("a region changes the export, undo restores it exactly", async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const errors = trackErrors(page);
    await page.goto(appUrl("/redact-brush"), {
      waitUntil: "domcontentloaded",
    });
    await expect(
      page.getByText("Upload a screenshot or photo to redact parts of it"),
    ).toBeVisible({ timeout: 20_000 });
    await uploadFile(page, FIXTURES.smallImage);

    const pngButton = page.getByRole("button", { name: "PNG", exact: true });
    await expect(pngButton).toBeEnabled({ timeout: 30_000 });

    const baseline = await downloadBytes(page, () => pngButton.click(), {
      extension: "png",
    });
    const baselinePrint = await fingerprintImage(page, baseline.bytes);
    expect([baselinePrint.width, baselinePrint.height]).toEqual([128, 128]);

    // Solid style, then drag over the middle of the canvas.
    await page.getByRole("button", { name: "Solid", exact: true }).click();
    const canvas = page.locator("canvas").first();
    const box = await canvas.boundingBox();
    if (!box) throw new Error("preview canvas has no box");
    await page.mouse.move(box.x + box.width * 0.25, box.y + box.height * 0.25);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.75, box.y + box.height * 0.75, {
      steps: 8,
    });
    await page.mouse.up();
    await expect(page.getByText("Regions (1)")).toBeVisible({
      timeout: 10_000,
    });

    const redacted = await downloadBytes(page, () => pngButton.click(), {
      extension: "png",
    });
    const redactedPrint = await fingerprintImage(page, redacted.bytes);
    expect([redactedPrint.width, redactedPrint.height]).toEqual([128, 128]);
    expectPixelsChanged(baselinePrint, redactedPrint, "baseline to redacted");

    // Undo removes the region: the export is the baseline picture again.
    await page.getByRole("button", { name: "Undo last" }).click();
    await expect(page.getByText("Regions (0)")).toBeVisible();
    const restored = await downloadBytes(page, () => pngButton.click(), {
      extension: "png",
    });
    const restoredPrint = await fingerprintImage(page, restored.bytes);
    expect(
      restoredPrint.checksum,
      "undo returns the export to the untouched picture",
    ).toBe(baselinePrint.checksum);

    expect(realErrors(errors), "no console or network failures").toEqual([]);
  });
});
