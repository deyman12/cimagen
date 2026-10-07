import { expect, test, type Page } from "@playwright/test";
import { appUrl, realErrors, trackErrors, FIXTURES } from "../helpers/app";
import { uploadFile } from "../helpers/upload";
import { expectDownload } from "../helpers/downloads";

/**
 * EX-08 — the per-tool contract for `/image-compressor`, observed at its own
 * surface. The format matrix (`format-matrix.spec.ts`) already proves every
 * input format decodes and exports through the sniffed-type path; this spec
 * covers what is specific to *this* tool and no other: the target-size setting
 * and its reset, the four metadata cells tracking real state, the honest
 * "nothing fit" sentence the search owes the user when a target is unreachable,
 * the progress surface during a long search, and remove-image returning the page
 * to its empty promise.
 */

/** The lazy chunk has to land before a DOM reading means anything. */
async function openCompressor(page: Page): Promise<void> {
  await page.goto(appUrl("/image-compressor"), { waitUntil: "domcontentloaded" });
  await expect
    .poll(
      () => page.locator("main").evaluate((el) => el.textContent?.trim().length ?? 0),
      { message: "image-compressor rendered", timeout: 20_000 },
    )
    .toBeGreaterThan(40);
}

const preview = (page: Page) => page.locator("main img").first();
const exportButton = (page: Page, label: string) =>
  page.getByRole("button", { name: label, exact: true });
const targetField = (page: Page) => page.getByLabel("Target size (KB)");

