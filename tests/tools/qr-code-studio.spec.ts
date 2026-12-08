import { expect, test } from "@playwright/test";
import { appUrl, FIXTURES, realErrors, trackErrors } from "../helpers/app";
import { downloadBytes, fingerprintImage } from "../helpers/artifact";

/**
 * The per-tool contract for `/qr-code-studio`: a round trip.
 *
 * The studio promises that what it creates, it (and any other scanner)
 * can read back. The spec types a URL in the Create tab, downloads the
 * PNG — which must be a 512 × 512 square, the default size — then feeds
 * that very file to the Scan tab and requires the decoded text to be the
 * typed URL, character for character. It also scans an image with no QR
 * code in it and requires the honest "not found" answer rather than a
 * hang or a fabricated result.
 */

const PAYLOAD = "https://example.com/cimagen-qr-round-trip";

test.describe("qr-code-studio: the tool surface", () => {
  test("a created code scans back to the exact text, a plain image does not scan", async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const errors = trackErrors(page);
    await page.goto(appUrl("/qr-code-studio"), {
      waitUntil: "domcontentloaded",
    });
    await expect(
      page.getByText("Type below and your QR code appears here"),
    ).toBeVisible({ timeout: 20_000 });

    await page.getByLabel("Text or link to encode").fill(PAYLOAD);
    const pngButton = page.getByRole("button", { name: "PNG", exact: true });
    await expect(pngButton).toBeEnabled({ timeout: 30_000 });

    const created = await downloadBytes(page, () => pngButton.click(), {
      extension: "png",
    });
    expect(created.name).toContain("qr_https-example-com-cimagen-qr-round-trip");
    const createdPrint = await fingerprintImage(page, created.bytes);
    expect([createdPrint.width, createdPrint.height]).toEqual([512, 512]);

    // Feed the created code back into the Scan tab.
    await page.getByRole("button", { name: "Scan", exact: true }).click();
    await page.locator('input[type="file"]').setInputFiles({
      name: created.name,
      mimeType: "image/png",
      buffer: created.bytes,
    });
    await expect(page.getByText(PAYLOAD, { exact: true })).toBeVisible({
      timeout: 30_000,
    });

    // A picture without a code gets the honest answer.
    await page.locator('input[type="file"]').setInputFiles(FIXTURES.smallImage);
    await expect(
      page.getByText("No QR code found in that image."),
    ).toBeVisible({ timeout: 30_000 });

    expect(realErrors(errors), "no console or network failures").toEqual([]);
  });
});
