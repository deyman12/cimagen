import { expect, test } from "@playwright/test";
import { appUrl, realErrors, trackErrors, FIXTURES } from "../helpers/app";
import { uploadImage } from "../helpers/upload";
import { expectDownload } from "../helpers/downloads";

// Face detection runs on upload; export buttons stay disabled until at
// least one face is found (audits/maintenance/03). This is why the fixture
// is a real-face photograph — the shipped anime sample is deliberately
// undetectable and would only exercise the zero-face path.

test.describe("face blur", () => {
  test("detects faces in a real photo and exports all three formats", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const errors = trackErrors(page);
    await page.goto(appUrl("/face-blur"));
    await uploadImage(page, FIXTURES.facePhoto);

    const exportPng = page.getByRole("button", { name: "PNG", exact: true });
    await expect(
      exportPng,
      "detection finds the face and export enables",
    ).toBeEnabled({ timeout: 120_000 });

    // Blur every detected face before exporting (the Phase 23 manual flow).
    await page.getByRole("button", { name: "Blur all faces" }).click();

    // Settings chips render "{n} detected" / "{n} blurred" as single nodes;
    // the result card splits label and value, so assert via the chips.
    await expect(page.getByText(/[1-9]\d* detected/)).toBeVisible();
    await expect(page.getByText(/[1-9]\d* blurred/)).toBeVisible();

    await expectDownload(page, () => exportPng.click(), { extension: "png" });
    await expectDownload(
      page,
      () =>
        page
          .getByRole("button", { name: "JPG", exact: true })
          .click(),
      { extension: "jpg" },
    );
    await expectDownload(
      page,
      () =>
        page
          .getByRole("button", { name: "WEBP", exact: true })
          .click(),
      { extension: "webp" },
    );

    expect(realErrors(errors)).toEqual([]);
  });
});
