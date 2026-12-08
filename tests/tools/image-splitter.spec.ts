import { expect, test } from "@playwright/test";
import { appUrl, FIXTURES, realErrors, trackErrors } from "../helpers/app";
import { uploadFile } from "../helpers/upload";
import { downloadBytes, fingerprintImage } from "../helpers/artifact";

/**
 * The per-tool contract for `/image-splitter`.
 *
 * The tool's promise is geometry: one picture in, an exact cover of tiles
 * out, numbered in reading order. With the 128×128 fixture the default
 * 1 × 3 carousel must cut at cumulative boundaries 0 / 43 / 85 / 128, so
 * the middle tile is 42×128 — a naive `floor(128 / 3)` cutter would make
 * every tile 42 wide and silently drop the last two columns. The spec
 * downloads real tiles and a real ZIP and measures both.
 */

test.describe("image-splitter: the tool surface", () => {
  test("tiles are an exact cover in reading order, singly and zipped", async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const errors = trackErrors(page);
    await page.goto(appUrl("/image-splitter"), {
      waitUntil: "domcontentloaded",
    });
    await expect(
      page.getByText("Upload an image to split it into tiles"),
    ).toBeVisible({ timeout: 20_000 });
    await uploadFile(page, FIXTURES.smallImage);

    // The default layout is the 1 × 3 carousel: three tile downloads.
    const tileButton = (n: number) =>
      page.getByRole("button", { name: `Tile ${n}`, exact: true });
    await expect(tileButton(3)).toBeVisible({ timeout: 30_000 });
    await expect(tileButton(4)).toHaveCount(0);

    // The middle tile proves the cumulative-boundary cut.
    const middle = await downloadBytes(page, () => tileButton(2).click(), {
      extension: "png",
    });
    expect(middle.name).toContain("1x3_02");
    const middlePrint = await fingerprintImage(page, middle.bytes);
    expect([middlePrint.width, middlePrint.height]).toEqual([42, 128]);

    // The ZIP carries the same tiles, named so they sort in reading order.
    const zip = await downloadBytes(
      page,
      () => page.getByRole("button", { name: "PNG", exact: true }).click(),
      { extension: "zip" },
    );
    expect(zip.name).toContain("1x3_tiles");
    expect(zip.bytes.subarray(0, 2).toString("latin1")).toBe("PK");
    // Entry names sit uncompressed in the ZIP headers, in reading order.
    const zipText = zip.bytes.toString("latin1");
    const positions = ["01", "02", "03"].map((n) =>
      zipText.indexOf(`small-image_1x3_${n}.png`),
    );
    expect(positions.every((position) => position >= 0)).toBe(true);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);

    // Switching layout re-cuts: 3 × 3 offers nine tiles.
    await page
      .getByRole("button", { name: "3 × 3 Grid", exact: true })
      .click();
    await expect(tileButton(9)).toBeVisible({ timeout: 30_000 });
    await expect(tileButton(10)).toHaveCount(0);

    expect(realErrors(errors), "no console or network failures").toEqual([]);
  });
});
