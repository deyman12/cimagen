import fs from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { appUrl, trackErrors } from "../helpers/app";
import { expectDownload } from "../helpers/downloads";

// C1 functional layer, html-to-image slice. This tool's artifact is a raster, so
// the specs read the *downloaded bytes*: PNG IHDR / JPEG SOF0 / WebP VP8X
// dimensions, and in-browser pixel decode of the PNG. Nothing here trusts the
// file extension or the on-screen preview alone — the three claims that would
// break silently are (1) metadata "Image size" != the actual file, (2) the
// exported file != the canvas on screen, (3) presentation chrome not reaching
// the raster.
//
// Every number below was measured against this build (see the phase
// checkpoint), not derived from the source:
//   output = capture + 2 * (padding + (shadow ? 32 : 0) + (frame ? 18 : 0))
//   capture == the selected viewport in Presentation mode (1440x900 default),
//   Full Page returns the capture unwrapped — no chrome, no background fill,
//   scale factor multiplies the capture only,
//   background colour paints the outer band, frame fill is #111827 (light) /
//   #0f172a (dark), and URL mode adds a "Source: Reconstructed from URL" row.
//
// `expectDownload`'s 4-byte magic sniff passes all of these trivially; the
// dimension and pixel parsing below is what actually bites.

/** Default viewport preset (desktop1440) and default chrome, as measured. */
const VIEWPORT = { width: 1440, height: 900 };
/** 2 * (padding 32 + shadow 32), device frame off. */
const DEFAULT_CHROME = 128;

const RED_BLOCK = '<div style="width:300px;height:300px;background:#ff0000"></div>';
const GREEN_BLOCK =
  '<div style="width:300px;height:300px;background:#00ff00"></div>';

/**
 * The error banner carries no role or test id, so the only structural handle is
 * its inline style. Exact wording is asserted separately for the three messages
 * this feature intends to show.
 */
const BANNER = 'div[style*="239, 68, 68"]';

/**
 * Non-blocking banner read. A `locator.textContent()` on an absent element waits
 * by default with no timeout, so polling it inside `expect.poll` freezes the
 * loop — this returns null immediately instead.
 */
function bannerText(page: Page): Promise<string | null> {
  return page.evaluate((selector) => {
    const node = document.querySelector(selector);
    return node ? (node.textContent || "").trim() : null;
  }, BANNER);
}

function pngDims(buf: Buffer): { width: number; height: number } {
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

/** Walk JPEG markers to the start-of-frame segment that carries the size. */
function jpegDims(buf: Buffer): { width: number; height: number } {
  let off = 2;
  while (off + 4 < buf.length) {
    if (buf[off] !== 0xff) {
      off += 1;
      continue;
    }
    const marker = buf[off + 1]!;
    const length = buf.readUInt16BE(off + 2);
    const isSof =
      marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
    if (isSof) {
      return {
        height: buf.readUInt16BE(off + 5),
        width: buf.readUInt16BE(off + 7),
      };
    }
    off += 2 + length;
  }
  throw new Error("no JPEG start-of-frame marker found");
}

/** The encoder emits VP8X for these rasters; parse its 24-bit canvas size. */
function webpDims(buf: Buffer): { width: number; height: number } {
  const fourcc = buf.subarray(12, 16).toString("ascii");
  if (fourcc !== "VP8X") {
    throw new Error(`unexpected WebP chunk ${fourcc}, expected VP8X`);
  }
  return {
    width: 1 + buf.readUIntLE(24, 3),
    height: 1 + buf.readUIntLE(27, 3),
  };
}

async function decodePngPixels(
  page: Page,
  filePath: string,
  points: Array<[number, number]>,
): Promise<string[]> {
  const base64 = fs.readFileSync(filePath).toString("base64");
  return page.evaluate(
    async ({ data, pts }) => {
      const binary = atob(data);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) {
        bytes[i] = binary.charCodeAt(i);
      }
      const bitmap = await createImageBitmap(
        new Blob([bytes], { type: "image/png" }),
      );
      const canvas = document.createElement("canvas");
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const context = canvas.getContext("2d")!;
      context.drawImage(bitmap, 0, 0);
      return pts.map(([x, y]) => {
        const pixel = context.getImageData(x, y, 1, 1).data;
        return `#${[pixel[0], pixel[1], pixel[2]]
          .map((value) => (value ?? 0).toString(16).padStart(2, "0"))
          .join("")}`;
      });
    },
    { data: base64, pts: points },
  );
}

