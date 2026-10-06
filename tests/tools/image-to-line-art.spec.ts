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
  type ArtifactFingerprint,
} from "../helpers/artifact";

/**
 * PG-31 — the per-tool contract for `/image-to-line-art`.
 *
 * `format-matrix` feeds this route files to prove the decoder, `reset-defaults`
 * counts its buttons, `shared-export-card` counts its box. The edge-drawing itself
 * was never asserted: that a line-art export is a *drawing of the upload*, at the
 * size the tool claims, and that the switch labelled "Invert mode" inverts it.
 *
 * Measured on the built app (`.scratch/pg31-export-probe.mjs`,
 * `.scratch/pg31-detail2.mjs`): a 128×128 upload exports 256×256 and an 840×566
 * upload exports 1680×1132 — twice the input both times, which is the tool's
 * default 2× scale; the file is `line_art_<epoch>.png`; and the invert control
 * repaints at identical dimensions (checksum `62f23255` → `511b74c5`).
 *
 * Two surfaces worth their comments. The at-rest promise here is the shared
 * dropzone's own title (`fileValidation.ts:127`, "Click to upload or drag and
 * drop"), not the "Upload an image to see preview" sentence `DuotonePreviewCard`
 * writes for itself — the first draft of this spec borrowed duotone's words and
 * found nothing. And "Invert mode" is a `CreatorCheckbox`: its input is `sr-only`
 * under a wrapping label that intercepts pointer events, so the click has to land
 * on the card.
 */

const pngButton = (page: Page) =>
  page.getByRole("button", { name: "PNG", exact: true });

async function openLineArt(page: Page, fixture: string): Promise<string> {
  await page.goto(appUrl("/image-to-line-art"), { waitUntil: "domcontentloaded" });
  await expect(
    page.getByText("Click to upload or drag and drop"),
    "the empty page is a dropzone that says how to use it",
  ).toBeVisible({ timeout: 20_000 });
  const atRest = await canvasSignature(page);
  await uploadFile(page, fixture);
  await expect(
    pngButton(page),
    "export enables once the edge pass has an image",
  ).toBeEnabled({ timeout: 30_000 });
  return waitForNewRender(page, atRest, "the upload is drawn");
}

/** The export of whatever the canvas currently holds — callers wait first. */
async function exportPng(page: Page): Promise<ArtifactFingerprint> {
  const file = await downloadBytes(page, () => pngButton(page).click(), {
    extension: "png",
  });
  expect(file.name, "a timestamped line_art file").toMatch(/^line_art_\d+\.png$/);
  return fingerprintImage(page, file.bytes);
}

test.describe("image-to-line-art: the tool surface", () => {
  test("the drawing is twice the upload, whatever the upload was", async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const errors = trackErrors(page);
    const smallRender = await openLineArt(page, FIXTURES.smallImage);
    const small = await exportPng(page);
    expect(
      [small.width, small.height],
      "a 128×128 source becomes a 256×256 drawing",
    ).toEqual([256, 256]);

    await uploadFile(page, FIXTURES.textImage);
    await waitForNewRender(page, smallRender, "the second upload is redrawn");
    await expect
      .poll(() => pngButton(page).isEnabled(), { message: "still exportable" })
      .toBe(true);
    const large = await exportPng(page);
    expect(
      [large.width, large.height],
      "the same 2× promise on an 840×566 source",
    ).toEqual([1680, 1132]);

    expect(realErrors(errors), "no console or network failures").toEqual([]);
  });

  test("invert mode swaps foreground and background without moving the frame", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const errors = trackErrors(page);
    const normalRender = await openLineArt(page, FIXTURES.smallImage);
    const normal = await exportPng(page);

    await clickCheckboxLabel(page, /Invert mode/);
    await waitForNewRender(page, normalRender, "invert mode repaints");
    const inverted = await exportPng(page);

    expect(
      [inverted.width, inverted.height],
      "inverting is a colour decision, not a resize",
    ).toEqual([normal.width, normal.height]);
    expectPixelsChanged(normal, inverted, "Invert mode off to on");

    expect(realErrors(errors)).toEqual([]);
  });
});
