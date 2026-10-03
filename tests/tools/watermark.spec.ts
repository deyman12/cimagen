import { expect, test, type Locator, type Page } from "@playwright/test";
import fs from "node:fs";
import JSZip from "jszip";
import { appUrl, realErrors, trackErrors, FIXTURES } from "../helpers/app";
import { expectDownload } from "../helpers/downloads";

// C1 — watermark-tool functional regression gate (prerequisite for B1).
// The renderer matrix is: plain text / tiled text / image layer, plus the
// template branch (stamp-* / social-* / pattern-watermark drawers).
// Proof strategy: export PNGs and diff them against a zero-layer baseline of
// the same base image — a watermark flow that silently produces the
// un-watermarked artifact fails. The preview canvas deliberately hides the
// *selected* layer (interactive overlay path), so preview pixels are not a
// trustworthy ink signal; artifacts are. Structural assertions only — no
// image-diff infrastructure, no golden files.

function baseInput(page: Page) {
  return page.locator('input[type="file"][multiple]');
}

function watermarkCanvas(page: Page) {
  return page.locator("canvas").nth(1);
}

async function gotoWatermark(page: Page): Promise<void> {
  await page.goto(appUrl("/watermark-tool"));
  await expect(
    page.getByText("Image Watermark Tool", { exact: true }),
  ).toBeVisible();
}

async function uploadBase(page: Page, files: string | string[]): Promise<void> {
  await baseInput(page).setInputFiles(files);
}

/** Wait for the render/export round-trips to settle (spinner gone, canvas up). */
async function waitForPreviewRendered(page: Page): Promise<void> {
  await expect(page.locator(".animate-spin")).toHaveCount(0, {
    timeout: 30_000,
  });
  await expect(watermarkCanvas(page)).toBeVisible();
}

async function downloadExportPng(page: Page): Promise<Buffer> {
  const download = await expectDownload(
    page,
    () =>
      page.getByRole("button", { name: "Export", exact: true }).click(),
    { extension: "png" },
  );
  return fs.readFileSync((await download.path())!);
}

async function deleteAllLayers(page: Page): Promise<void> {
  const list = page
    .locator("div.space-y-2.max-h-52")
    .or(page.locator("div.space-y-2").filter({ hasText: "Layers" }))
    .first();
  await expect(list).toBeAttached();
  let guard = 0;
  while (guard++ < 20) {
    const rows = list.locator('[role="button"]');
    const count = await rows.count();
    if (count === 0) return;
    await rows.first().locator("div > button:last-child").click();
  }
  throw new Error("deleteAllLayers: layer list did not empty");
}

function labeledInput(page: Page, label: string, type: "range" | "text" | "color") {
  const exact = new RegExp(`^\\s*${label}\\s*$`);
  const input = `input[type="${type}"]`;
  return page
    .locator("label")
    .filter({ hasText: exact })
    .locator(`xpath=..`)
    .locator(input)
    .last();
}

// Range batch C1 moved the image-layer drawer's three sliders onto the shared
// control, which replaces the nesting (input inside label) with `htmlFor` plus
// an `id` and adds a value readout. These read the migrated shape by accessible
// name — `labeledInput` above walks DOM structure and is exactly the locator a
// migration can satisfy while pointing at the wrong control, because a wrapping
// label makes its grid siblings reachable from the parent.
function sliderFor(page: Page, name: string): Locator {
  return page.getByRole("slider", { name, exact: true });
}

function readoutOf(page: Page, name: string): Locator {
  return sliderFor(page, name).locator("xpath=preceding-sibling::div/span");
}

/**
 * Decode both PNGs in the page and count pixels that differ materially.
 * A blank watermark layer against the identical base renders byte-identical
 * output, so diffPixels === 0 is a provably silent failure, not noise.
 */