/** Count pixels of one exact colour in a lossless PNG (position independent,
 *  so a reflowed test document cannot shift the claim). */
async function countPngColor(
  page: Page,
  filePath: string,
  rgb: [number, number, number],
): Promise<number> {
  const base64 = fs.readFileSync(filePath).toString("base64");
  return page.evaluate(
    async ({ data, color }) => {
      const binary = atob(data);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) {
        bytes[i] = binary.charCodeAt(i);
      }
      const bitmap = await createImageBitmap(
        new Blob([bytes], { type: "image/png" }),
      );
      const canvas = document.createElement("canvas");
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const context = canvas.getContext("2d")!;
      context.drawImage(bitmap, 0, 0);
      const { data: pixels } = context.getImageData(
        0,
        0,
        bitmap.width,
        bitmap.height,
      );
      let hits = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        if (
          pixels[i] === color[0] &&
          pixels[i + 1] === color[1] &&
          pixels[i + 2] === color[2]
        ) {
          hits += 1;
        }
      }
      return hits;
    },
    { data: base64, color: rgb },
  );
}

/** Read the on-screen preview canvas, so file == canvas can be compared. */
function previewCanvas(page: Page): Promise<string> {
  return page.evaluate(() => {
    const canvas = document.querySelector("canvas");
    return canvas ? `${canvas.width}x${canvas.height}` : "none";
  });
}

/**
 * The renderer re-captures 260 ms after any input change, so a canvas read
 * mid-debounce is a stale number. Poll until the size repeats four times before
 * exporting; every dimension claim in this file depends on that.
 */
async function settledCanvas(page: Page): Promise<string> {
  let last = "";
  let stable = 0;
  await expect
    .poll(
      async () => {
        const dims = await previewCanvas(page);
        if (dims === last) {
          stable += 1;
        } else {
          stable = 0;
          last = dims;
        }
        return stable >= 3 ? last : "pending";
      },
      { timeout: 150_000, message: "preview canvas settled" },
    )
    .not.toBe("pending");
  return last;
}

/** Rows the metadata card renders when no capture exists yet: "Image size" is
 *  present with a "-" value, "Source" is absent entirely. */
async function metadataRows(
  page: Page,
): Promise<Record<string, string | null>> {
  return page.evaluate(() => {
    const wanted = [
      "Image size",
      "Viewport",
      "Capture",
      "Scale",
      "Source",
    ];
    const rows: Record<string, string | null> = {};
    [...document.querySelectorAll("p")].forEach((node) => {
      const label = (node.textContent || "").trim();
      if (wanted.includes(label)) {
        rows[label] = node.nextElementSibling?.textContent?.trim() ?? null;
      }
    });
    return rows;
  });
}

// `RangeField` owns the caption→input association (PG-36 measured it at the
// owner), so these reach the slider by its visible name.
const paddingField = (page: Page) =>
  page.getByLabel("Presentation padding", { exact: true });

const scaleField = (page: Page) =>
  page.getByLabel("Scale factor", { exact: true });

const colorField = (page: Page) => page.locator('input[type="color"]');

const toggle = (page: Page, name: RegExp) =>
  page.getByRole("switch", { name });

/**
 * Export one format from the settled canvas. The single-flight lock releases
 * only after the download event reaches Playwright, so callers that export
 * twice in a row must let it go first — otherwise the second click is (by
 * design) dropped and the wait reads as a hang.
 */
async function exportRaster(page: Page, label: "PNG" | "JPG" | "WEBP") {
  const canvas = await settledCanvas(page);
  const download = await expectDownload(
    page,
    () =>
      page.getByRole("button", { name: label, exact: true }).first().click(),
    { extension: label.toLowerCase() },
  );
  const filePath = (await download.path())!;
  await page.waitForTimeout(300);
  return {
    buf: fs.readFileSync(filePath),
    filePath,
    name: download.suggestedFilename(),
    canvas,
  };
}

