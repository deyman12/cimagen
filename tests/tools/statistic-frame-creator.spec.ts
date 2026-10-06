import { expect, test, type Page } from "@playwright/test";
import { appUrl, FIXTURES, realErrors, trackErrors } from "../helpers/app";
import { uploadFile } from "../helpers/upload";
import {
  downloadBytes,
  expectPixelsChanged,
  expectRepaintGate,
  fingerprintImage,
  paintedBounds,
  type ArtifactFingerprint,
  type PaintedBounds,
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
 * The same probe found the tool's real limit and roadmap PG-34 fixed it. The
 * renderer drew a fixed 108 px block at `height − blockHeight − 50`, so on a short
 * image the statistic left the canvas: on a 128 px input the top line was gone
 * entirely and the export was byte-identical whatever you typed (`c8ca5db0`), and a
 * generated-square sweep put the break between 128 ✗ and 250 ✓. Measuring the fix
 * showed the *other* axis was failing too and had been all along — the default
 * bottom line, "SUCCESSFULLY UPLOADED!", is 1030 px wide with letter spacing, so on
 * this very 840 px baseline it was cut at both edges (`x 0..832` of the ink). The
 * frame now scales down to fit the image instead of overflowing it, never up, so a
 * tall enough input still gets the 108 px design byte for byte.
 */

const pngButton = (page: Page) =>
  page.getByRole("button", { name: "PNG", exact: true });

/** The card's two captions ("Top Text", "Bottom Text") are unattached `<label>`s. */
const topTextField = (page: Page) => page.locator('main input[type="text"]').nth(0);
const bottomTextField = (page: Page) => page.locator('main input[type="text"]').nth(1);

/**
 * The containment claim PG-34 is about: the paint reaches the image and stops short
 * of it. A pixel in the outermost row or column means the block was cut — which is
 * exactly how the statistic used to vanish, and a checksum alone cannot tell a
 * clipped drawing from a correct one.
 */
function expectPaintedInside(region: PaintedBounds, what: string): void {
  expect(region.count, `${what}: nothing was painted at all`).toBeGreaterThan(0);
  expect(region.minX, `${what}: the frame is cut off at the left edge`).toBeGreaterThan(0);
  expect(region.minY, `${what}: the frame is cut off at the top edge`).toBeGreaterThan(0);
  expect(
    region.maxX,
    `${what}: the frame is cut off at the right edge (${region.width} wide)`,
  ).toBeLessThan(region.width - 1);
  expect(
    region.maxY,
    `${what}: the frame is cut off at the bottom edge (${region.height} tall)`,
  ).toBeLessThan(region.height - 1);
}

async function openFrame(page: Page, fixture = FIXTURES.textImage): Promise<void> {
  await page.goto(appUrl("/statistic-frame-creator"), { waitUntil: "domcontentloaded" });
  await uploadFile(page, fixture);
  await expect(
    pngButton(page),
    "export enables once the frame has its background",
  ).toBeEnabled({ timeout: 30_000 });
  // PG-35 put the debounced render behind this button: it goes dark the moment the
  // input changes and lights up only when the frame that will be downloaded has been
  // painted. So the button is the settle signal here, and `expectRepaintGate` below
  // is what proves the artifact is fresh rather than merely eventual.
}

async function exportFrame(page: Page) {
  await expect
    .poll(() => pngButton(page).isEnabled(), { message: "still exportable" })
    .toBe(true);
  const file = await downloadBytes(page, () => pngButton(page).click(), {
    extension: "png",
  });
  const fingerprint: ArtifactFingerprint = await fingerprintImage(page, file.bytes);
  return { bytes: file.bytes, name: file.name, fingerprint };
}

test.describe("statistic-frame-creator: the tool surface", () => {
  test("the frame is the upload's own canvas, and the statistic is written on it", async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const errors = trackErrors(page);
    await openFrame(page);

    const defaults = await exportFrame(page);
    expect(defaults.name, "the file is named after the image, not the statistic").toBe(
      "statistic-frame-text-image.png",
    );
    expect(
      [defaults.fingerprint.width, defaults.fingerprint.height],
      "the export keeps the uploaded 840×566 shape"
    ).toEqual([840, 566]);

    await expectRepaintGate(
      pngButton(page),
      () => topTextField(page).fill("ONE FRAMES"),
      "the top line is written into the frame",
    );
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
    await openFrame(page);

    const before = await exportFrame(page);
    await expectRepaintGate(
      pngButton(page),
      () => bottomTextField(page).fill("RECORDED TODAY"),
      "the bottom line is written into the frame",
    );
    const after = await exportFrame(page);
    expectPixelsChanged(
      before.fingerprint,
      after.fingerprint,
      "the default bottom line to RECORDED TODAY",
    );

    expect(realErrors(errors)).toEqual([]);
  });

  test("a 128 px input keeps the whole statistic inside the picture (PG-34)", async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const errors = trackErrors(page);
    await openFrame(page, FIXTURES.smallImage);

    const defaults = await exportFrame(page);
    expect(
      [defaults.fingerprint.width, defaults.fingerprint.height],
      "the frame is still the upload's own canvas"
    ).toEqual([128, 128]);
    // `small-image.png` has no pixel whose three channels all sit above 128, so
    // everything this decode finds brighter than that is paint the tool put there.
    const region = await paintedBounds(page, defaults.bytes);
    expect(region, "the default statistic is on the image").not.toBeNull();
    expectPaintedInside(region!, "the default statistic");

    await expectRepaintGate(
      pngButton(page),
      () => topTextField(page).fill("999 DAYS"),
      "the top line of a short frame",
    );
    const typed = await exportFrame(page);
    // The reported failure was a file that did not answer to the keyboard at all:
    // byte-identical `c8ca5db0` before and after the edit on a 128 px input.
    expectPixelsChanged(
      defaults.fingerprint,
      typed.fingerprint,
      "the top line of a 128 px frame",
    );
    const typedRegion = await paintedBounds(page, typed.bytes);
    expect(typedRegion, "the retyped statistic is on the image").not.toBeNull();
    expectPaintedInside(typedRegion!, "the retyped statistic");

    expect(realErrors(errors), "no console or network failures").toEqual([]);
  });
});