async function diffPixels(page: Page, a: Buffer, b: Buffer): Promise<number> {
  return page.evaluate(async ({ aB64, bB64 }) => {
      const decode = async (b64: string) => {
        const bin = atob(b64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i) & 0xff;
        const bitmap = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
        const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
        const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
        ctx.drawImage(bitmap, 0, 0);
        bitmap.close();
        return {
          w: canvas.width,
          h: canvas.height,
          data: ctx.getImageData(0, 0, canvas.width, canvas.height).data,
        };
      };
      const A = await decode(aB64);
      const B = await decode(bB64);
      if (A.w !== B.w || A.h !== B.h) return Number.MAX_SAFE_INTEGER;
      let diffs = 0;
      for (let i = 0; i < A.data.length; i += 4) {
        const dr = Math.abs(A.data[i]! - B.data[i]!);
        const dg = Math.abs(A.data[i + 1]! - B.data[i + 1]!);
        const db = Math.abs(A.data[i + 2]! - B.data[i + 2]!);
        if (Math.max(dr, dg, db) > 24) diffs += 1;
      }
      return diffs;
    },
    { aB64: a.toString("base64"), bB64: b.toString("base64") },
  );
}

/** Count pixels matching a saturated red-ish signature (stamp/text inks). */
async function countRedInk(page: Page, png: Buffer): Promise<number> {
  return page.evaluate(
    async (b64) => {
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i) & 0xff;
      const bitmap = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
      ctx.drawImage(bitmap, 0, 0);
      bitmap.close();
      const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
      let red = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i]! > 170 && data[i + 1]! < 110 && data[i + 2]! < 110) red += 1;
      }
      return red;
    },
    png.toString("base64"),
  );
}

function pngDims(bytes: Buffer): { width: number; height: number } {
  const head = bytes.subarray(0, 24);
  return { width: head.readUInt32BE(16), height: head.readUInt32BE(20) };
}

async function readZip(filePath: string): Promise<Map<string, Buffer>> {
  const zip = await JSZip.loadAsync(fs.readFileSync(filePath));
  const entries = new Map<string, Buffer>();
  for (const [name, entry] of Object.entries(zip.files)) {
    if (entry.dir) continue;
    entries.set(name, await entry.async("nodebuffer"));
  }
  return entries;
}

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
// A 42px+ glyph or a stamp ring always covers far more than this on a
// 128x128 canvas; a silent no-op covers exactly zero.
const MIN_DIFF_PIXELS = 250;

function layerRow(page: Page, name: string): Locator {
  return page.getByRole("button", { name, exact: true });
}

function templateButton(page: Page, label: string): Locator {
  // gallery buttons are labelled "label" + type text, so match partially
  return page.getByRole("button", { name: label }).first();
}