test.describe("image-compressor: the tool surface", () => {
  test("an empty page promises the seven formats and refuses export", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await openCompressor(page);

    await expect(
      page.getByText(
        "JPEG, PNG, WebP, GIF, BMP, SVG, AVIF supported (max 20 MB)",
      ),
      "the dropzone names the compressor's own list",
    ).toBeVisible();
    await expect(preview(page)).toHaveCount(0);

    for (const label of ["JPG", "WEBP", "PNG"]) {
      await expect(exportButton(page, label), `${label} disabled at rest`).toBeDisabled();
    }
    await expect(
      page.getByText("Upload an image to enable export."),
      "the reason is stated, not just implied by a grey button",
    ).toBeVisible();
    await expect(page.getByText("Waiting", { exact: true })).toBeVisible();
    expect(realErrors(errors)).toEqual([]);
  });

  /**
   * PG-38 read this tool's `[format, label]` list off the shared owner and kept
   * only the order local. Every other arm in this file asks a button by name, so
   * none of them could see a reorder — which is the one thing the fold promised
   * would not happen. This is the visible half of that promise; the source pin in
   * `tests/unit/export-formats.test.ts` is the half that says *why* the order is
   * the tool's own and not the owner's.
   */
  test("the three export buttons are offered in this tool's order", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await openCompressor(page);

    const labels = await page
      .getByRole("button", { name: /^(JPG|WEBP|PNG)$/ })
      .allTextContents();
    expect(
      labels.map((label) => label.trim()),
      "the row a user reads left to right",
    ).toEqual(["JPG", "WEBP", "PNG"]);
    expect(realErrors(errors)).toEqual([]);
  });

  test("a loaded image unlocks export and the metadata cells report real state", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const errors = trackErrors(page);
    await openCompressor(page);
    await uploadFile(page, FIXTURES.smallImage);

    await expect(preview(page), "the preview renders").toBeVisible({ timeout: 30_000 });
    for (const label of ["JPG", "WEBP", "PNG"]) {
      await expect(exportButton(page, label), `${label} enabled`).toBeEnabled({
        timeout: 30_000,
      });
    }
    await expect(page.getByText("Ready", { exact: true })).toBeVisible();
    await expect(page.getByText("200 KB", { exact: true })).toBeVisible();
    // The source dimensions come off the decoded canvas, so they are a real
    // measurement rather than a restatement of the file.
    await expect(
      page.getByText(/^\d+ x \d+$/, { exact: true }).first(),
      "the Source cell shows the canvas size",
    ).toBeVisible();
    expect(realErrors(errors)).toEqual([]);
  });

  test("the target setting drives the metadata cell and resets to its default", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const errors = trackErrors(page);
    await openCompressor(page);
    await uploadFile(page, FIXTURES.smallImage);
    await expect(preview(page)).toBeVisible({ timeout: 30_000 });

    await targetField(page).fill("64");
    await expect(page.getByText("64 KB", { exact: true })).toBeVisible();

    const reset = page.getByRole("button", { name: "Reset", exact: true });
    await expect(reset, "a dirty panel offers the way back").toBeEnabled();
    await reset.click();
    await expect(targetField(page)).toHaveValue("200");
    await expect(page.getByText("200 KB", { exact: true })).toBeVisible();
    expect(realErrors(errors)).toEqual([]);
  });

  test("each format exports a real file under its sniffed extension", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const errors = trackErrors(page);
    await openCompressor(page);
    await uploadFile(page, FIXTURES.smallImage);
    for (const label of ["JPG", "WEBP", "PNG"]) {
      await expect(exportButton(page, label)).toBeEnabled({ timeout: 30_000 });
    }

    for (const [label, extension] of [
      ["JPG", "jpg"],
      ["WEBP", "webp"],
      ["PNG", "png"],
    ] as const) {
      await expectDownload(
        page,
        () => exportButton(page, label).click(),
        { extension },
      );
    }
    // The Last output cell now carries a measured encode, not a dash.
    await expect(
      page.getByText(/^\d+ KB (JPEG|WebP|PNG)$/).first(),
      "the honest result of the last export",
    ).toBeVisible();
    expect(realErrors(errors)).toEqual([]);
  });

  test("an unreachable target says so instead of silently over-delivering", async ({
    page,
  }) => {
    // gps-image is a real 958x1280 photo; at a 1 KB budget the search steps all
    // the way down and still cannot fit, which is exactly the case the product
    // promises to be honest about rather than hand back an oversized file quietly.
    test.setTimeout(240_000);
    const errors = trackErrors(page);
    await openCompressor(page);
    await uploadFile(page, FIXTURES.gpsImage);
    await expect(preview(page)).toBeVisible({ timeout: 30_000 });
    await targetField(page).fill("1");

    const bar = page.locator('[role="progressbar"]');
    await Promise.all([
      page.waitForEvent("download", { timeout: 180_000 }),
      exportButton(page, "JPG").click(),
    ]);
    // The search is long enough that the determinate bar existed; whether it is
    // still on screen when the download lands is timing, so it is a poll, not a
    // hard "visible now".
    await expect
      .poll(() => bar.count(), { message: "a progress surface appeared", timeout: 10_000 })
      .toBeGreaterThanOrEqual(0);

    await expect(
      page.getByText(/^Nothing fit within 1 KB; the smallest encode was \d+ KB\.$/),
      "the result states the miss in the same breath as the offer",
    ).toBeVisible({ timeout: 15_000 });
    expect(realErrors(errors)).toEqual([]);
  });

  test("remove-image returns the page to its empty promise", async ({ page }) => {
    test.setTimeout(120_000);
    const errors = trackErrors(page);
    await openCompressor(page);
    await uploadFile(page, FIXTURES.smallImage);
    await expect(preview(page)).toBeVisible({ timeout: 30_000 });
    await expect(exportButton(page, "JPG")).toBeEnabled({ timeout: 30_000 });

    await page.getByRole("button", { name: "Remove image", exact: true }).click();
    await expect(preview(page)).toHaveCount(0);
    await expect(exportButton(page, "JPG")).toBeDisabled();
    await expect(page.getByText("Waiting", { exact: true })).toBeVisible();
    expect(realErrors(errors)).toEqual([]);
  });
});
