import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import { appUrl, realErrors, trackErrors } from "../helpers/app";
import { downloadBytes, fingerprintImage } from "../helpers/artifact";

const here = path.dirname(fileURLToPath(import.meta.url));
const SPLASH_FIXTURE = path.join(here, "..", "fixtures", "splash-target.png");

/**
 * The per-tool contract for `/color-splash`.
 *
 * The fixture is two flat halves: red (220, 38, 38) — exactly the
 * default target — and blue (37, 99, 235). Under the default settings
 * the red half must survive untouched and the blue half must land on
 * its Rec. 601 luminance, 96, on all three channels. The export keeps
 * the source's 100 × 100 size.
 */

async function previewPixel(
  page: import("@playwright/test").Page,
  x: number,
  y: number,
): Promise<number[]> {
  return page.evaluate(
    ({ px, py }: { px: number; py: number }) => {
      const canvases = Array.from(document.querySelectorAll("canvas"));
      const preview = canvases.find(
        (canvas) => canvas.width === 100 && canvas.height === 100,
      );
      // A sentinel, not a throw: expect.poll retries on a mismatched
      // value but fails immediately when the polled function throws, so
      // throwing here turned the 30s wait into a single-shot race against
      // the preview's debounced render — green on a slow machine, red on
      // a fast CI runner.
      if (!preview) return [-1, -1, -1, -1];
      const context = preview.getContext("2d");
      if (!context) throw new Error("no 2d context");
      return Array.from(context.getImageData(px, py, 1, 1).data);
    },
    { px: x, py: y },
  );
}

test.describe("color-splash: the tool surface", () => {
  test("the default target keeps red and greys blue at luminance 96", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const errors = trackErrors(page);
    await page.goto(appUrl("/color-splash"), {
      waitUntil: "domcontentloaded",
    });
    await expect(page.getByText("color-splash-preview")).toBeVisible({
      timeout: 20_000,
    });

    await page.locator('input[type="file"]').setInputFiles(SPLASH_FIXTURE);

    await expect
      .poll(() => previewPixel(page, 25, 50), { timeout: 30_000 })
      .toEqual([220, 38, 38, 255]);
    await expect
      .poll(() => previewPixel(page, 75, 50), { timeout: 30_000 })
      .toEqual([96, 96, 96, 255]);

    const pngButton = page.getByRole("button", { name: "PNG", exact: true });
    await expect(pngButton).toBeEnabled();
    const png = await downloadBytes(page, () => pngButton.click(), {
      extension: "png",
    });
    const print = await fingerprintImage(page, png.bytes);
    expect([print.width, print.height]).toEqual([100, 100]);

    expect(realErrors(errors), "no console or network failures").toEqual([]);
  });
});