async function openFragmentMode(page: Page, markup: string): Promise<void> {
  await page.goto(appUrl("/html-to-image"));
  const markupBox = page.getByLabel("HTML Markup");
  await expect(markupBox).toBeVisible();
  await markupBox.fill(markup);
}

test.describe("html-to-image exported raster", () => {
  test("the PNG is the preview canvas: bytes, metadata row and content agree", async ({
    page,
  }) => {
    test.setTimeout(240_000);
    trackErrors(page);
    await openFragmentMode(page, RED_BLOCK);

    const file = await exportRaster(page, "PNG");
    const dims = pngDims(file.buf);
    const rows = await metadataRows(page);

    expect(file.name).toMatch(/^html_capture_\d{10}\.png$/);
    // Three independent readings of the same truth.
    expect(file.canvas, "preview canvas").toBe(
      `${dims.width}x${dims.height}`,
    );
    expect(rows["Image size"], "metadata row").toBe(
      `${dims.width} x ${dims.height}`,
    );
    expect(dims).toEqual({
      width: VIEWPORT.width + DEFAULT_CHROME,
      height: VIEWPORT.height + DEFAULT_CHROME,
    });
    expect(rows["Viewport"]).toBe("1440 x 900");
    expect(rows["Capture"]).toBe("Presentation");
    expect(rows["Scale"]).toBe("1x");
    // Fragment mode has no source URL to report.
    expect(rows["Source"]).toBeUndefined();

    // Chrome is 2*(32 padding + 32 shadow) = 64 px of offset, so the 300x300
    // block occupies file pixels 64..364.
    const pixels = await decodePngPixels(page, file.filePath, [
      [0, 0],
      [200, 200],
      [600, 600],
    ]);
    expect(pixels[0], "outer band = presentation background").toBe("#f8fafc");
    expect(pixels[1], "inside the markup block").toBe("#ff0000");
    expect(pixels[2], "outside the markup block").toBe("#f8fafc");
    // Position-independent confirmation that the raster carries the block, not
    // just that one sampled point happens to be red.
    expect(
      await countPngColor(page, file.filePath, [255, 0, 0]),
      "300x300 block painted",
    ).toBeGreaterThanOrEqual(90_000);
  });

  test("a markup change re-renders and the next export carries the new content", async ({
    page,
  }) => {
    test.setTimeout(240_000);
    trackErrors(page);
    await openFragmentMode(page, RED_BLOCK);
    const first = await exportRaster(page, "PNG");
    const firstPixels = await decodePngPixels(page, first.filePath, [
      [200, 200],
    ]);

    await page.getByLabel("HTML Markup").fill(GREEN_BLOCK);
    const second = await exportRaster(page, "PNG");
    const secondPixels = await decodePngPixels(page, second.filePath, [
      [200, 200],
    ]);

    expect(firstPixels[0]).toBe("#ff0000");
    expect(secondPixels[0], "export must not be the stale canvas").toBe(
      "#00ff00",
    );
    expect(
      await countPngColor(page, second.filePath, [0, 255, 0]),
      "re-export carries the new block",
    ).toBeGreaterThanOrEqual(90_000);
    expect(
      await countPngColor(page, second.filePath, [255, 0, 0]),
      "no red left from the previous capture",
    ).toBe(0);
    expect(second.name).not.toBe(first.name);
  });

  test("the gate closes for the debounce, so the instant the button enables the artifact is current", async ({
    page,
  }) => {
    test.setTimeout(240_000);
    trackErrors(page);
    await openFragmentMode(page, RED_BLOCK);

    const png = page.getByRole("button", { name: "PNG", exact: true }).first();
    await expect(png).toBeEnabled();

    await page.getByLabel("HTML Markup").fill(GREEN_BLOCK);
    // The user-facing half of the fix. `settledCanvas` above can only see the
    // *size* of the preview, and both documents paint 1568x1028, which is how a
    // 260 ms stale window survived every dimension claim in this file. Measured
    // before the gate: the control was enabled for the whole window and a click
    // at fill+0..300 ms returned the previous document 4/4 times.
    await expect(png, "disabled while the debounced render is owed").toBeDisabled();

    await expect(png, "enabled by the render that produced the artifact").toBeEnabled();
    const download = await expectDownload(page, () => png.click(), {
      extension: "png",
    });
    const filePath = (await download.path())!;
    expect(
      await countPngColor(page, filePath, [0, 255, 0]),
      "the frame the button advertised",
    ).toBeGreaterThanOrEqual(90_000);
    expect(
      await countPngColor(page, filePath, [255, 0, 0]),
      "not the frame before it",
    ).toBe(0);
  });

  test("zero chrome leaves exactly the viewport raster", async ({ page }) => {
    test.setTimeout(240_000);
    trackErrors(page);
    await openFragmentMode(page, RED_BLOCK);

    await paddingField(page).press("Home");
    await toggle(page, /Shadow/).click();
    const file = await exportRaster(page, "PNG");
    const dims = pngDims(file.buf);

    expect(dims).toEqual({ width: VIEWPORT.width, height: VIEWPORT.height });
    expect(await metadataRows(page)).toMatchObject({
      "Image size": "1440 x 900",
      Capture: "Presentation",
    });
    const pixels = await decodePngPixels(page, file.filePath, [
      [0, 0],
      [150, 150],
    ]);
    expect(pixels[0], "background fill, no offset").toBe("#f8fafc");
    expect(pixels[1], "capture starts at the origin").toBe("#ff0000");
  });

  test("device frame adds 2x18 px per axis and paints its own fill", async ({
    page,
  }) => {
    test.setTimeout(240_000);
    trackErrors(page);
    await openFragmentMode(page, RED_BLOCK);

    await paddingField(page).press("Home");
    await toggle(page, /Shadow/).click();
    const bare = await exportRaster(page, "PNG");

    await toggle(page, /Device Frame/).click();
    const framed = await exportRaster(page, "PNG");
    const bareDims = pngDims(bare.buf);
    const framedDims = pngDims(framed.buf);

    expect(framedDims.width - bareDims.width).toBe(36);
    expect(framedDims.height - bareDims.height).toBe(36);

    // offset is shadow 0 + padding 0 + frame 18, so the frame band is 18 wide
    // and the capture starts at (18, 18).
    const pixels = await decodePngPixels(page, framed.filePath, [
      [0, 0],
      [8, 8],
      [150, 150],
    ]);
    expect(pixels[1], "frame band fill (light theme)").toBe("#111827");
    expect(pixels[2], "capture inside the frame").toBe("#ff0000");
  });

  test("scale factor doubles the capture and leaves chrome unchanged", async ({
    page,
  }) => {
    test.setTimeout(300_000);
    trackErrors(page);
    await openFragmentMode(page, RED_BLOCK);

    await scaleField(page).press("End");
    const file = await exportRaster(page, "PNG");
    const dims = pngDims(file.buf);

    expect(dims).toEqual({
      width: VIEWPORT.width * 2 + DEFAULT_CHROME,
      height: VIEWPORT.height * 2 + DEFAULT_CHROME,
    });
    expect(await metadataRows(page)).toMatchObject({
      "Image size": "3008 x 1928",
      Scale: "2x",
    });
  });

  test("PNG, JPG and WEBP of one settled capture agree on dimensions", async ({
    page,
  }) => {
    test.setTimeout(300_000);
    trackErrors(page);
    await openFragmentMode(page, RED_BLOCK);

    const png = await exportRaster(page, "PNG");
    const jpg = await exportRaster(page, "JPG");
    const webp = await exportRaster(page, "WEBP");

    const sizes = {
      png: pngDims(png.buf),
      jpg: jpegDims(jpg.buf),
      webp: webpDims(webp.buf),
    };
    expect(sizes).toEqual({
      png: { width: 1568, height: 1028 },
      jpg: { width: 1568, height: 1028 },
      webp: { width: 1568, height: 1028 },
    });
    // `downloadCanvas` appends the extension itself; the unix-second stem is
    // per-call, so only the shape is shared.
    expect(png.name).toMatch(/^html_capture_\d{10}\.png$/);
    expect(jpg.name).toMatch(/^html_capture_\d{10}\.jpg$/);
    expect(webp.name).toMatch(/^html_capture_\d{10}\.webp$/);
    expect(jpg.buf.length, "jpg is lossy, so it is smaller").toBeLessThan(
      png.buf.length,
    );
    expect(webp.buf.length).toBeLessThan(jpg.buf.length);
  });

  test("Full Page drops the chrome and ignores the presentation colour", async ({
    page,
  }) => {
    test.setTimeout(300_000);
    trackErrors(page);
    await openFragmentMode(page, RED_BLOCK);

    await toggle(page, /Full Page/).click();
    const plain = await exportRaster(page, "PNG");
    const plainDims = pngDims(plain.buf);

    expect(plainDims).toEqual({ width: VIEWPORT.width, height: VIEWPORT.height });
    expect(await metadataRows(page)).toMatchObject({ Capture: "Full page" });

    // The chrome that only applies to a wrapped background is switched off in
    // this mode: the colour input and both toggles are inert. Padding is a
    // viewport control and stays enabled, so it is the strongest invariance
    // probe — max padding must still not move the raster.
    await expect(colorField(page)).toBeDisabled();
    await expect(toggle(page, /Shadow/)).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    await expect(toggle(page, /Device Frame/)).toHaveAttribute(
      "aria-disabled",
      "true",
    );

    await paddingField(page).press("End");
    const padded = await exportRaster(page, "PNG");
    expect(pngDims(padded.buf)).toEqual(plainDims);
    const pixels = await decodePngPixels(page, plain.filePath, [[0, 0]]);
    expect(pixels[0], "no background fill in Full Page").toBe("#000000");
  });

  test("URL mode captures a same-origin document and labels its source", async ({
    page,
  }) => {
    test.setTimeout(300_000);
    trackErrors(page);
    const docUrl = "**/cimagen/html-to-image-spec-doc.html";
    await page.route(docUrl, (route) =>
      route.fulfill({
        status: 200,
        contentType: "text/html",
        // The renderability diagnostics reject a document with no text and no
        // content nodes, so this stub carries a heading, a paragraph and a
        // 300x300 block — enough to be judged renderable, and a colour that can
        // only have come from the fetched markup.
        body: `<!doctype html><html><head><meta charset="utf-8"></head>` +
          `<body style="background:#ffffff;margin:0">` +
          `<h1>Spec document</h1>` +
          `<p>Served from the test so the URL path is exercised offline.</p>` +
          `<div style="width:300px;height:300px;background:#ff0000"></div>` +
          `</body></html>`,
      }),
    );

    await page.goto(appUrl("/html-to-image"));
    await page.getByRole("button", { name: "URL" }).click();
    const urlBox = page.locator('input[type="url"]');
    await expect(urlBox).toBeVisible();
    // Start from an empty URL so the sample's fragment render cannot be
    // mistaken for a successful fetch.
    await urlBox.fill("");
    await expect
      .poll(async () => (await metadataRows(page))["Image size"] ?? "-", {
        timeout: 60_000,
      })
      .toBe("-");

    const origin = new URL(page.url()).origin;
    await urlBox.fill(`${origin}/cimagen/html-to-image-spec-doc.html`);
    // Report the banner inside the polling value so a rejected document fails
    // with its reason rather than with an empty string.
    await expect
      .poll(
        async () => {
          const rows = await metadataRows(page);
          if (rows["Source"]) {
            return rows["Source"];
          }
          const reason = await bannerText(page);
          return reason ? `banner: ${reason}` : "pending";
        },
        { timeout: 150_000, message: "URL capture finished" },
      )
      .toBe("Reconstructed from URL");

    const file = await exportRaster(page, "PNG");
    const dims = pngDims(file.buf);
    expect(dims).toEqual({
      width: VIEWPORT.width + DEFAULT_CHROME,
      height: VIEWPORT.height + DEFAULT_CHROME,
    });
    expect(await metadataRows(page)).toMatchObject({
      "Image size": `${dims.width} x ${dims.height}`,
    });
    // Position-free proof of which document was painted: only the fetched
    // markup carries #ff0000, and the band is still the tool's own background.
    expect(
      await countPngColor(page, file.filePath, [255, 0, 0]),
      "fetched markup reached the raster",
    ).toBeGreaterThanOrEqual(90_000);
    expect(
      await countPngColor(page, file.filePath, [255, 255, 255]),
      "the fetched document's own background",
    ).toBeGreaterThan(0);
    expect(await decodePngPixels(page, file.filePath, [[0, 0]])).toEqual([
      "#f8fafc",
    ]);
    await page.unroute(docUrl);
  });

  test("URL failure branches report the fetch outcome and keep export disabled", async ({
    page,
  }) => {
    test.setTimeout(300_000);
    // Deliberately no expectClean: the renderer logs each rejected capture with
    // console.error, and a stubbed 404/aborted request is browser noise the user
    // never sees. The claims here are the banner, the empty metadata and the
    // disabled export.
    const origin = "http://localhost:4611";
    const cases: Array<{
      pattern: string;
      value: string;
      message: string;
      respond: "404" | "empty" | "abort";
    }> = [
      {
        pattern: "**/cimagen/html-to-image-spec-404.html",
        value: `${origin}/cimagen/html-to-image-spec-404.html`,
        message: "Failed to fetch page HTML (404).",
        respond: "404",
      },
      {
        pattern: "**/cimagen/html-to-image-spec-empty.html",
        value: `${origin}/cimagen/html-to-image-spec-empty.html`,
        message: "Fetched URL returned an empty HTML document.",
        respond: "empty",
      },
      {
        pattern: "**/cimagen/html-to-image-spec-abort.html",
        value: `${origin}/cimagen/html-to-image-spec-abort.html`,
        message:
          "This URL could not be fetched from the browser. Many external sites block client-side HTML capture with CORS restrictions. Use a CORS-enabled page, same-origin URL, or paste raw HTML instead.",
        respond: "abort",
      },
    ];

    for (const testCase of cases) {
      await page.route(testCase.pattern, (route) => {
        if (testCase.respond === "abort") {
          return route.abort();
        }
        return route.fulfill({
          status: testCase.respond === "404" ? 404 : 200,
          contentType: "text/html",
          body: testCase.respond === "404" ? "<html><body>x</body></html>" : "   ",
        });
      });

      // A fresh page per case: the banner from the previous render stays in the
      // DOM until a new one settles, so a shared page reports stale text.
      await page.goto(appUrl("/html-to-image"));
      await page.getByRole("button", { name: "URL" }).click();
      const urlBox = page.locator('input[type="url"]');
      await urlBox.fill("");
      await expect
        .poll(async () => (await metadataRows(page))["Image size"] ?? "-", {
          timeout: 60_000,
        })
        .toBe("-");

      await urlBox.fill(testCase.value);
      await expect(
        page.getByText(testCase.message, { exact: true }),
      ).toBeVisible({ timeout: 150_000 });
      const rows = await metadataRows(page);
      expect(rows["Image size"], "no raster was produced").toBe("-");
      expect(rows["Source"], "a failed fetch is not a source").toBeUndefined();
      await expect(
        page.getByRole("button", { name: "PNG", exact: true }).first(),
      ).toBeDisabled();
      await page.unroute(testCase.pattern);
    }

    // B16 closed the wording gap this block used to characterise: the scheme gate
    // now reads the raw input, so the feature's own message surfaces instead of
    // the browser's `Failed to construct 'URL'` TypeError. Pinned by text here
    // and across the whole scheme/host table by the spec below.
    await page.goto(appUrl("/html-to-image"));
    await page.getByRole("button", { name: "URL" }).click();
    await page.locator('input[type="url"]').fill("javascript:alert(1)");
    await expect(
      page.getByText("Only http and https URLs are supported.", {
        exact: true,
      }),
    ).toBeVisible({ timeout: 150_000 });
    expect((await metadataRows(page))["Image size"]).toBe("-");
    await expect(
      page.getByRole("button", { name: "PNG", exact: true }).first(),
    ).toBeDisabled();
  });

  test("URL branch refuses a non-http scheme or an incomplete address, before fetching, and keeps every host form", async ({
    page,
  }) => {
    test.setTimeout(420_000);
    // Deliberately no trackErrors: each rejected capture is console.error'd by
    // the renderer, which is noise the user never sees. The claims are the
    // banner text, the absence of a network attempt, and the raster dims.
    //
    // Before B16, `normalizeUrlInput` prefixed `https://` first and the gate
    // parsed the result, so a scheme input was never refused: `ftp://h/p` became
    // `https://ftp//h/p` and rendered a page for a host the user never typed.
    // Both arms of that table are pinned: refused shapes must not touch the
    // network, accepted shapes must still fetch and paint.
    //
    // B20 is the same failure with the *separator* mistyped instead of the
    // scheme: `https:\host\path` is not recognised by `^https?:\/\//`, so it too
    // was prefixed and WHATWG read the typed scheme as the hostname. The route
    // below therefore also claims those hosts, so a missing refusal shows up as
    // a recorded attempt instead of a real DNS lookup.
    const SENTINEL = "html-to-image-b16.probe.invalid";
    const INCOMPLETE_MESSAGE =
      "Enter a complete web address, such as https://example.com/page.";
    // Hosts the prefixer invents from a mistyped separator — never a real target.
    const BOGUS_HOSTS = ["https://https/", "https://http/", "https://host/"];
    const attempted: string[] = [];
    await page.route(
      (url) =>
        url.href.includes(SENTINEL) ||
        url.href.includes("localhost:8123/") ||
        url.href.includes("127.0.0.1:8124/") ||
        BOGUS_HOSTS.some((bogus) => url.href.startsWith(bogus)),
      (route) => {
        attempted.push(route.request().url());
        return route.fulfill({
          status: 200,
          contentType: "text/html",
          // Renderable per the spec above: an accepted arm must be able to
          // reach a raster, not just a "too little content" rejection.
          body:
            `<!doctype html><html><head><meta charset="utf-8"></head>` +
            `<body style="background:#ffffff;margin:0">` +
            `<h1>Scheme gate document</h1>` +
            `<p>Served offline so the URL branch is exercised without a network.</p>` +
            RED_BLOCK +
            `</body></html>`,
        });
      },
    );

    const refused = [
      "javascript:alert(1)",
      "data:text/html,<h1>hi</h1>",
      "file:///etc/hosts",
      `ftp://${SENTINEL}/page`,
      `mailto:nobody@${SENTINEL}`,
      `gopher://${SENTINEL}/page`,
      "chrome-extension://abc/page",
    ];

    for (const input of refused) {
      attempted.length = 0;
      await page.goto(appUrl("/html-to-image"));
      await page.getByRole("button", { name: "URL" }).click();
      await page.locator('input[type="url"]').fill(input);
      await expect(
        page.getByText("Only http and https URLs are supported.", {
          exact: true,
        }),
      ).toBeVisible({ timeout: 60_000 });
      // A late attempt would still land in `attempted`, so give it the window.
      await page.waitForTimeout(1_500);
      expect(attempted, `nothing is fetched for ${input}`).toEqual([]);
      expect((await metadataRows(page))["Image size"]).toBe("-");
      await expect(
        page.getByRole("button", { name: "PNG", exact: true }).first(),
      ).toBeDisabled();
    }

    // The address-shape limb (B20). Each of these used to be *fetched*: the
    // prefixer turned the typed `https:` (or the leading backslash) into the
    // hostname, and the tool painted whatever answered. Measured before the fix
    // at the browser — `https:\host\path` issued GET https://https/host/path.
    const BS = "\\";
    const refusedAddresses = [
      `https:${BS}host${BS}path`,
      `http:${BS}${SENTINEL}${BS}x`,
      `HTTPS:${BS}UPPER${BS}case`,
      `https:${BS}${BS}a${BS}b`,
      `${BS}host${BS}path`,
      `${BS}${BS}host${BS}share`,
      "https:host",
    ];

    for (const input of refusedAddresses) {
      attempted.length = 0;
      await page.goto(appUrl("/html-to-image"));
      await page.getByRole("button", { name: "URL" }).click();
      await page.locator('input[type="url"]').fill(input);
      await expect(
        page.getByText(INCOMPLETE_MESSAGE, { exact: true }),
      ).toBeVisible({ timeout: 60_000 });
      await page.waitForTimeout(1_500);
      expect(attempted, `nothing is fetched for ${input}`).toEqual([]);
      expect((await metadataRows(page))["Image size"]).toBe("-");
      await expect(
        page.getByRole("button", { name: "PNG", exact: true }).first(),
      ).toBeDisabled();
    }

    // The gate's other boundary, measured rather than assumed: a *dotted*
    // candidate is read as a host, so `host:user/repo` is not refused as a
    // scheme. B16 fixed the scheme wording; these shapes reach the URL parser
    // and fail there. B20 replaced V8's `Failed to construct 'URL'` text with
    // the feature's own message — the arm still asserts the original claims
    // (no fetch, no raster) and now names the wording too.
    const SCHEME_MESSAGE = "Only http and https URLs are supported.";
    const malformed = [
      "https://",
      `${SENTINEL}:user/repo`,
      "https://host:99999/x",
    ];

    for (const input of malformed) {
      attempted.length = 0;
      await page.goto(appUrl("/html-to-image"));
      await page.getByRole("button", { name: "URL" }).click();
      await page.locator('input[type="url"]').fill(input);
      await expect(page.locator(BANNER)).toHaveCount(1, { timeout: 60_000 });
      const reason = await bannerText(page);
      expect(reason, `app wording for ${input}`).toBe(INCOMPLETE_MESSAGE);
      expect(reason, `not the scheme gate for ${input}`).not.toBe(
        SCHEME_MESSAGE,
      );
      await page.waitForTimeout(1_500);
      expect(attempted, `nothing is fetched for ${input}`).toEqual([]);
      expect((await metadataRows(page))["Image size"]).toBe("-");
    }

    const accepted: Array<{ input: string; fetched: string }> = [
      { input: `http://${SENTINEL}/page`, fetched: `http://${SENTINEL}/page` },
      // Case-insensitive: the scheme test runs on the lowercased candidate.
      { input: `HTTP://${SENTINEL}/page`, fetched: `http://${SENTINEL}/page` },
      { input: `  http://${SENTINEL}/page  `, fetched: `http://${SENTINEL}/page` },
      { input: `//${SENTINEL}/page`, fetched: `https://${SENTINEL}/page` },
      // `host:port` is the RFC 3986 §4.2 ambiguity the scheme scan must not eat:
      // refusing it would break an input this tool served before the fix.
      {
        input: `${SENTINEL}:8080/page`,
        fetched: `https://${SENTINEL}:8080/page`,
      },
      // A dotted candidate with an empty port: `https://host:/page` parses, so
      // this rendered before the fix too. It is the arm that makes the
      // dotted-candidate rule load-bearing rather than decorative.
      { input: `${SENTINEL}:/page`, fetched: `https://${SENTINEL}/page` },
      // A digit-initial candidate never matches a scheme at all.
      {
        input: "127.0.0.1:8124/page",
        fetched: "https://127.0.0.1:8124/page",
      },
      { input: "localhost:8123/page", fetched: "https://localhost:8123/page" },
      // One slash is NOT read as an authority: measured, `new URL` resolves
      // `https:/host/path` against the base, i.e. a same-origin request for
      // `/host/path`. The gate repairs it to the host the user meant. The old
      // prefixer fetched host `https` instead.
      { input: `https:/${SENTINEL}/page`, fetched: `https://${SENTINEL}/page` },
    ];

    for (const testCase of accepted) {
      attempted.length = 0;
      await page.goto(appUrl("/html-to-image"));
      await page.getByRole("button", { name: "URL" }).click();
      await page.locator('input[type="url"]').fill(testCase.input);
      const captured = `${VIEWPORT.width + DEFAULT_CHROME} x ${
        VIEWPORT.height + DEFAULT_CHROME
      }`;
      await expect
        .poll(
          async () => {
            const reason = await bannerText(page);
            if (reason) {
              return `banner: ${reason}`;
            }
            return (await metadataRows(page))["Image size"] ?? "-";
          },
          { timeout: 60_000, message: `accepted ${testCase.input}` },
        )
        .toBe(captured);
      expect(
        attempted,
        `exactly one fetch for ${testCase.input}`,
      ).toContain(testCase.fetched);
    }

    // The other B16 premise: `"Enter a URL to render."` stays unreachable from
    // the UI, because the renderer returns on an empty input before fetching.
    // Unchanged by the fix — recorded so the next reader re-measures, not guesses.
    attempted.length = 0;
    await page.goto(appUrl("/html-to-image"));
    await page.getByRole("button", { name: "URL" }).click();
    await page.locator('input[type="url"]').fill("   ");
    await page.waitForTimeout(3_000);
    expect(await bannerText(page), "no banner for empty input").toBeNull();
    expect(attempted, "no fetch for empty input").toEqual([]);
    expect((await metadataRows(page))["Image size"]).toBe("-");
  });
});
