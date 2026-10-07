import { expect, test, type Page } from "@playwright/test";
import { appUrl, FIXTURES, realErrors, trackErrors } from "../helpers/app";
import { uploadFile } from "../helpers/upload";
import {
  downloadBytes,
  expectPixelsChanged,
  expectRepaintGate,
  fingerprintImage,
} from "../helpers/artifact";

/**
 * PG-31 — the per-tool contract for `/image-to-pixel`.
 *
 * Four specs visit this route (`format-matrix`, `shared-export-button`,
 * `per-format-export-flag`, `a11y-floor`) and none of them has ever opened the
 * exported bytes. The tool offers four artifacts from one render — a PNG, a
 * nearest-neighbour "Pixel PNG", an SVG of the blocks and a JSON of the grid — and
 * its own parameter is the output scale. Measured on the built app
 * (`.scratch/pg31-detail5.mjs`, `.scratch/pg31-export-probe.mjs`,
 * `.scratch/pg31-detail8.mjs`): a 128×128 upload renders a 64×64 grid named
 * `pixel_<epoch>.png`; the "16x" scale button makes it 128×128; "Pixel PNG" is a
 * different 64×64 picture from "PNG" at the same settings; the SVG opens with
 * `<?xml` and holds 64 `<rect>` elements for the 64 blocks; the JSON carries
 * `width`, `height`, `sourceWidth`, `sourceHeight`, `pixelSize`, `palette`,
 * `pixels`.
 *
 * The palette is deliberately not driven here: it is a CreatorSelect, and its
 * option list carries `pointer-events-none` until the panel is opened — roadmap
 * #166 (PG-25). Both `getByRole("button", { name: "GameBoy" })` attempts in the
 * PG-31 probes timed out on that, with the locator resolving first. The scale
 * buttons are plain buttons, so they are the parameter this spec can trust.
 */

const pngButton = (page: Page) =>
  page.getByRole("button", { name: "PNG", exact: true });

async function openPixel(page: Page): Promise<void> {
  await page.goto(appUrl("/image-to-pixel"), { waitUntil: "domcontentloaded" });
  await uploadFile(page, FIXTURES.smallImage);
  await expect(
    pngButton(page),
    "export enables once the pixel pass has an image",
  ).toBeEnabled({ timeout: 30_000 });
}

const exportButton = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });

async function exportArtifact(page: Page, name: string, extension: string) {
  const file = await downloadBytes(
    page,
    async () => {
      await exportButton(page, name).click();
    },
    { extension },
  );
  return file;
}

test.describe("image-to-pixel: the tool surface", () => {
  test("the output scale is the size of the file, not a caption", async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const errors = trackErrors(page);
    await openPixel(page);

    const first = await exportArtifact(page, "PNG", "png");
    expect(first.name, "a timestamped pixel file").toMatch(/^pixel_\d+\.png$/);
    const small = await fingerprintImage(page, first.bytes);
    expect(
      [small.width, small.height],
      "the default render of a 128×128 upload",
    ).toEqual([64, 64]);

    await page.getByRole("button", { name: "16x", exact: true }).click();
    await expect
      .poll(() => pngButton(page).isEnabled(), { message: "16x re-render" })
      .toBe(true);
    const large = await fingerprintImage(
      page,
      (await exportArtifact(page, "PNG", "png")).bytes,
    );
    expect(
      [large.width, large.height],
      "the scale button doubles the grid it is scaled against",
    ).toEqual([128, 128]);
    expectPixelsChanged(small, large, "default scale to 16x");

    expect(realErrors(errors), "no console or network failures").toEqual([]);
  });

  test("the four export buttons give four kinds of file, not one file four times", async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const errors = trackErrors(page);
    await openPixel(page);

    const png = await exportArtifact(page, "PNG", "png");
    const pngFingerprint = await fingerprintImage(page, png.bytes);

    const pixelPng = await exportArtifact(page, "Pixel PNG", "png");
    const pixelFingerprint = await fingerprintImage(page, pixelPng.bytes);
    expect(
      [pixelFingerprint.width, pixelFingerprint.height],
      "the pixel-art PNG is the same grid"
    ).toEqual([pngFingerprint.width, pngFingerprint.height]);
    expectPixelsChanged(pngFingerprint, pixelFingerprint, "PNG to Pixel PNG");

    const svg = await exportArtifact(page, "SVG", "svg");
    const svgText = svg.bytes.toString("utf8");
    expect(svgText, "an SVG document, not a raster in disguise").toMatch(
      /^<\?xml[\s\S]*<svg/,
    );
    expect(
      (svgText.match(/<rect/g) ?? []).length,
      "one rect per block of the 64×64 grid"
    ).toBe(64);

    const json = await exportArtifact(page, "JSON", "json");
    const grid = JSON.parse(json.bytes.toString("utf8")) as Record<string, unknown>;
    for (const key of [
      "width",
      "height",
      "sourceWidth",
      "sourceHeight",
      "pixelSize",
      "palette",
      "pixels",
    ]) {
      expect(grid, `the grid export describes ${key}`).toHaveProperty(key);
    }

    expect(realErrors(errors)).toEqual([]);
  });

  /**
   * PG-39 measured this route at **77–88 ms of open-but-stale**. All four buttons
   * gated on `hasPixelArt`, and `preview.pixelArt` during the 180 ms debounce is the
   * previous grid — so a PNG clicked in that window was last frame's pixels, named
   * for this frame's request. Contrast is the cheapest parameter that has to move
   * the raster: it is a `RangeField` (so it is nameable and driveable), it is in
   * `createPixelArt`'s argument list, and `applyContrast` (pixelConverter.ts:123)
   * only short-circuits at the default `1`. Dithering is a `PixelSelect`, which this
   * file already refuses to click for the same reason as the palette (#166/PG-25),
   * and "Show Grid" changes only the Pixel-PNG variant. The artifact pair below is
   * what turns the reopened gate into a claim rather than a wait.
   */
  test("the gate closes for the repaint, and the next PNG is the new grid", async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const errors = trackErrors(page);
    await openPixel(page);

    const button = exportButton(page, "PNG");
    const before = await fingerprintImage(
      page,
      (await downloadBytes(page, () => button.click(), { extension: "png" })).bytes,
    );

    await expectRepaintGate(
      button,
      () => page.getByLabel("Contrast", { exact: true }).press("End"),
      "/image-to-pixel contrast",
    );

    const after = await fingerprintImage(
      page,
      (await downloadBytes(page, () => button.click(), { extension: "png" })).bytes,
    );
    expectPixelsChanged(before, after, "the export after the gate reopened");

    expect(realErrors(errors)).toEqual([]);
  });
});
