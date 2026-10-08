import { expect, test } from "@playwright/test";
import { appUrl, realErrors, trackErrors, FIXTURES } from "../helpers/app";
import { uploadImage } from "../helpers/upload";
import { expectDownload } from "../helpers/downloads";

// Face detection runs on upload; export buttons stay disabled until at
// least one face is found (audits/maintenance/03). This is why the fixture
// is a real-face photograph — the shipped anime sample is deliberately
// undetectable and would only exercise the zero-face path.

test.describe("face blur", () => {
  test("the detection cut-off control names itself honestly (QB-1)", async ({
    page,
  }) => {
    // Investigation 01 §F.2: "Detection Sensitivity" was a minimum-confidence
    // cut-off — the label inverted user intent (raising it removed faces).
    // The control is now "Minimum face confidence", where stricter = higher.
    await page.goto(appUrl("/face-blur"));

    const slider = page.getByLabel("Minimum face confidence");
    await expect(slider).toBeVisible();
    await expect(slider).toHaveAttribute("min", "0.2");
    await expect(slider).toHaveAttribute("max", "0.8");
    await expect(slider).toHaveValue("0.35");
    await expect(slider).toHaveAttribute("step", "0.05");
    await expect(
      page.getByText("Detection Sensitivity", { exact: true }),
    ).toHaveCount(0);
    // The hint explains the direction in the user's terms.
    await expect(
      page.getByText(/Raise it to drop false hits/),
    ).toBeVisible();
  });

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

  test("loads MediaPipe runtime assets only after an image is provided", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const modelAssetRequests: string[] = [];
    page.on("request", (request) => {
      if (/vision_wasm|\.wasm(\?|$)|\.tflite(\?|$)/.test(request.url())) {
        modelAssetRequests.push(request.url());
      }
    });

    await page.goto(appUrl("/face-blur"));

    // Route mounted and the settings card is showing the detector selector —
    // the point where the old mount-time preload had already fired the
    // ~11.5 MB MediaPipe WASM/model requests.
    await expect(
      page.getByText("Detection Method", { exact: true }),
    ).toBeVisible();
    await expect(page.locator('input[type="file"]').first()).toBeAttached();
    expect(
      modelAssetRequests,
      "cold route must not request MediaPipe WASM or model assets",
    ).toEqual([]);

    await uploadImage(page, FIXTURES.facePhoto);

    const exportPng = page.getByRole("button", { name: "PNG", exact: true });
    await expect(exportPng).toBeEnabled({ timeout: 120_000 });

    // Detection now performs the deferred initialization through the same
    // loader the mount-time preload used before.
    expect(
      modelAssetRequests.some((url) => /vision_wasm/.test(url)),
      "upload must trigger the MediaPipe WASM runtime load",
    ).toBe(true);
    expect(
      modelAssetRequests.some((url) => /\.tflite/.test(url)),
      "upload must trigger the face model download",
    ).toBe(true);
  });
});
