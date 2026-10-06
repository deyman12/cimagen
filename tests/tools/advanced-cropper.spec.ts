import { expect, test, type Page } from "@playwright/test";
import { appUrl, FIXTURES, realErrors, trackErrors } from "../helpers/app";
import { uploadFile } from "../helpers/upload";
import { clickCheckboxLabel } from "../helpers/controls";
import {
  canvasSignature,
  downloadBytes,
  expectPixelsChanged,
  fingerprintImage,
  waitForNewRender,
} from "../helpers/artifact";

/**
 * PG-31 — the per-tool contract for `/advanced-cropper`.
 *
 * The cropper was driven by six other specs (`shared-export-card`,
 * `shared-export-button`, `shared-number-field`, `shared-color-field`,
 * `reset-defaults`, `file-input-fold`) and by one unit spec of its own
 * (`crop-math.test.ts`). Every one of them tests a *shared* owner that happens
 * to be mounted here, or the maths that the shared owner calls. Nothing pinned
 * the cropper's own promise: that choosing an aspect ratio changes the file you
 * download, and that the crop you see is the crop you get.
 *
 * The measurements below come from driving the built app
 * (`.scratch/pg31-export-probe.mjs`, `.scratch/pg31-detail4.mjs`,
 * `.scratch/pg31-detail8.mjs`), not from reading the renderer.
 */

const pngButton = (page: Page) =>
  page.getByRole("button", { name: "PNG", exact: true });

async function openCropper(page: Page): Promise<string> {
  await page.goto(appUrl("/advanced-cropper"), { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("heading", { name: "Advanced Image Cropper" })).toBeVisible();
  const atRest = await canvasSignature(page);
  await uploadFile(page, FIXTURES.textImage);
  await expect(
    pngButton(page),
    "export enables once the crop editor has an image",
  ).toBeEnabled({ timeout: 30_000 });
  return waitForNewRender(page, atRest, "the upload paints the crop editor");
}

test.describe("advanced-cropper: the tool surface", () => {
  test("the aspect choice sizes the downloaded file", async ({ page }) => {
    test.setTimeout(150_000);
    const errors = trackErrors(page);
    const rendered = await openCropper(page);

    // Square is the panel's selected preset at rest, so the first export is the

    // 1200-wide default the Output Width field shows.
    const square = await downloadBytes(page, () => pngButton(page).click(), {
      extension: "png",
    });
    const squareFingerprint = await fingerprintImage(page, square.bytes);
    expect(squareFingerprint.width, "square crop honours Output Width").toBe(1200);
    expect(squareFingerprint.height, "square crop is square").toBe(1200);

    await page.getByRole("button", { name: "16:9", exact: true }).click();
    await waitForNewRender(page, rendered, "16:9 repaints the crop");
    await expect
      .poll(() => pngButton(page).isEnabled(), { message: "still exportable" })
      .toBe(true);
    const wide = await downloadBytes(page, () => pngButton(page).click(), {
      extension: "png",
    });
    const wideFingerprint = await fingerprintImage(page, wide.bytes);
    expect(wideFingerprint.width, "16:9 keeps the same output width").toBe(1200);
    expect(
      wideFingerprint.height,
      "16:9 is the aspect the button names",
    ).toBe(675);
    expectPixelsChanged(squareFingerprint, wideFingerprint, "Square to 16:9");

    expect(realErrors(errors), "no console or network failures").toEqual([]);
  });

  test("Output Width is the exported width, not a preview number", async ({
    page,
  }) => {
    test.setTimeout(150_000);
    await openCropper(page);

    const before = await fingerprintImage(
      page,
      (await downloadBytes(page, () => pngButton(page).click(), { extension: "png" }))
        .bytes,
    );
    expect(before.width, "default output width").toBe(1200);

    // No repaint wait on this step, and that is a fact about the tool rather than a
    // gap in the harness: Output Width scales the picture when the export runs, so
    // the preview canvas does not move when the field does. The first pass of this
    // spec waited for a repaint that never came ("the page never repainted its
    // canvas"), which is the same difference PG-35 is about from the other side —
    // here the artifact is ahead of the preview, there it is behind it.
    await page.getByLabel("Output Width").fill("300");
    await expect
      .poll(() => pngButton(page).isEnabled(), { message: "still exportable" })
      .toBe(true);
    const after = await fingerprintImage(
      page,
      (await downloadBytes(page, () => pngButton(page).click(), { extension: "png" }))
        .bytes,
    );
    expect(after.width, "the field renames the artifact's own width").toBe(300);
    expectPixelsChanged(before, after, "Output Width 1200 to 300");
  });

  test("the shape control cuts the corner it claims to cut", async ({ page }) => {
    test.setTimeout(150_000);
    const rendered = await openCropper(page);

    const rectangle = await fingerprintImage(
      page,
      (await downloadBytes(page, () => pngButton(page).click(), { extension: "png" }))
        .bytes,
    );
    expect(
      rectangle.transparentPixels,
      "a rectangle on an opaque background keeps every pixel opaque",
    ).toBe(0);

    // No canvas wait here, on purpose: an unmasked rectangle over an opaque
    // picture paints exactly the same pixels with the switch on, so this step's
    // proof is the checkbox's own state, which `clickCheckboxLabel` reads back.
    await clickCheckboxLabel(page, /Transparent background/);
    const transparentRectangle = await fingerprintImage(
      page,
      (await downloadBytes(page, () => pngButton(page).click(), { extension: "png" }))
        .bytes,
    );
    expect(
      transparentRectangle.transparentPixels,
      "an unmasked crop covers its own canvas, so the transparency switch has " +
        "nothing to leave bare yet",
    ).toBe(0);

    // "Crop Shape" is a CreatorSelect: its option list exists in the DOM while
    // closed but carries `pointer-events-none` (PG-25 / roadmap #166), so a click
    // aimed straight at the option never lands. The caption has no `htmlFor`, so
    // the trigger is reached through the label it sits under.
    await page.locator('label:text-is("Crop Shape") + button').click();
    await page.getByRole("button", { name: "Circle", exact: true }).last().click();
    await waitForNewRender(page, rendered, "the Circle mask repaints");
    const circle = await fingerprintImage(
      page,
      (await downloadBytes(page, () => pngButton(page).click(), { extension: "png" }))
        .bytes,
    );
    expectPixelsChanged(transparentRectangle, circle, "Rectangle to Circle");
    expect(circle.width, "the shape changes the mask, not the canvas").toBe(1200);
    expect(circle.height).toBe(1200);

    // A circle inscribed in a square leaves `1 - π/4` of the box uncovered —
    // 21.46% of 1,440,000 pixels. Antialiasing puts the measured value at 311,696
    // (21.6%), so the band is the geometry claim, not a magic number.
    const totalPixels = circle.width * circle.height;
    expect(
      circle.transparentPixels,
      `the corners a circle cannot cover are transparent (${circle.transparentPixels} of ${totalPixels})`,
    ).toBeGreaterThan(Math.floor(totalPixels * 0.2));
    expect(circle.transparentPixels).toBeLessThan(Math.ceil(totalPixels * 0.23));
  });
});
