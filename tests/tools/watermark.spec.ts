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

// Two `multiple` inputs share this page: the preview's picker sets the batch,
// "Add images" extends it. Selected by `name`, never by DOM index — the Phase 23
// lesson in `helpers/upload.ts` is exactly that a second file input appearing
// silently reorders index-based locators.
function baseInput(page: Page) {
  return page.locator('input[type="file"][multiple][name="base-images"]');
}

/**
 * Drive the labelled button and answer the picker it opens. Putting files on a
 * hidden input directly would skip *which* input the button opens, and that
 * wiring is part of the behaviour under test: re-pointing "Add images" at the
 * batch input leaves every file count downstream identical while making the
 * button discard the queue.
 */
async function clickAddImages(
  page: Page,
  files: string | string[],
): Promise<void> {
  const [chooser] = await Promise.all([
    page.waitForEvent("filechooser"),
    page.getByRole("button", { name: "Add images" }).click(),
  ]);
  expect(await chooser.element().getAttribute("name")).toBe("append-images");
  await chooser.setFiles(files);
}

/**
 * The strip marks the image being edited with a shadow; the rest are literally
 * `none`. After an append-from-empty this is the only surface `activeImageId`
 * reaches — the preview falls back to `items[0]` whether or not anything is
 * selected — so it is what proves a selection was actually adopted.
 */
async function litStripCards(page: Page): Promise<string[]> {
  const cards = await page
    .locator(".watermark-strip button")
    .evaluateAll((els) =>
      els.map((el) => ({
        name: el.querySelector("img")?.getAttribute("alt") ?? "",
        lit: getComputedStyle(el).boxShadow !== "none",
      })),
    );
  return cards.filter((card) => card.lit).map((card) => card.name);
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
      page.getByRole("button", { name: "Download", exact: true }).click(),
    { extension: "png" },
  );
  return fs.readFileSync((await download.path())!);
}

// Batch C3 needs the same round trip in a format that *honours* the Quality
// slider — `canvas.toDataURL` ignores the quality argument for PNG, so a
// quality claim cannot be made at the PNG surface.
async function downloadExportJpg(page: Page): Promise<Buffer> {
  const download = await expectDownload(
    page,
    () =>
      page.getByRole("button", { name: "Download", exact: true }).click(),
    { extension: "jpg" },
  );
  return fs.readFileSync((await download.path())!);
}

/**
 * `CreatorSelect` names its trigger by the caption beside it (PG-36), so the
 * panel is opened by caption instead of by the value it currently shows. The
 * listbox is always mounted and `pointer-events-none` while closed, so the
 * option is reached inside `[role="listbox"]` — a page-wide button query would
 * resolve to that unreachable copy while the popover is shut.
 */
async function chooseFormat(
  page: Page,
  target: "PNG" | "JPG" | "WEBP",
): Promise<void> {
  await batchCard(page).getByLabel("Format").click();
  await batchCard(page)
    .getByRole("listbox")
    .getByRole("button", { name: target, exact: true })
    .click();
}

/**
 * The Batch Export card, found by its own heading. Everything inside it is
 * addressed in this scope, because the layer settings card carries a *different*
 * control also named Scale on the same page.
 */
function batchCard(page: Page) {
  return page.locator("p", { hasText: "Batch Export" }).locator("..");
}

/**
 * The export panel's Scale select — same reach as `chooseFormat`, scoped to the
 * batch card because the layer settings card carries its own control captioned
 * Scale.
 */
