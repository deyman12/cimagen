import fs from "node:fs";
import { expect, test, type Download, type Page } from "@playwright/test";
import { appUrl, realErrors, trackErrors, FIXTURES } from "../helpers/app";
import { uploadImage } from "../helpers/upload";

// C1 functional layer, ICO slice. The point of this file is that a downloaded
// `.ico` is proven to BE an ICO of the requested sizes — the four-byte magic is
// not enough. Each export is parsed from bytes: ICONDIR type/count, every
// ICONDIRENTRY (width/height with the 256-encoded-as-0 convention, planes,
// bits-per-pixel, payload offset and length), and then each PNG payload's own
// IHDR, which is the only proof that the raster really is NxN pixels.
//
// PG-33 (`reports/114`) changed the artifact shape this file had pinned. Before
// it, `handleExport` looped the selected sizes and called `downloadBlob` once
// per size, so six sizes meant six files of `ICONDIR.count === 1` — which made
// the page's own sentence ("`.ico` format with multiple sizes") false at the
// surface, and left `convertToIco`'s multi-size branch unreachable from any UI.
// One click now yields one container carrying one entry per selected size. The
// measurements that drove the change: 20,459 bytes across six loose files vs
// 20,429 in the single container (the same six rasters, 30 bytes *smaller*),
// 725 ms of paced downloads vs one, and 7 live-region mutations from one click
// vs 2. The multi-file shape is not coming back quietly: `count` and the entry
// list are asserted, not the file name.

const ICO_SIZES = [16, 32, 48, 64, 128, 256];

/** Center-crop of the 840x566 fixture: min(840, 566). */
const CROP = "566 x 566";

const EXPORT_BUTTON = /^Download ICO$/;

type IcoEntry = {
  /** Decoded from the 1-byte field, where 0 means 256. */
  width: number;
  height: number;
  /** The raw byte, so the 256-as-0 convention is itself asserted. */
  widthByte: number;
  planes: number;
  bitCount: number;
  payloadSize: number;
  payloadOffset: number;
};

/** Parse the container this feature writes; returns null if too short. */
function parseIco(buf: Buffer): {
  reserved: number;
  type: number;
  count: number;
  entries: IcoEntry[];
} | null {
  if (buf.length < 22) return null;
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const count = view.getUint16(4, true);
  const entries: IcoEntry[] = [];
  for (let i = 0; i < count; i += 1) {
    const at = 6 + i * 16;
    if (at + 16 > buf.length) return null;
    const widthByte = view.getUint8(at);
    const heightByte = view.getUint8(at + 1);
    entries.push({
      width: widthByte || 256,
      height: heightByte || 256,
      widthByte,
      planes: view.getUint16(at + 4, true),
      bitCount: view.getUint16(at + 6, true),
      payloadSize: view.getUint32(at + 8, true),
      payloadOffset: view.getUint32(at + 12, true),
    });
  }
  return {
    reserved: view.getUint16(0, true),
    type: view.getUint16(2, true),
    count,
    entries,
  };
}

function pngDimensions(buf: Buffer, at: number): { width: number; height: number } | null {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (at + 24 > buf.length || !buf.subarray(at, at + 8).equals(signature)) return null;
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  return { width: view.getUint32(at + 16, false), height: view.getUint32(at + 20, false) };
}

/**
 * Click export and collect every download the browser reports. Reading the
 * count rather than waiting per click is what catches both a duplicate and a
 * dropped file; the settle wait is what stops an extra download arriving after
 * the assertion from passing unnoticed.
 */
async function exportAndCollect(
  page: Page,
  expected: number,
  settleMs = 1_000,
): Promise<Download[]> {
  const seen: Download[] = [];
  page.on("download", (download) => seen.push(download));
  const button = page.getByRole("button", { name: EXPORT_BUTTON });
  await expect(button).toBeEnabled({ timeout: 60_000 });
  await button.click();
  await expect
    .poll(() => seen.length, { timeout: 60_000, message: `${expected} downloads` })
    .toBe(expected);
  await page.waitForTimeout(settleMs);
  expect(seen.length, "exactly one download per click").toBe(expected);
  return seen;
}

