import { expect, test } from "@playwright/test";
import JSZip from "jszip";
import { jsPDF } from "jspdf";
import { appUrl, realErrors, trackErrors } from "../helpers/app";
import { downloadBytes, fingerprintImage } from "../helpers/artifact";

/**
 * The per-tool contract for `/pdf-to-image`.
 *
 * The tool's promise is that a PDF page becomes an image of the page:
 * an A4 page (595.28 x 841.89 points) at the default 72 DPI scale must
 * download as a 595 x 842 PNG, and the ZIP export must hold one file per
 * page, named with the zero-padded page scheme. The fixture PDF is built
 * with jsPDF in the test itself, so the page geometry is known exactly.
 */

function twoPagePdf(): Buffer {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  doc.text("First page", 72, 72);
  doc.addPage();
  doc.text("Second page", 72, 72);
  return Buffer.from(doc.output("arraybuffer"));
}

test.describe("pdf-to-image: the tool surface", () => {
  test("a page downloads at the page's own pixel size and the ZIP holds every page", async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const errors = trackErrors(page);
    await page.goto(appUrl("/pdf-to-image"), {
      waitUntil: "domcontentloaded",
    });
    await expect(
      page.getByText("Upload a PDF to convert its pages to images"),
    ).toBeVisible({ timeout: 20_000 });

    await page.locator('input[type="file"]').setInputFiles({
      name: "fixture.pdf",
      mimeType: "application/pdf",
      buffer: twoPagePdf(),
    });
    await expect(page.getByText("fixture.pdf — 2 pages")).toBeVisible({
      timeout: 30_000,
    });

    const pageOne = page.getByRole("button", { name: "Download page 1" });
    const single = await downloadBytes(page, () => pageOne.click(), {
      extension: "png",
    });
    expect(single.suggestedFilename).toBe("fixture_page-01.png");
    const print = await fingerprintImage(page, single.bytes);
    expect([print.width, print.height]).toEqual([595, 842]);

    const zipButton = page.getByRole("button", {
      name: "Download all pages (ZIP)",
    });
    const zipped = await downloadBytes(page, () => zipButton.click(), {
      extension: "zip",
    });
    const zip = await JSZip.loadAsync(zipped.bytes);
    expect(Object.keys(zip.files).sort()).toEqual([
      "fixture_page-01.png",
      "fixture_page-02.png",
    ]);

    expect(realErrors(errors), "no console or network failures").toEqual([]);
  });
});
