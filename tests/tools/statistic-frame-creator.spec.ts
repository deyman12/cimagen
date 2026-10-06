import { expect, test, type Page } from "@playwright/test";
import { appUrl, FIXTURES, realErrors, trackErrors } from "../helpers/app";
import { uploadFile } from "../helpers/upload";
import {
  canvasSignature,
  downloadBytes,
  expectPixelsChanged,
  fingerprintImage,
  waitForNewRender,
  type ArtifactFingerprint,
} from "../helpers/artifact";

/**
 * PG-31 — the per-tool contract for `/statistic-frame-creator`.
 *
 * The route appears in `shared-export-card`, `export-formats` and the history
 * specs; none of them asked whether the statistic you type is in the picture you
 * download. Measured on the built app (`.scratch/pg31-detail-probe.mjs`,
 * `.scratch/pg31-detail7.mjs`): an 840×566 upload exports
 * `statistic-frame-text-image.png` at 840×566 — the frame is drawn *into* the
 * upload's own canvas — and replacing the top line changes the exported pixels
 * (`5cce5127` → `c9a5eaf`).
 *
 * The same probe found the tool's real limit, and it is not asserted here as a
 * passing expectation: on an input 128 px tall the export is byte-identical
 * whatever you type (`c8ca5db0` before and after), because the renderer writes the
 * statistic block at `height − blockHeight − 50` with a fixed 108 px font, so the
 * glyphs land above the canvas. A generated-square sweep
 * (`.scratch/pg31-detail7.mjs`: 128 ✗, 250 ✓, 300 ✓, 340 ✓, 400 ✓, 566 ✓) puts the
 * break between 128 and 250. Roadmap PG-34 owns that defect; this spec pins the
 * behaviour on an input where the tool works, so a future fix has something to
 * compare against.
 */

const pngButton = (page: Page) =>
  page.getByRole("button", { name: "PNG", exact: true });

/** The card's two captions ("Top Text", "Bottom Text") are unattached `<label>`s. */
const topTextField = (page: Page) => page.locator('main input[type="text"]').nth(0);
const bottomTextField = (page: Page) => page.locator('main input[type="text"]').nth(1);

async function openFrame(page: Page): Promise<string> {
  await page.goto(appUrl("/statistic-frame-creator"), { waitUntil: "domcontentloaded" });
  const atRest = await canvasSignature(page);
  await uploadFile(page, FIXTURES.textImage);
  await expect(
    pngButton(page),
    "export enables once the frame has its background",
  ).toBeEnabled({ timeout: 30_000 });
  // The renderer is debounced and the button enables before the pass has run. The
  // first draft of this spec covered that with `waitForTimeout(2_600)`, which only
  // settled the *upload* — the two text changes below stayed in the race, and on
  // the first PG-31 run both exported the untyped frame (checksum `5cce5127`).
  // Waiting on the canvas is what actually closes the window, and it is PG-35.
  return waitForNewRender(page, atRest, "the upload is framed");
}

async function exportFrame(page: Page) {
  await expect
    .poll(() => pngButton(page).isEnabled(), { message: "still exportable" })
    .toBe(true);
  const file = await downloadBytes(page, () => pngButton(page).click(), {
    extension: "png",
  });
  const fingerprint: ArtifactFingerprint = await fingerprintImage(page, file.bytes);
  return { name: file.name, fingerprint };
}

test.describe("statistic-frame-creator: the tool surface", () => {
  test("the frame is the upload's own canvas, and the statistic is written on it", async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const errors = trackErrors(page);
    const rendered = await openFrame(page);

    const defaults = await exportFrame(page);
    expect(defaults.name, "the file is named after the image, not the statistic").toBe(
      "statistic-frame-text-image.png",
    );
    expect(
      [defaults.fingerprint.width, defaults.fingerprint.height],
      "the export keeps the uploaded 840×566 shape"
    ).toEqual([840, 566]);

    await topTextField(page).fill("ONE FRAMES");
    await waitForNewRender(page, rendered, "the top line is written into the frame");
    const typed = await exportFrame(page);
    expect(
      [typed.fingerprint.width, typed.fingerprint.height],
      "and typing does not resize it"
    ).toEqual([840, 566]);
    expectPixelsChanged(
      defaults.fingerprint,
      typed.fingerprint,
      "the default top line to ONE FRAMES",
    );

    expect(realErrors(errors), "no console or network failures").toEqual([]);
  });

  test("the bottom line is its own control", async ({ page }) => {
    test.setTimeout(150_000);
    const errors = trackErrors(page);
    const rendered = await openFrame(page);

    const before = await exportFrame(page);
    await bottomTextField(page).fill("RECORDED TODAY");
    await waitForNewRender(page, rendered, "the bottom line is written into the frame");
    const after = await exportFrame(page);
    expectPixelsChanged(
      before.fingerprint,
      after.fingerprint,
      "the default bottom line to RECORDED TODAY",
    );

    expect(realErrors(errors)).toEqual([]);
  });
});