async function bytesOf(download: Download): Promise<Buffer> {
  const path = await download.path();
  expect(path, `${download.suggestedFilename()} persisted`).not.toBeNull();
  return fs.readFileSync(path!);
}

async function openIcoTool(page: Page): Promise<void> {
  await page.goto(appUrl("/ico-converter"));
  await uploadImage(page, FIXTURES.textImage);
  await expect(page.getByRole("button", { name: EXPORT_BUTTON })).toBeEnabled({
    timeout: 60_000,
  });
}

async function deselectSizes(page: Page, sizes: number[]): Promise<void> {
  for (const size of sizes) {
    await page.getByRole("button", { name: `${size}×${size}` }).click();
  }
}

test.describe("ico converter — ICO magic bytes and size set", () => {
  test("upload center-crops to a square and previews one canvas per size", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const errors = trackErrors(page);
    await openIcoTool(page);

    await expect(page.getByText(CROP), "crop is min(w,h), centered").toBeVisible();
    await expect(page.getByText("6 sizes selected")).toBeVisible();

    // Preview renders exactly the selected set, in ascending order, clamped to
    // a 64 px display box (the exported raster is still the full size).
    const canvases = page.locator("canvas");
    await expect(canvases).toHaveCount(ICO_SIZES.length);
    const widths: number[] = [];
    for (let i = 0; i < ICO_SIZES.length; i += 1) {
      widths.push(
        Number(await canvases.nth(i).evaluate((el) => (el as HTMLCanvasElement).width)),
      );
    }
    expect(widths).toEqual([16, 32, 48, 64, 64, 64]);

    expect(realErrors(errors)).toEqual([]);
  });

  test("the full size set exports ONE ICO carrying all six resolutions", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const errors = trackErrors(page);
    await openIcoTool(page);

    const downloads = await exportAndCollect(page, 1);
    const download = downloads[0]!;
    expect(download.suggestedFilename(), "one file, not one per size").toBe(
      "text-image.ico",
    );

    const buf = await bytesOf(download);
    const ico = parseIco(buf);
    expect(ico, "file is at least header-sized").not.toBeNull();
    const { reserved, type, count, entries } = ico!;
    expect(reserved, "ICONDIR reserved").toBe(0);
    expect(type, "ICONDIR type = ICO").toBe(1);
    expect(count, "the container carries every selected size").toBe(
      ICO_SIZES.length,
    );
    expect(
      entries.map((entry) => entry.width),
      "entries are the selected sizes, ascending",
    ).toEqual(ICO_SIZES);

    let expectedOffset = 6 + 16 * count;
    for (const [index, entry] of entries.entries()) {
      const size = ICO_SIZES[index]!;
      const where = `${size}x${size} entry`;
      // The 1-byte width/height field encodes 256 as 0 — assert the byte too,
      // or a writer that emits a literal 256 would pass the decoded check.
      expect(entry.widthByte, `${where} byte`).toBe(size === 256 ? 0 : size);
      expect(entry.width, `${where} width`).toBe(size);
      expect(entry.height, `${where} height`).toBe(size);
      expect(entry.planes, `${where} color planes`).toBe(1);
      expect(entry.bitCount, `${where} bits per pixel`).toBe(32);
      expect(entry.payloadOffset, `${where} tiles after the previous payload`).toBe(
        expectedOffset,
      );
      expect(entry.payloadSize, `${where} payload length`).toBeLessThanOrEqual(
        buf.length - expectedOffset,
      );

      const png = pngDimensions(buf, entry.payloadOffset);
      expect(png, `${where} payload is a PNG`).not.toBeNull();
      expect(png!.width, `${where} raster width`).toBe(size);
      expect(png!.height, `${where} raster height`).toBe(size);

      expectedOffset += entry.payloadSize;
    }
    expect(expectedOffset, "the last payload ends the file").toBe(buf.length);

    expect(realErrors(errors)).toEqual([]);
  });

  test("a real browser decodes the multi-entry container", async ({ page }) => {
    test.setTimeout(180_000);
    const errors = trackErrors(page);
    await openIcoTool(page);

    const download = (await exportAndCollect(page, 1))[0]!;
    const buf = await bytesOf(download);
    const base64 = buf.toString("base64");

    // Structural self-consistency is the writer agreeing with my parser. A
    // decoder that is not this repository's code is the second opinion, so the
    // downloaded bytes are handed to Chromium's own image stack.
    const decoded = await page.evaluate(async (payload) => {
      const bytes = Uint8Array.from(atob(payload), (char) => char.charCodeAt(0));
      const url = URL.createObjectURL(new Blob([bytes], { type: "image/x-icon" }));
      const probe = new Image();
      probe.src = url;
      try {
        await probe.decode();
        return { ok: true, width: probe.naturalWidth, height: probe.naturalHeight };
      } catch (error) {
        return { ok: false, error: String(error) };
      } finally {
        URL.revokeObjectURL(url);
      }
    }, base64);

    expect(decoded.ok, `Chromium decoded the file: ${JSON.stringify(decoded)}`).toBe(
      true,
    );
    expect(
      ICO_SIZES,
      `the decoder picked a raster (${decoded.width}) that the container advertises`,
    ).toContain(decoded.width);

    expect(realErrors(errors)).toEqual([]);
  });

  test("the container carries exactly the sizes the panel previews", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const errors = trackErrors(page);
    await openIcoTool(page);

    await deselectSizes(page, [16, 256]);
    await expect(page.getByText("4 sizes selected")).toBeVisible();

    const previewWidths: number[] = [];
    const canvases = page.locator("canvas");
    const shown = await canvases.count();
    for (let i = 0; i < shown; i += 1) {
      previewWidths.push(
        Number(await canvases.nth(i).evaluate((el) => (el as HTMLCanvasElement).width)),
      );
    }

    const download = (await exportAndCollect(page, 1))[0]!;
    const ico = parseIco(await bytesOf(download))!;
    expect(
      ico.entries.map((entry) => entry.width),
      "deselection is honoured by the artifact, not only by the preview",
    ).toEqual([32, 48, 64, 128]);
    expect(
      previewWidths,
      "the preview set and the entry set are the same set",
    ).toEqual([32, 48, 64, 64]);

    expect(realErrors(errors)).toEqual([]);
  });

  test("one selected size exports a one-entry ICO named after the source", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const errors = trackErrors(page);
    await openIcoTool(page);

    await deselectSizes(page, [32, 48, 64, 128, 256]);
    await expect(page.getByText("1 size selected")).toBeVisible();
    await expect(page.locator("canvas")).toHaveCount(1);
    // The label stopped being a count of files when the export stopped being
    // one file per size (PG-33); `exact: true` is the pin that it stays singular.
    await expect(
      page.getByRole("button", { name: "Download ICO", exact: true }),
    ).toBeVisible();

    const downloads = await exportAndCollect(page, 1);
    const download = downloads[0]!;
    expect(download.suggestedFilename()).toBe("text-image.ico");
    const buf = await bytesOf(download);
    const ico = parseIco(buf)!;
    expect(ico.count, "deselected sizes leave no extra entries").toBe(1);
    const entry = ico.entries[0]!;
    expect(entry.width).toBe(16);
    expect(pngDimensions(buf, entry.payloadOffset)!.width).toBe(16);

    expect(realErrors(errors)).toEqual([]);
  });

  test("an empty size set disables export", async ({ page }) => {
    test.setTimeout(120_000);
    const errors = trackErrors(page);
    await openIcoTool(page);

    await deselectSizes(page, ICO_SIZES);
    await expect(page.getByText("0 sizes selected")).toBeVisible();
    await expect(page.locator("canvas")).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: EXPORT_BUTTON }),
    ).toBeDisabled();

    expect(realErrors(errors)).toEqual([]);
  });

  test("a non-image is rejected inline and the tool still has no export", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const errors = trackErrors(page);
    await page.goto(appUrl("/ico-converter"));

    await uploadImage(page, FIXTURES.invalidText);
    await expect(
      page.getByText(/valid image file/i),
      "inline validation error",
    ).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText("Upload an image to see preview")).toBeVisible();
    await expect(
      page.getByRole("button", { name: EXPORT_BUTTON }),
    ).toBeDisabled();

    // Not wedged: a real image afterwards crops normally.
    await uploadImage(page, FIXTURES.textImage);
    await expect(page.getByText(CROP)).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText(/valid image file/i)).toBeHidden();

    expect(realErrors(errors)).toEqual([]);
  });
});
