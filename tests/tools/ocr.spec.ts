import { expect, test } from "@playwright/test";
import { appUrl, realErrors, trackErrors } from "../helpers/app";
import { uploadImage } from "../helpers/upload";
import { expectDownload } from "../helpers/downloads";
import { FIXTURES } from "../helpers/app";

// OCR downloads the tesseract worker + English traineddata from CDN, then
// fills the editable result pane. Fixture text-image.png is a rendered
// image of the known words "HELLO CIMA 2026" — assert word PRESENCE
// (recognition order/spacing can vary), never an exact full-string match.

test.describe("ocr reader", () => {
  test("upload -> recognition -> TXT export", async ({ page }) => {
    test.setTimeout(180_000);
    const errors = trackErrors(page);
    await page.goto(appUrl("/ocr-reader"));
    await uploadImage(page, FIXTURES.textImage);

    // PG-36 attached the pane's "OCR Result" caption to the textarea.
    const editor = page.getByLabel("OCR Result");
    await expect(editor, "recognized text appears").toBeVisible({ timeout: 30_000 });
    await expect
      .poll(
        () => editor.inputValue(),
        { message: "OCR output contains the fixture words", timeout: 120_000 },
      )
      .toMatch(/HELLO/);
    const text = await editor.inputValue();
    expect(text).toMatch(/CIMA/);

    await expectDownload(
      page,
      () => page.getByRole("button", { name: "Download TXT" }).click(),
      { extension: "txt" },
    );
    expect(realErrors(errors)).toEqual([]);
  });
});