async function chooseExportScale(
  page: Page,
  target: "1x" | "2x" | "4x",
): Promise<void> {
  const card = batchCard(page);
  await card.getByLabel("Scale").click();
  await card
    .getByRole("listbox")
    .getByRole("button", { name: target, exact: true })
    .click();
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
// label makes its grid siblings reachable from the parent. Batch C2 converted
// three of those structural slider sites (Tile Spacing, Border Thickness, Font
// Size) and C3 converted the last (`Position X`, in the image-layer test below),
// so no slider in this spec is addressed by DOM shape any more.
function sliderFor(page: Page, name: string): Locator {
  return page.getByRole("slider", { name, exact: true });
}

function readoutOf(page: Page, name: string): Locator {
  // The readout is the nearest span preceding the track. On the four sliders
  // R6-1 gave step controls, the label row is no longer the input's sibling, so
  // this reaches it by document order rather than sibling traversal.
  return sliderFor(page, name).locator("xpath=preceding::span[1]");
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
      page.getByRole("button", { name: "Download", exact: true }),
    ).toBeDisabled();
    await expect(
      page.getByRole("button", { name: "Download Image", exact: true }),
    ).toBeDisabled();
    await expect(page.getByRole("button", { name: "Download ZIP" })).toBeDisabled();

    expect(realErrors(errors)).toEqual([]);
  });

  test("invalid file: error shown, preview stays empty, no download path", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await gotoWatermark(page);

    await uploadBase(page, FIXTURES.invalidText);
    await expect(
      page.getByText("Please select a valid image file."),
    ).toBeVisible();
    await expect(page.locator("canvas")).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Download", exact: true }),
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
      page.getByRole("button", { name: "Download", exact: true }),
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
      page.getByRole("button", { name: "Download", exact: true }),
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
    await expect(page.getByRole("button", { name: "Download ZIP" })).toBeEnabled();
    await page.getByText("text-image.png", { exact: true }).first().click();
    await waitForPreviewRendered(page);
    await expect(
      page.getByText("text-image.png", { exact: true }).last(),
    ).toBeVisible();

    expect(realErrors(errors)).toEqual([]);
  });

  // PG-15 defect 1. "Add images" carried a Plus icon and the card below it
  // counted `N uploaded images`, but the handler replaced the queue, so the
  // button discarded uploads the user had already made and the ZIP shrank to
  // only the last pick. The preview's own picker still *sets* the batch — the
  // two entry points are labelled differently and now behave differently, so
  // both directions are pinned here rather than one.
  test("Add images appends to the queue and every entry reaches the ZIP", async ({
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
    await expect(page.getByText("3 uploaded images", { exact: true })).toBeVisible();

    await clickAddImages(page, FIXTURES.gpsImage);
    await waitForPreviewRendered(page);
    await expect(page.getByText("4 uploaded images", { exact: true })).toBeVisible();
    // The three originals are still in the list, not only the newly picked one.
    for (const name of ["small-image.png", "text-image.png", "face-photo.png"]) {
      await expect(
        page.getByRole("button", { name: new RegExp(name) }).first(),
        `${name} survives the append`,
      ).toBeVisible();
    }

    const download = await expectDownload(
      page,
      () => page.getByRole("button", { name: "Download ZIP" }).click(),
      { extension: "zip" },
    );
    const entries = await readZip((await download.path())!);
    expect([...entries.keys()].sort()).toEqual([
      "watermark_face-photo.png",
      "watermark_gps-image.png",
      "watermark_small-image.png",
      "watermark_text-image.png",
    ]);

    expect(realErrors(errors)).toEqual([]);
  });

  test("the preview picker still sets the batch, so an append is not permanent", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await gotoWatermark(page);
    await uploadBase(page, [FIXTURES.smallImage, FIXTURES.textImage]);
    await waitForPreviewRendered(page);
    await clickAddImages(page, FIXTURES.facePhoto);
    await waitForPreviewRendered(page);
    await expect(page.getByText("3 uploaded images", { exact: true })).toBeVisible();

    // There is no per-image remove control on this tool, so replace-through-
    // the-preview is the only way back. Losing it would make the append a trap.
    await uploadBase(page, [FIXTURES.smallImage, FIXTURES.gpsImage]);
    await waitForPreviewRendered(page);
    await expect(page.getByText("2 uploaded images", { exact: true })).toBeVisible();

    const download = await expectDownload(
      page,
      () => page.getByRole("button", { name: "Download ZIP" }).click(),
      { extension: "zip" },
    );
    expect([...(await readZip((await download.path())!)).keys()].sort()).toEqual([
      "watermark_gps-image.png",
      "watermark_small-image.png",
    ]);

    expect(realErrors(errors)).toEqual([]);
  });

  test("appending leaves the image being edited alone", async ({ page }) => {
    const errors = trackErrors(page);
    await gotoWatermark(page);
    await uploadBase(page, [FIXTURES.smallImage, FIXTURES.textImage]);
    await waitForPreviewRendered(page);

    await page.getByRole("button", { name: /text-image\.png/ }).first().click();
    await waitForPreviewRendered(page);
    // The header chip names the active image; `span.truncate` is that chip and
    // nothing else until a layer exists, which this test never adds.
    await expect(page.locator("span.truncate", { hasText: "text-image.png" })).toHaveCount(1);

    await clickAddImages(page, FIXTURES.facePhoto);
    await waitForPreviewRendered(page);
    await expect(page.getByText("3 uploaded images", { exact: true })).toBeVisible();
    await expect(
      page.locator("span.truncate", { hasText: "text-image.png" }),
      "the canvas did not move to the first newly added file",
    ).toHaveCount(1);
    // And the strip still lights the same card, not the newly added one.
    expect(await litStripCards(page)).toEqual(["text-image.png"]);

    expect(realErrors(errors)).toEqual([]);
  });

  test("Add images works as the very first action, not only as a follow-up", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await gotoWatermark(page);
    await expect(page.getByText("No images selected yet")).toBeVisible();

    // The append branch keeps the current selection, which on a fresh page is
    // `null`; its fallback has to adopt the new file or nothing becomes active.
    await clickAddImages(page, FIXTURES.smallImage);
    await waitForPreviewRendered(page);
    await expect(page.getByText("1 uploaded image", { exact: true })).toBeVisible();
    await expect(page.locator("span.truncate", { hasText: "small-image.png" })).toHaveCount(1);
    // The single-image surface is live, which is only true if something became
    // active. `Download ZIP` stays disabled by the panel's own `imageCount < 2`
    // rule — a one-image batch is exported as a file, not as an archive.
    await expect(page.getByRole("button", { name: "Download", exact: true })).toBeEnabled();
    await expect(page.getByRole("button", { name: "Download ZIP" })).toBeDisabled();

    // A second append must not steal the selection, and with two cards on screen
    // the strip is the only place that says which image is being edited — the
    // header chip would show `small-image.png` from the derived fallback even if
    // no selection existed at all.
    await clickAddImages(page, FIXTURES.textImage);
    await waitForPreviewRendered(page);
    await expect(page.getByText("2 uploaded images", { exact: true })).toBeVisible();
    expect(await litStripCards(page)).toEqual(["small-image.png"]);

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
      () => page.getByRole("button", { name: "Download ZIP" }).click(),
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

  // PG-15 defect 2. The Scale select (1x/2x/4x) sits in the same card as both
  // export buttons, but only the single-image path read it, so the ZIP came out
  // at source size. The single-image half is pinned first because folding the
  // two paths onto one scaling step is exactly the change that could silently
  // drop it — before this batch neither path was covered at all.
  test("the export Scale select resizes the single download", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await gotoWatermark(page);
    await uploadBase(page, FIXTURES.smallImage);
    await waitForPreviewRendered(page);
    await chooseExportScale(page, "2x");

    expect(pngDims(await downloadExportPng(page))).toEqual({
      width: 256,
      height: 256,
    });

    expect(realErrors(errors)).toEqual([]);
  });

  test("the export Scale select resizes the batch ZIP", async ({ page }) => {
    const errors = trackErrors(page);
    await gotoWatermark(page);
    await uploadBase(page, [FIXTURES.smallImage, FIXTURES.textImage]);
    await waitForPreviewRendered(page);
    await chooseExportScale(page, "2x");

    const download = await expectDownload(
      page,
      () => page.getByRole("button", { name: "Download ZIP" }).click(),
      { extension: "zip" },
    );
    const entries = await readZip((await download.path())!);
    expect([...entries.keys()].sort()).toEqual([
      "watermark_small-image.png",
      "watermark_text-image.png",
    ]);
    expect(pngDims(entries.get("watermark_small-image.png")!)).toEqual({
      width: 256,
      height: 256,
    });
    expect(pngDims(entries.get("watermark_text-image.png")!)).toEqual({
      width: 1680,
      height: 1132,
    });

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
      () => page.getByRole("button", { name: "Download ZIP" }).click(),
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
    await sliderFor(page, "Tile Spacing").fill("48");
    await waitForPreviewRendered(page);
    const marked = await downloadExportPng(page);

    expect(
      await diffPixels(page, baseline, marked),
      "tiled watermark must change pixels",
    ).toBeGreaterThanOrEqual(MIN_DIFF_PIXELS);

    await expect(
      page.getByRole("button", { name: "Download", exact: true }),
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

    await sliderFor(page, "Position X").fill("0.2");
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

  test("text layer sliders: the nameless pair gains a name, all eight gain a readout, and the gated blocks stay gated", async ({
    page,
  }) => {
    // Range batch C2 (`reports/66`). This drawer is the batch that had to be
    // measured per input rather than inherited from C1: the probe
    // (`.scratch/probe-watermark-text-ranges.mjs`) found Font Size and Opacity
    // rendering as the label-ABOVE shape with `input.labels.length === 0` and a
    // `getByRole("slider", { name })` count of 0 — sliders assistive tech could
    // not name at all — while the other six nested their input in the label and
    // already answered to their name. None of the eight displayed its value.
    // So the name assertions below are the defect fix for two of them and the
    // regression guard for the other six, and the readout is the gain shared by
    // all eight. Four sliders live behind `layer.templateCategory` gates, so the
    // phases also prove a gate still opens for its category and still stays shut
    // for the others.
    // The artifact leg only covers Font Size and Tile Spacing, because the
    // renderers read only those two of the eight — see the phase-2 note for the
    // five state keys this drawer writes and nothing reads.
    test.setTimeout(420_000);
    const errors = trackErrors(page);
    await gotoWatermark(page);
    await uploadBase(page, FIXTURES.smallImage);
    await waitForPreviewRendered(page);

    // Phase 1 — plain text layer: the always-visible four.
    await deleteAllLayers(page);
    await templateButton(page, "Text Layer").click();
    await waitForPreviewRendered(page);

    for (const name of ["Font Size", "Opacity", "Rotation", "Tile Spacing"]) {
      await expect(
        sliderFor(page, name),
        `${name} answers to its label after the migration`,
      ).toHaveCount(1);
    }
    await expect(sliderFor(page, "Font Size")).toHaveValue("42");
    await expect(readoutOf(page, "Font Size")).toHaveText("42");
    await sliderFor(page, "Font Size").fill("60");
    await expect(readoutOf(page, "Font Size")).toHaveText("60");

    // The gate closed: a text layer is neither Stamp nor Social/Pattern.
    for (const name of [
      "Border Thickness",
      "Distress Level",
      "Density",
      "Icon Size",
    ]) {
      await expect(
        sliderFor(page, name),
        `${name} must not render for a plain text layer`,
      ).toHaveCount(0);
    }

    // Tile Spacing declared step 2; the control's own default of 1 would have
    // quietly doubled its resolution, so the increment is pinned here.
    const spacing = sliderFor(page, "Tile Spacing");
    await spacing.press("Home");
    await expect(spacing).toHaveValue("48");
    await spacing.press("ArrowRight");
    await expect(spacing, "the declared step of 2 survives").toHaveValue("50");
    await spacing.press("End");
    await expect(spacing).toHaveValue("180");

    // Font Size reaches the exported glyph.
    await sliderFor(page, "Font Size").fill("16");
    await waitForPreviewRendered(page);
    const smallGlyph = await downloadExportPng(page);
    await sliderFor(page, "Font Size").fill("96");
    await waitForPreviewRendered(page);
    const largeGlyph = await downloadExportPng(page);
    expect(
      await diffPixels(page, smallGlyph, largeGlyph),
      "Font Size 16 → 96 must change the artifact",
    ).toBeGreaterThanOrEqual(MIN_DIFF_PIXELS);

    // Tile Spacing is the other always-visible slider with a demonstrated
    // artifact path — `tileWatermark.ts:10` reads `layer.spacing || 120` — and
    // only shows its effect once tiling is on.
    await page.getByText("Tiled watermark").click();
    await sliderFor(page, "Tile Spacing").fill("48");
    await waitForPreviewRendered(page);
    const tightTiles = await downloadExportPng(page);
    await sliderFor(page, "Tile Spacing").fill("180");
    await waitForPreviewRendered(page);
    const looseTiles = await downloadExportPng(page);
    expect(
      await diffPixels(page, tightTiles, looseTiles),
      "Tile Spacing 48 → 180 must change the artifact",
    ).toBeGreaterThanOrEqual(MIN_DIFF_PIXELS);

    // Phase 2 — Stamp category opens Border Thickness / Distress Level.
    // Neither of them reaches the artifact, and the batch says so rather than
    // quietly omitting it: the stamp renderer reads `stampColor`, `distressed`,
    // `fontSize`, `scale`, `rotation` and the three text fields, and nothing in
    // `src/features/watermark-tool/lib` reads `borderWidth`, `distressLevel`,
    // `doubleBorder`, `density` or `iconScale` at all. Those five state keys are
    // written by this drawer and read by no renderer — pre-existing, outside a
    // styling batch's scope, recorded as a follow-up (`reports/66`). What the
    // two sliders demonstrably still do is name themselves, hold their declared
    // bounds and display the number the visitor chose.
    await deleteAllLayers(page);
    await templateButton(page, "Clean").click();
    await waitForPreviewRendered(page);
    await expect(sliderFor(page, "Border Thickness")).toHaveCount(1);
    await expect(sliderFor(page, "Distress Level")).toHaveCount(1);
    await expect(
      sliderFor(page, "Density"),
      "the Social/Pattern gate stays shut for a stamp",
    ).toHaveCount(0);
    await expect(readoutOf(page, "Border Thickness")).toHaveText("6");
    await sliderFor(page, "Border Thickness").fill("12");
    await expect(readoutOf(page, "Border Thickness")).toHaveText("12");

    const distress = sliderFor(page, "Distress Level");
    await distress.press("Home");
    await expect(distress).toHaveValue("0");
    await distress.press("ArrowRight");
    await expect(distress, "the declared step of 0.02 survives").toHaveValue(
      "0.02",
    );

    // Phase 3 — Social Media opens Density / Icon Size, and the stamp block
    // goes away now that the selected layer is not a stamp. Same caveat about
    // the artifact as in phase 2.
    await deleteAllLayers(page);
    await templateButton(page, "Instagram Watermark").click();
    await waitForPreviewRendered(page);
    await expect(sliderFor(page, "Density")).toHaveCount(1);
    await expect(sliderFor(page, "Icon Size")).toHaveCount(1);
    await expect(
      sliderFor(page, "Border Thickness"),
      "the Stamp gate stays shut for a social layer",
    ).toHaveCount(0);
    await expect(readoutOf(page, "Density")).toHaveText("1");
    await sliderFor(page, "Density").fill("2");
    await expect(readoutOf(page, "Density")).toHaveText("2");

    expect(realErrors(errors)).toEqual([]);
  });

  test("the last three sliders: Quality gains the name it never had, the position pair gains readouts, and the lock still holds them", async ({
    page,
  }) => {
    // Range batch C3 (`reports/67`), the batch that ends the eighteen. Pre-state
    // measured in `.scratch/probe-watermark-page-ranges.mjs` against the built
    // app, and it split the same way C2's drawer did:
    //   Position X / Position Y — `input.labels.length === 1`, name query 1.
    //     Already named by a wrapping label; what they never had was the number.
    //   Quality — `labels.length === 0`, name query **0**. The last genuinely
    //     nameless slider of the family, so the accessible-name claim below is
    //     about Quality alone, and a test that claimed it for the pair would be
    //     claiming a fix that was never needed.
    // A fourth thing this batch has and no earlier range batch met: the pair sits
    // inside `<fieldset disabled={selectedLayer.lock}>`. Their disabled state is
    // inherited, not a prop, so a collapse that moved the row out of the fieldset
    // would keep every visible attribute and quietly make a locked layer editable.
    // That is what the lock phase pins — and it is the browser's own
    // `toBeDisabled`, not a source needle.
    test.setTimeout(420_000);
    const errors = trackErrors(page);
    await gotoWatermark(page);
    await uploadBase(page, FIXTURES.smallImage);
    await waitForPreviewRendered(page);
    await deleteAllLayers(page);
    await page.getByRole("button", { name: "Text Layer" }).first().click();
    // The default text layer is named by its own text, which is what the row
    // shows and what the lock button belongs to.
    await expect(layerRow(page, "CONFIDENTIAL")).toBeVisible();
    await waitForPreviewRendered(page);

    // Phase 1 — the readout the pair never showed, and the name Quality never had.
    for (const name of ["Position X", "Position Y"]) {
      await expect(
        sliderFor(page, name),
        `${name} keeps its accessible name through the swap to htmlFor`,
      ).toHaveCount(1);
      await expect(
        readoutOf(page, name),
        `${name} now displays the value it never displayed`,
      ).toHaveText("0.5");
    }
    const posX = sliderFor(page, "Position X");
    await posX.fill("0.35");
    await expect(readoutOf(page, "Position X")).toHaveText("0.35");
    await posX.fill("0.5");

    await expect(
      page.getByRole("slider", { name: "Quality", exact: true }),
      "the export panel's Quality slider had no accessible name before this batch",
    ).toHaveCount(1);
    await expect(readoutOf(page, "Quality")).toHaveText("0.92");

    // The keyboard increment is the declared step, measured at 0.01 for all three
    // (`.scratch/probe-watermark-page-ranges.mjs`: 0.5 → 0.51 each).
    await posX.press("ArrowRight");
    await expect(posX, "Position X keeps its declared step of 0.01").toHaveValue(
      "0.51",
    );
    await posX.fill("0.5");

    // Phase 2 — the inherited disabled state. The lock is taken by its own
    // accessible name, not by position: the row carries three icon buttons
    // (Show/Hide, Lock, Remove), so "first" no longer means the lock. The regex
    // covers both lock states, so the unlock leg below re-resolves the same
    // locator against the renamed control.
    const lock = layerRow(page, "CONFIDENTIAL").getByRole("button", {
      name: /^(Lock|Unlock) layer$/,
    });
    await lock.click();
    await expect(
      posX,
      "the lock fieldset still disables the position pair",
    ).toBeDisabled();
    await expect(
      sliderFor(page, "Position Y"),
      "and the pair is disabled together, by the ancestor",
    ).toBeDisabled();
    await expect(
      sliderFor(page, "Quality"),
      "Quality lives outside that fieldset and stays enabled",
    ).toBeEnabled();
    // Nothing more is claimed here about the locked slider *refusing to move*.
    // Playwright will not dispatch into a disabled control at all, so a keyboard
    // leg would be measuring the harness, not the app — the same wall EV-140 hit
    // from the other side. `toBeDisabled` is the observable fact: the inherited
    // fieldset state survived the collapse onto the shared control.
    await lock.click();
    await expect(
      posX,
      "unlocking hands the slider back",
    ).toBeEnabled();

    // Phase 3 — Quality reaches the encoder. Its only artifact surface is the
    // second argument of the canvas encode, which PNG ignores, so the export is
    // taken as JPG: the same pixels at two qualities must not be the same file.
    await chooseFormat(page, "JPG");

    const quality = sliderFor(page, "Quality");
    await quality.fill("0.5");
    await expect(readoutOf(page, "Quality")).toHaveText("0.5");
    const lowQuality = await downloadExportJpg(page);
    await quality.fill("1");
    await expect(readoutOf(page, "Quality")).toHaveText("1");
    const highQuality = await downloadExportJpg(page);

    expect(lowQuality.length, "a 0.5 JPEG is a real file").toBeGreaterThan(100);
    expect(highQuality.length, "a 1.0 JPEG is a real file").toBeGreaterThan(100);
    expect(
      highQuality.length,
      `the quality slider must reach the encoder (low ${lowQuality.length} B, high ${highQuality.length} B)`,
    ).toBeGreaterThan(lowQuality.length);

    // Phase 4 — what the migration did NOT change, pinned rather than smoothed.
    // The deleted markup wrote `value={selectedLayer.x || 0.5}` and the shared
    // control carries the same expression, so the legal minimum is unreachable on
    // screen: Home writes 0 into the state, `0 || 0.5` renders 0.5, and the
    // renderer — which reads `layer.x * canvasWidth` with no fallback
    // (`textWatermark.ts:67`) — paints the edge. Measured pre-migration in the
    // probe (Home reported `0.5`), recorded as EV-142, and asserted here so the
    // next person meets it as evidence instead of rediscovering it as a surprise.
    await quality.fill("0.92");
    await chooseFormat(page, "PNG");
    await posX.fill("0.5");
    await waitForPreviewRendered(page);
    const centred = await downloadExportPng(page);
    await posX.press("Home");
    await expect(
      posX,
      "EV-142: the thumb sits at the centre after Home",
    ).toHaveValue("0.5");
    await waitForPreviewRendered(page);
    const edge = await downloadExportPng(page);
    expect(
      await diffPixels(page, centred, edge),
      "EV-142: yet the artifact moved to the edge, so state and display disagree",
    ).toBeGreaterThanOrEqual(MIN_DIFF_PIXELS);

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
    await expect(sliderFor(page, "Border Thickness")).toHaveCount(1);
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

    // PG-36 gave the layer's text area a name of its own (it has no visible
    // caption — the section titles it), so this reaches the field by name.
    await page.getByLabel("Watermark text").fill("QODER C1 PROBE");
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

    await sliderFor(page, "Font Size").fill("96");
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

  test("the layer row's icon buttons are named, and Lock names the state it leaves", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await gotoWatermark(page);
    await uploadBase(page, FIXTURES.smallImage);
    await waitForPreviewRendered(page);

    const row = layerRow(page, "CONFIDENTIAL");
    await expect(row).toHaveCount(1);
    // Both were icon-only with no accessible name before IN-07 measured them.
    await expect(
      row.getByRole("button", { name: "Hide layer", exact: true }),
    ).toHaveCount(1);
    await expect(
      row.getByRole("button", { name: "Lock layer", exact: true }),
    ).toHaveCount(1);
    await expect(
      row.getByRole("button", { name: "Remove layer", exact: true }),
    ).toHaveCount(1);

    await row.getByRole("button", { name: "Lock layer", exact: true }).click();
    await expect(
      row.getByRole("button", { name: "Unlock layer", exact: true }),
    ).toHaveCount(1);

    expect(realErrors(errors)).toEqual([]);
  });

  test("hiding a layer takes its ink out of the artifact and showing it puts it back", async ({
    page,
  }) => {
    // PG-14: `WatermarkLayer.hidden` was honoured by `watermarkRenderer.ts:30,75`
    // with no surface that could ever set it. The proof is the artifact, not the
    // preview: the preview draws the *selected* layer as a separate overlay
    // (file header), so the only honest ink signal is what `Download` writes.
    const errors = trackErrors(page);
    await gotoWatermark(page);
    await uploadBase(page, FIXTURES.smallImage);
    await waitForPreviewRendered(page);

    await deleteAllLayers(page);
    const baseline = await downloadExportPng(page);
    expect(await countRedInk(page, baseline)).toBe(0);

    await templateButton(page, "Clean").click();
    const row = layerRow(page, "Clean");
    await expect(row).toBeVisible();
    await waitForPreviewRendered(page);
    const marked = await downloadExportPng(page);
    const ink = await countRedInk(page, marked);
    expect(ink, "the stamp marks before anything is toggled").toBeGreaterThan(30);

    await row.getByRole("button", { name: "Hide layer", exact: true }).click();
    await expect(
      row.getByRole("button", { name: "Show layer", exact: true }),
    ).toHaveCount(1);
    await waitForPreviewRendered(page);
    const hiddenArtifact = await downloadExportPng(page);
    expect(
      await countRedInk(page, hiddenArtifact),
      "a hidden layer leaves no red behind in the file the user keeps",
    ).toBe(0);
    expect(
      await diffPixels(page, baseline, hiddenArtifact),
      "hiding returns the artifact to the zero-layer baseline",
    ).toBeLessThan(MIN_DIFF_PIXELS);

    // The control is a hide, not a delete: the layer is still selected, still
    // editable, and its ink comes back without re-authoring anything.
    await row.getByRole("button", { name: "Show layer", exact: true }).click();
    await waitForPreviewRendered(page);
    const shownArtifact = await downloadExportPng(page);
    expect(await countRedInk(page, shownArtifact)).toBe(ink);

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
