import fs from "node:fs";
import { expect, test, type Download, type Page } from "@playwright/test";
import { appUrl, realErrors, trackErrors, FIXTURES } from "../helpers/app";
import { uploadImage } from "../helpers/upload";

// C1 functional layer, ICO slice. The point of this file is that a downloaded
// `.ico` is proven to BE an ICO of the requested size — the four-byte magic is
// not enough. Each export is parsed from bytes: ICONDIR type/count, the single
// ICONDIRENTRY (width/height with the 256-encoded-as-0 convention, planes,
// bits-per-pixel, payload offset and length), and then the PNG payload's own
// IHDR, which is the only proof that the raster really is NxN pixels.
//
// One `.ico` per selected size is the shipped behavior (`handleExport` calls
// `convertToIco(canvas, [size])` in a loop), so `count` is asserted as 1, not 6.

const ICO_SIZES = [16, 32, 48, 64, 128, 256];

/** Center-crop of the 840x566 fixture: min(840, 566). */
const CROP = "566 x 566";

type IcoEntry = {
  width: number;
  height: number;
  planes: number;
  bitCount: number;
  payloadSize: number;
  payloadOffset: number;
};

/** Parse the container this feature writes; throws nothing, returns null. */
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
    entries.push({
      width: view.getUint8(at),
      height: view.getUint8(at + 1),
      planes: view.getUint16(at + 4, true),
      bitCount: view.getUint16(at + 6, true),
      payloadSize: view.getUint32(at + 8, true),
      payloadOffset: view.getUint32(at + 12, true),
    });
  }
  return { reserved: view.getUint16(0, true), type: view.getUint16(2, true), count, entries };
}

function pngDimensions(buf: Buffer, at: number): { width: number; height: number } | null {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (at + 24 > buf.length || !buf.subarray(at, at + 8).equals(signature)) return null;
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  return { width: view.getUint32(at + 16, false), height: view.getUint32(at + 20, false) };
}

/**
 * The app fires one anchor-click per size, so a `waitForEvent` per click is
 * wrong here. Collect the events, then assert the exact count — which also
 * catches a duplicate or a dropped download.
 */
async function exportAndCollect(
  page: Page,
  expected: number,
): Promise<Download[]> {
  const seen: Download[] = [];
  page.on("download", (download) => seen.push(download));
  const button = page.getByRole("button", { name: /^Download ICO/ });
  await expect(button).toBeEnabled({ timeout: 60_000 });
  await button.click();
  await expect
    .poll(() => seen.length, { timeout: 60_000, message: `${expected} downloads` })
    .toBe(expected);
  // The loop paces itself 80 ms apart; wait past the tail so an unexpected
  // extra download cannot slip in after the assertion above.
  await page.waitForTimeout(1_500);
  expect(seen.length, "exactly one download per selected size").toBe(expected);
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
  await expect(page.getByRole("button", { name: /^Download ICO/ })).toBeEnabled({
    timeout: 60_000,
  });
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

  test("the full size set exports six real single-entry ICOs", async ({ page }) => {
    test.setTimeout(180_000);
    const errors = trackErrors(page);
    await openIcoTool(page);

    const downloads = await exportAndCollect(page, ICO_SIZES.length);
    // Indexed by name rather than by arrival order: the sizes are the contract,
    // the sequence the browser fires them in is not.
    const byName = new Map(downloads.map((d) => [d.suggestedFilename(), d]));
    expect([...byName.keys()].sort(), "one file per selected size").toEqual(
      ICO_SIZES.map((size) => `text-image_${size}x${size}.ico`).sort(),
    );

    for (const size of ICO_SIZES) {
      const name = `text-image_${size}x${size}.ico`;
      const download = byName.get(name)!;
      expect(download, name).toBeDefined();

      const buf = await bytesOf(download);
      const ico = parseIco(buf);
      expect(ico, `${name} is at least header-sized`).not.toBeNull();
      const { reserved, type, count, entries } = ico!;
      expect(reserved, `${name} ICONDIR reserved`).toBe(0);
      expect(type, `${name} ICONDIR type = ICO`).toBe(1);
      expect(count, `${name} carries one image entry`).toBe(1);

      const entry = entries[0]!;
      // The 1-byte width/height field encodes 256 as 0.
      expect(entry.width, `${name} entry width`).toBe(size === 256 ? 0 : size);
      expect(entry.height, `${name} entry height`).toBe(size === 256 ? 0 : size);
      expect(entry.planes, `${name} color planes`).toBe(1);
      expect(entry.bitCount, `${name} bits per pixel`).toBe(32);
      expect(entry.payloadOffset, `${name} payload follows the directory`).toBe(
        6 + 16 * count,
      );
      expect(entry.payloadSize, `${name} payload length matches the file`).toBe(
        buf.length - entry.payloadOffset,
      );

      const png = pngDimensions(buf, entry.payloadOffset);
      expect(png, `${name} payload is a PNG`).not.toBeNull();
      expect(png!.width, `${name} raster width`).toBe(size);
      expect(png!.height, `${name} raster height`).toBe(size);
    }

    expect(realErrors(errors)).toEqual([]);
  });

  test("narrowing the size set exports exactly the remaining size", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const errors = trackErrors(page);
    await openIcoTool(page);

    for (const size of [32, 48, 64, 128, 256]) {
      await page.getByRole("button", { name: `${size}×${size}` }).click();
    }
    await expect(page.getByText("1 size selected")).toBeVisible();
    await expect(page.locator("canvas")).toHaveCount(1);
    // Singular label is a distinct behavior of the export card.
    await expect(
      page.getByRole("button", { name: /^Download ICO$/ }),
    ).toBeVisible();

    const downloads = await exportAndCollect(page, 1);
    const download = downloads[0]!;
    const name = download.suggestedFilename();
    expect(name).toBe("text-image_16x16.ico");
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

    for (const size of ICO_SIZES) {
      await page.getByRole("button", { name: `${size}×${size}` }).click();
    }
    await expect(page.getByText("0 sizes selected")).toBeVisible();
    await expect(page.locator("canvas")).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: /^Download ICO/ }),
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
      page.getByRole("button", { name: /^Download ICO/ }),
    ).toBeDisabled();

    // Not wedged: a real image afterwards crops normally.
    await uploadImage(page, FIXTURES.textImage);
    await expect(page.getByText(CROP)).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText(/valid image file/i)).toBeHidden();

    expect(realErrors(errors)).toEqual([]);
  });
});