test.describe("watermark tool", () => {
  test.describe.configure({ timeout: 120_000 });

  test("empty state: no preview, dropzone copy, exports disabled", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await gotoWatermark(page);

    await expect(
      page.getByText("Upload one or many base images to start editing"),
    ).toBeVisible();
    await expect(
      page.getByText(
        "Upload a base image to enable watermark templates, layer controls, and editing tools.",
      ),
    ).toBeVisible();
    await expect(page.locator("canvas")).toHaveCount(0);

    await expect(
      page.getByRole("button", { name: "Export", exact: true }),
    ).toBeDisabled();
    await expect(
      page.getByRole("button", { name: "Export Image", exact: true }),
    ).toBeDisabled();
    await expect(page.getByRole("button", { name: "Export ZIP" })).toBeDisabled();

    expect(realErrors(errors)).toEqual([]);
  });

  test("invalid file: error shown, preview stays empty, no download path", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await gotoWatermark(page);

    await uploadBase(page, FIXTURES.invalidText);
    await expect(
      page.getByText("Please select a valid image file (PNG, JPG, or WEBP)."),
    ).toBeVisible();
    await expect(page.locator("canvas")).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Export", exact: true }),
    ).toBeDisabled();
    await expect(
      page.getByText("Upload one or many base images to start editing"),
    ).toBeVisible();

    expect(realErrors(errors)).toEqual([]);
  });

  test("valid upload activates preview canvas and layer panel", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await gotoWatermark(page);

    await uploadBase(page, FIXTURES.smallImage);
    await waitForPreviewRendered(page);

    await expect(
      page.getByText("Upload one or many base images to start editing"),
    ).toHaveCount(0);
    await expect(
      page.getByText("small-image.png", { exact: true }).first(),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Export", exact: true }),
    ).toBeEnabled();
    // default layer is the "CONFIDENTIAL" text layer
    await expect(layerRow(page, "CONFIDENTIAL")).toBeVisible();

    expect(realErrors(errors)).toEqual([]);
  });

  test("text mode: single PNG export differs from baseline at source resolution", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await gotoWatermark(page);
    await uploadBase(page, FIXTURES.smallImage);
    await waitForPreviewRendered(page);

    await deleteAllLayers(page);
    const baseline = await downloadExportPng(page);

    await templateButton(page, "Text Layer").click();
    await waitForPreviewRendered(page);
    const marked = await downloadExportPng(page);

    expect(
      await diffPixels(page, baseline, marked),
      "watermark must change exported pixels",
    ).toBeGreaterThanOrEqual(MIN_DIFF_PIXELS);

    const name = pngDims(marked);
    expect(name).toEqual({ width: 128, height: 128 });
    expect(baseline.subarray(0, 4).equals(PNG_MAGIC), "PNG magic").toBe(true);

    await expect(
      page.getByRole("button", { name: "Export", exact: true }),
    ).toBeEnabled();
    expect(realErrors(errors)).toEqual([]);
  });

  test("batch upload: count text, strip, ZIP enabled", async ({ page }) => {
    const errors = trackErrors(page);
    await gotoWatermark(page);

    await uploadBase(page, [
      FIXTURES.smallImage,
      FIXTURES.textImage,
      FIXTURES.facePhoto,
    ]);
    await waitForPreviewRendered(page);

    await expect(page.getByText("3 uploaded images", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Export ZIP" })).toBeEnabled();
    await page.getByText("text-image.png", { exact: true }).first().click();
    await waitForPreviewRendered(page);
    await expect(
      page.getByText("text-image.png", { exact: true }).last(),
    ).toBeVisible();

    expect(realErrors(errors)).toEqual([]);
  });

  test("ZIP batch export: three real PNG entries at source dimensions", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await gotoWatermark(page);
    await uploadBase(page, [
      FIXTURES.smallImage,
      FIXTURES.textImage,
      FIXTURES.facePhoto,
    ]);
    await waitForPreviewRendered(page);

    const download = await expectDownload(
      page,
      () => page.getByRole("button", { name: "Export ZIP" }).click(),
      { extension: "zip" },
    );
    expect(download.suggestedFilename()).toMatch(/^watermark_\d+\.zip$/);
    const entries = await readZip((await download.path())!);

    const expected: Record<string, { width: number; height: number }> = {
      "watermark_face-photo.png": { width: 896, height: 1200 },
      "watermark_small-image.png": { width: 128, height: 128 },
      "watermark_text-image.png": { width: 840, height: 566 },
    };
    expect([...entries.keys()].sort()).toEqual(Object.keys(expected));
    for (const [name, bytes] of entries) {
      expect(bytes.length, `${name} payload`).toBeGreaterThan(0);
      expect(bytes.subarray(0, 4).equals(PNG_MAGIC), `${name} PNG magic`).toBe(
        true,
      );
      expect(pngDims(bytes), `${name} dims`).toEqual(expected[name]!);
    }

    expect(realErrors(errors)).toEqual([]);
  });

  test("rename prefix flows into ZIP name and entry names", async ({ page }) => {
    const errors = trackErrors(page);
    await gotoWatermark(page);
    await uploadBase(page, [FIXTURES.smallImage, FIXTURES.textImage]);
    await waitForPreviewRendered(page);

    await labeledInput(page, "Rename Prefix", "text").fill("acme");
    const download = await expectDownload(
      page,
      () => page.getByRole("button", { name: "Export ZIP" }).click(),
      { extension: "zip" },
    );
    expect(download.suggestedFilename()).toMatch(/^acme_\d+\.zip$/);
    const names = [...(await readZip((await download.path())!)).keys()];
    expect(names).toEqual(["acme_small-image.png", "acme_text-image.png"]);

    expect(realErrors(errors)).toEqual([]);
  });

  test("tiled text mode marks the artifact and exports without stuck states", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await gotoWatermark(page);
    await uploadBase(page, FIXTURES.smallImage);
    await waitForPreviewRendered(page);

    await deleteAllLayers(page);
    const baseline = await downloadExportPng(page);

    await templateButton(page, "Text Layer").click();
    await page.getByText("Tiled watermark").click();
    await labeledInput(page, "Tile Spacing", "range").fill("48");
    await waitForPreviewRendered(page);
    const marked = await downloadExportPng(page);

    expect(
      await diffPixels(page, baseline, marked),
      "tiled watermark must change pixels",
    ).toBeGreaterThanOrEqual(MIN_DIFF_PIXELS);

    await expect(
      page.getByRole("button", { name: "Export", exact: true }),
    ).toBeEnabled();
    await expect(page.locator(".animate-spin")).toHaveCount(0);
    expect(realErrors(errors)).toEqual([]);
  });

  test("image layer mode marks the artifact; position x reaches the export", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await gotoWatermark(page);
    await uploadBase(page, FIXTURES.smallImage);
    await waitForPreviewRendered(page);

    await deleteAllLayers(page);
    const baseline = await downloadExportPng(page);

    const [chooser] = await Promise.all([
      page.waitForEvent("filechooser"),
      page.getByRole("button", { name: "Image Layer" }).click(),
    ]);
    await chooser.setFiles(FIXTURES.textImage);
    await expect(layerRow(page, "Image watermark")).toBeVisible();
    await waitForPreviewRendered(page);
    const marked = await downloadExportPng(page);
    expect(
      await diffPixels(page, baseline, marked),
      "image watermark must change pixels",
    ).toBeGreaterThanOrEqual(MIN_DIFF_PIXELS);

    await labeledInput(page, "Position X", "range").fill("0.2");
    await waitForPreviewRendered(page);
    const moved = await downloadExportPng(page);
    expect(
      await diffPixels(page, marked, moved),
      "position change must change pixels",
    ).toBeGreaterThanOrEqual(MIN_DIFF_PIXELS);

    expect(realErrors(errors)).toEqual([]);
  });

  test("image layer sliders: named, showing their value, and each one reaches the export", async ({
    page,
  }) => {
    // Range batch C1 (`reports/65`). These three were already named before the
    // migration, because the input sat inside its `<label>` and implicit
    // labelling worked — measured, `.scratch/probe-watermark-image-ranges.mjs`
    // reported `labels.length === 1` for all three. So the two claims this test
    // owns are: the association survives the swap to `htmlFor` + `id`, and the
    // value the drawer never displayed is now displayed and follows the control.
    // The bounds and the keyboard increment are the declared attributes, carried
    // over explicitly because all three declared a step.
    test.setTimeout(300_000);
    const errors = trackErrors(page);
    await gotoWatermark(page);
    await uploadBase(page, FIXTURES.smallImage);
    await waitForPreviewRendered(page);
    await deleteAllLayers(page);

    const [chooser] = await Promise.all([
      page.waitForEvent("filechooser"),
      page.getByRole("button", { name: "Image Layer" }).click(),
    ]);
    await chooser.setFiles(FIXTURES.textImage);
    await expect(layerRow(page, "Image watermark")).toBeVisible();
    await waitForPreviewRendered(page);

    for (const name of ["Scale", "Opacity", "Rotation"]) {
      await expect(
        sliderFor(page, name),
        `${name} is still named after the swap to htmlFor`,
      ).toHaveCount(1);
    }

    const scale = sliderFor(page, "Scale");
    await expect(readoutOf(page, "Scale")).toHaveText("1");
    await scale.fill("2");
    await expect(readoutOf(page, "Scale")).toHaveText("2");

    await scale.fill("1");
    await scale.press("ArrowRight");
    await expect(scale, "the declared step of 0.05 survives").toHaveValue("1.05");
    await scale.press("Home");
    await expect(scale).toHaveValue("0.2");
    await scale.press("End");
    await expect(scale).toHaveValue("3");

    // The part no unit arm can see: each of the three reaches the exported
    // artifact, which is the only surface where these values exist at all.
    const reachesArtifact: Array<[string, string, string]> = [
      ["Scale", "1", "2.5"],
      ["Opacity", "1", "0.2"],
      ["Rotation", "0", "45"],
    ];
    for (const [name, from, to] of reachesArtifact) {
      await sliderFor(page, name).fill(from);
      await waitForPreviewRendered(page);
      const base = await downloadExportPng(page);
      await sliderFor(page, name).fill(to);
      await waitForPreviewRendered(page);
      const moved = await downloadExportPng(page);
      expect(
        await diffPixels(page, base, moved),
        `${name} ${from} → ${to} must change the artifact`,
      ).toBeGreaterThanOrEqual(MIN_DIFF_PIXELS);
    }

    expect(realErrors(errors)).toEqual([]);
  });

  test("stamp template: red ink lands in the artifact, category controls appear", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await gotoWatermark(page);
    await uploadBase(page, FIXTURES.smallImage);
    await waitForPreviewRendered(page);

    await deleteAllLayers(page);
    const baseline = await downloadExportPng(page);
    expect(await countRedInk(page, baseline)).toBe(0);

    await templateButton(page, "Clean").click();
    await expect(layerRow(page, "Clean")).toBeVisible();
    await expect(labeledInput(page, "Border Thickness", "range")).toBeAttached();
    await expect(page.getByText("Double border")).toBeVisible();
    await waitForPreviewRendered(page);
    const marked = await downloadExportPng(page);

    expect(await countRedInk(page, marked), "stamp red ink").toBeGreaterThan(30);
    expect(await diffPixels(page, baseline, marked)).toBeGreaterThanOrEqual(
      MIN_DIFF_PIXELS,
    );

    expect(realErrors(errors)).toEqual([]);
  });

  test("circle-banner stamp: three text regions replace the plain textarea and mark", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await gotoWatermark(page);
    await uploadBase(page, FIXTURES.smallImage);
    await waitForPreviewRendered(page);

    await deleteAllLayers(page);
    const baseline = await downloadExportPng(page);

    await templateButton(page, "Circle Banner").click();
    await expect(
      page.getByText(
        "This stamp uses 3 separate text regions: top, middle, and bottom.",
      ),
    ).toBeVisible();
    await expect(labeledInput(page, "Top Text", "text")).toBeAttached();
    await expect(labeledInput(page, "Middle Text", "text")).toBeAttached();
    await expect(labeledInput(page, "Bottom Text", "text")).toBeAttached();
    await expect(page.locator("textarea")).toHaveCount(0);
    await waitForPreviewRendered(page);
    const marked = await downloadExportPng(page);

    expect(await countRedInk(page, marked), "banner red ink").toBeGreaterThan(30);
    expect(await diffPixels(page, baseline, marked)).toBeGreaterThanOrEqual(
      MIN_DIFF_PIXELS,
    );

    expect(realErrors(errors)).toEqual([]);
  });

  test("social template drawer marks the artifact", async ({ page }) => {
    const errors = trackErrors(page);
    await gotoWatermark(page);
    await uploadBase(page, FIXTURES.smallImage);
    await waitForPreviewRendered(page);

    await deleteAllLayers(page);
    const baseline = await downloadExportPng(page);

    await templateButton(page, "Instagram Watermark").click();
    await waitForPreviewRendered(page);
    const marked = await downloadExportPng(page);

    expect(
      await diffPixels(page, baseline, marked),
      "social watermark must change pixels",
    ).toBeGreaterThanOrEqual(MIN_DIFF_PIXELS);

    expect(realErrors(errors)).toEqual([]);
  });

  test("pattern template drawer marks the artifact", async ({ page }) => {
    const errors = trackErrors(page);
    await gotoWatermark(page);
    await uploadBase(page, FIXTURES.smallImage);
    await waitForPreviewRendered(page);

    await deleteAllLayers(page);
    const baseline = await downloadExportPng(page);

    await templateButton(page, "Pattern Watermark").click();
    await expect(layerRow(page, "Pattern Watermark")).toBeVisible();
    await waitForPreviewRendered(page);
    const marked = await downloadExportPng(page);

    expect(
      await diffPixels(page, baseline, marked),
      "pattern watermark must change pixels",
    ).toBeGreaterThanOrEqual(MIN_DIFF_PIXELS);

    expect(realErrors(errors)).toEqual([]);
  });

  test("text config change reaches the artifact and the layer list", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await gotoWatermark(page);
    await uploadBase(page, FIXTURES.smallImage);
    await waitForPreviewRendered(page);

    await deleteAllLayers(page);
    await templateButton(page, "Text Layer").click();
    await waitForPreviewRendered(page);
    const first = await downloadExportPng(page);

    await page.locator("textarea").first().fill("QODER C1 PROBE");
    await waitForPreviewRendered(page);
    await expect(layerRow(page, "QODER C1 PROBE")).toBeVisible();
    const second = await downloadExportPng(page);

    expect(
      await diffPixels(page, first, second),
      "different text must change pixels",
    ).toBeGreaterThanOrEqual(MIN_DIFF_PIXELS);

    expect(realErrors(errors)).toEqual([]);
  });

  test("font size change re-renders and alters the artifact", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await gotoWatermark(page);
    await uploadBase(page, FIXTURES.smallImage);
    await waitForPreviewRendered(page);

    await deleteAllLayers(page);
    await templateButton(page, "Text Layer").click();
    await waitForPreviewRendered(page);
    const small = await downloadExportPng(page);

    await labeledInput(page, "Font Size", "range").fill("96");
    await waitForPreviewRendered(page);
    const large = await downloadExportPng(page);

    expect(await diffPixels(page, small, large)).toBeGreaterThanOrEqual(
      MIN_DIFF_PIXELS,
    );
    expect(realErrors(errors)).toEqual([]);
  });

  test("layer ops: add text, duplicate, delete, reset", async ({ page }) => {
    const errors = trackErrors(page);
    await gotoWatermark(page);
    await uploadBase(page, FIXTURES.smallImage);
    await waitForPreviewRendered(page);

    const rows = layerRow(page, "CONFIDENTIAL");
    await expect(rows).toHaveCount(1);

    await page.getByRole("button", { name: "Text Layer" }).click();
    await expect(rows).toHaveCount(2);

    await page.getByRole("button", { name: "Duplicate Layer" }).click();
    await expect(rows).toHaveCount(3);

    await rows.nth(1).locator("div > button:last-child").click();
    await expect(rows).toHaveCount(2);

    await page.getByRole("button", { name: "Reset" }).click();
    await expect(rows).toHaveCount(1);
    await waitForPreviewRendered(page);

    expect(realErrors(errors)).toEqual([]);
  });

  test("grid toggle re-renders cleanly (overlay state only)", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await gotoWatermark(page);
    await uploadBase(page, FIXTURES.smallImage);
    await waitForPreviewRendered(page);

    await page.getByRole("button", { name: "Show Grid" }).click();
    await expect(page.getByRole("button", { name: "Hide Grid" })).toBeVisible();
    await waitForPreviewRendered(page);

    await page.getByRole("button", { name: "Hide Grid" }).click();
    await expect(page.getByRole("button", { name: "Show Grid" })).toBeVisible();

    expect(realErrors(errors)).toEqual([]);
  });
});
