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
 * PG-31 — the per-tool contract for `/wasted-creator`.
 *
 * `shared-export-card`, `paste-image` and `export-formats` all count this route's
 * controls; nobody opened the grayscale-and-red picture the tool exists to make.
 * Measured on the built app (`.scratch/pg31-export-probe.mjs`,
 * `.scratch/pg31-detail4.mjs`, `.scratch/pg31-detail6.mjs`): the export is always
 * 1000 px wide and follows the upload's aspect — 1000×1000 for the square fixture,
 * 1000×673 for 840×566 — the file is named after the image
 * (`wasted_small-image.png`), and the picture is mostly greyscale with the red of
 * the WASTED lettering in it (36,830 red pixels on the square).
 *
 * The render is debounced 200 ms behind the upload while the export button enables
 * as soon as the image is in state, so clicking the instant it lights up can hand
 * back an untouched 300×150 canvas. That race is roadmap PG-35, measured three
 * times over in `.scratch/pg31-detail5.mjs` (1 of 3 first clicks produced the empty
 * artifact) and now known to be the whole creator family, not this tool. The specs
 * below therefore wait on the canvas finishing its repaint — the signal a user
 * watching the preview actually has — instead of clicking a button that is enabled
 * but not yet honest.
 */

const pngButton = (page: Page) =>
  page.getByRole("button", { name: "PNG", exact: true });

/**
 * The preview canvas's own width: 300 until the render pass claims it, then the
 * export's. Kept as a named probe because it is the page's own statement of what
 * the tool promises — 1000 px wide, whatever the upload was.
 *
 * A cast, because Playwright types a `canvas` selector as `HTMLElement |
 * SVGElement` and the page has no SVG at this point.
 */
const previewCanvasWidth = (page: Page): Promise<number> =>
  page
    .locator("main canvas")
    .first()
    .evaluate((element) => (element as HTMLCanvasElement).width);

async function openWasted(page: Page, fixture: string): Promise<string> {
  await page.goto(appUrl("/wasted-creator"), { waitUntil: "domcontentloaded" });
  await expect(
    page.getByText("Upload an image to see preview"),
    "the empty page promises the preview it cannot yet make",
  ).toBeVisible({ timeout: 20_000 });
  return uploadWasted(page, fixture, await canvasSignature(page));
}

/**
 * New image in, and the canvas signature it settled on.
 *
 * The width alone cannot be the settle signal for a *replacement* upload: the frame
 * is 1000 px wide before and after, so a poll on `previewCanvasWidth` reports
 * success while the picture is still the previous one — measured on the first PG-31
 * run, where the 840×566 upload exported 1000×1000 with the square's pixels. The
 * whole-canvas signature sees the height and the content, which is what a user
 * watching the preview sees (PG-35).
 */
async function uploadWasted(
  page: Page,
  fixture: string,
  previous: string,
): Promise<string> {
  await uploadFile(page, fixture);
  await expect(
    pngButton(page),
    "export enables once an image is loaded",
  ).toBeEnabled({ timeout: 30_000 });
  const rendered = await waitForNewRender(page, previous, "the upload is wasted");
  await expect
    .poll(() => previewCanvasWidth(page), {
      message: "the wasted frame is the tool's own 1000 px width",
      timeout: 30_000,
    })
    .toBe(1000);
  return rendered;
}

async function exportWasted(page: Page) {
  const file = await downloadBytes(page, () => pngButton(page).click(), {
    extension: "png",
  });
  const fingerprint: ArtifactFingerprint = await fingerprintImage(page, file.bytes);
  return { name: file.name, fingerprint };
}

test.describe("wasted-creator: the tool surface", () => {
  test("the export is the rendered picture, never the blank canvas", async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const errors = trackErrors(page);
    await openWasted(page, FIXTURES.smallImage);

    const shot = await exportWasted(page);
    expect(shot.name, "the file is named after the upload").toBe(
      "wasted_small-image.png",
    );
    expect(
      [shot.fingerprint.width, shot.fingerprint.height],
      "a square upload is a square 1000 px wasted frame"
    ).toEqual([1000, 1000]);
    expect(
      shot.fingerprint.transparentPixels,
      "the artifact is a finished picture, not an untouched canvas"
    ).toBe(0);
    expect(
      shot.fingerprint.greyPixels / (shot.fingerprint.width * shot.fingerprint.height),
      "and the effect is the greyscale wash the tool is named for",
    ).toBeGreaterThan(0.9);

    expect(realErrors(errors), "no console or network failures").toEqual([]);
  });

  test("the frame follows the upload's shape and repaints when the upload changes", async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const errors = trackErrors(page);
    const squareRender = await openWasted(page, FIXTURES.smallImage);
    const square = await exportWasted(page);

    await uploadWasted(page, FIXTURES.textImage, squareRender);
    const wide = await exportWasted(page);
    expect(wide.name, "the second upload renames the artifact").toBe(
      "wasted_text-image.png",
    );
    expect(wide.fingerprint.width, "the width stays the tool's own 1000 px").toBe(
      1000,
    );
    expect(
      wide.fingerprint.height,
      "the height follows the 840×566 upload"
    ).toBe(673);
    expectPixelsChanged(square.fingerprint, wide.fingerprint, "the square for the wide upload");

    expect(realErrors(errors)).toEqual([]);
  });
});
