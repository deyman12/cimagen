import { expect, test, type Page } from "@playwright/test";
import { appUrl, FIXTURES, realErrors, trackErrors } from "../helpers/app";
import { uploadImage } from "../helpers/upload";

// B13 — export concurrency gate for the async-emission handlers.
//
// Each row drives one export control twice over: three clicks inside a single
// task must collapse to one artifact (the guard), and a later click must still
// produce one (the release). Both halves are needed — a lock that never opens
// again also settles at exactly one file.
//
// A tool is in this class when its artifact is emitted asynchronously (an
// `await` chain or a `canvas.toBlob` callback) AND its re-entry guard is a
// React state value: the flag only commits after the click handler returns, so
// a second click landing in the same task reads `false` and starts a second
// full encode. This spec clicks each control THREE TIMES inside one
// `locator.evaluate`, which is the smallest thing that distinguishes a real
// guard from a decorative one, and asserts the download stream settles at one
// file.
//
// Run against the pre-fix build this file fails on every row with
// `settled after 3 downloads` — that is the per-tool measurement the roadmap
// asks for ("measure each tool before changing it"), not a broken expectation.
//
// Out of class, and absent here on purpose: the fixed-size creator tools that
// emit synchronously (Phase 25 covers the ones with an async branch), and the
// four ref-guarded tools (html, pdf, metadata-clean, ico) which already hold.

type Row = {
  /** feature + handler, so a failure names the code path, not the page. */
  id: string;
  route: string;
  /** Exact accessible name of the control the user clicks. */
  label: string;
  /** Expected `suggestedFilename()` shape for one emission. */
  name: RegExp;
  /** Budget for the control to reach enabled; ML tools need the extra. */
  readyMs?: number;
  prep: (page: Page) => Promise<void>;
};

/** Upload the small deterministic fixture and let the preview produce a result. */
async function uploadSmall(page: Page): Promise<void> {
  await uploadImage(page, FIXTURES.smallImage);
}

const ROWS: Row[] = [
  {
    id: "image-upscaler.exportUpscaledImage",
    route: "/image-upscaler",
    label: "PNG",
    name: /^upscale_\d+\.png$/,
    readyMs: 300_000,
    prep: uploadSmall,
  },
  {
    id: "background-remover.exportImage",
    route: "/background-remover",
    label: "PNG",
    name: /^background_remove_\d+\.png$/,
    readyMs: 300_000,
    prep: uploadSmall,
  },
  {
    id: "face-blur.exportImage",
    route: "/face-blur",
    label: "PNG",
    name: /^face_blur_\d+\.png$/,
    readyMs: 300_000,
    // Blurring needs a detected face; the small synthetic image has none.
    prep: (page) => uploadImage(page, FIXTURES.facePhoto),
  },
  {
    id: "image-to-line-art.exportLineArt",
    route: "/image-to-line-art",
    label: "PNG",
    name: /^line_art_\d+\.png$/,
    prep: uploadSmall,
  },
  {
    id: "advanced-cropper.handleExport",
    route: "/advanced-cropper",
    label: "PNG",
    name: /^crop_\d+\.png$/,
    prep: uploadSmall,
  },
  {
    id: "app-icon-generator.handleExport",
    route: "/app-icon-generator",
    label: "Download ZIP",
    name: /^app-icons-\d+\.zip$/,
    prep: uploadSmall,
  },
  {
    id: "watermark-tool.exportSingle",
    route: "/watermark-tool",
    // The header button; the batch panel's "Export Image" is the same handler.
    label: "Export",
    name: /^watermark_\d+\.png$/,
    prep: async (page) => {
      await page.locator('input[type="file"][multiple]').setInputFiles(FIXTURES.smallImage);
      await expect(page.locator(".animate-spin")).toHaveCount(0, { timeout: 60_000 });
    },
  },
  {
    id: "watermark-tool.exportBatch",
    route: "/watermark-tool",
    label: "Export ZIP",
    name: /^watermark_\d+\.zip$/,
    prep: async (page) => {
      await page
        .locator('input[type="file"][multiple]')
        .setInputFiles([FIXTURES.smallImage, FIXTURES.textImage]);
      await expect(page.locator(".animate-spin")).toHaveCount(0, { timeout: 60_000 });
    },
  },
  {
    id: "image-to-ansi-art.downloadPreviewImage",
    route: "/image-to-ansi-art",
    label: "Download PNG Preview",
    name: /^ansi_art_\d+\.png$/,
    prep: uploadSmall,
  },
  {
    id: "image-to-ascii.downloadImage",
    route: "/image-to-ascii",
    label: "PNG",
    name: /^ascii_\d+\.png$/,
    prep: uploadSmall,
  },
  {
    id: "image-to-emoji-mosaic.downloadImage",
    route: "/image-to-emoji-mosaic",
    label: "PNG",
    name: /^emoji_mosaic_\d+\.png$/,
    prep: uploadSmall,
  },
  {
    id: "image-to-pixel.exportFormat",
    route: "/image-to-pixel",
    label: "PNG",
    name: /^pixel_\d+\.png$/,
    prep: uploadSmall,
  },
  {
    id: "lowres-generator.handleExport",
    route: "/lowres-generator",
    label: "PNG",
    // Emitted from a `canvas.toBlob` callback, not an `await` chain.
    name: /^lowres-small-image\.png$/,
    prep: uploadSmall,
  },
  {
    id: "paperwriter-creator.downloadCurrent",
    route: "/paperwriter-creator",
    label: "Current Page",
    name: /^handwritten_page_1\.png$/,
    readyMs: 120_000,
    prep: (page) => page.locator("textarea").first().fill("CimaGen single flight"),
  },
  {
    id: "paperwriter-creator.downloadAll",
    route: "/paperwriter-creator",
    label: "Download All",
    name: /^handwritten_page_1\.png$/,
    readyMs: 120_000,
    // One line of text renders exactly one page, so a clean run is one file.
    prep: (page) => page.locator("textarea").first().fill("CimaGen single flight"),
  },
];

/**
 * Wait for the download stream to stop rather than polling for `=== 1`:
 * over-delivery must read as the count it actually produced, not as a timeout
 * that looks like slowness.
 */
async function settle(
  names: string[],
  page: Page,
  capMs: number,
): Promise<number> {
  let last = -1;
  let quietFor = 0;
  let waited = 0;
  while (quietFor < 3_000 && waited < capMs) {
    await page.waitForTimeout(250);
    waited += 250;
    if (names.length === last) {
      quietFor += 250;
    } else {
      quietFor = 0;
      last = names.length;
    }
  }
  return last;
}

test.describe("export single-flight (B13 set 1)", () => {
  for (const row of ROWS) {
    const readyMs = row.readyMs ?? 90_000;

    test(row.id, async ({ page }) => {
      test.setTimeout(readyMs + 120_000);
      const errors = trackErrors(page);

      await page.goto(appUrl(row.route));
      await row.prep(page);

      const button = page.getByRole("button", { name: row.label, exact: true });
      await expect(button, "one control per label").toHaveCount(1, {
        timeout: 10_000,
      });
      await expect(button, "export unlocks").toBeEnabled({ timeout: readyMs });

      const names: string[] = [];
      const onDownload = (download: import("@playwright/test").Download): void => {
        names.push(download.suggestedFilename());
      };
      page.on("download", onDownload);

      // Three clicks in one evaluate = three clicks in one task, which is the
      // window a state-only guard cannot close.
      await button.evaluate((element) => {
        const control = element as HTMLButtonElement;
        control.click();
        control.click();
        control.click();
      });

      const count = await settle(names, page, readyMs);
      expect(
        count,
        `settled after ${count} download(s): ${names.join(", ")}`,
      ).toBe(1);
      expect(names[0]).toMatch(row.name);

      // The guard must also release. A lock that never opens again is
      // indistinguishable from a working one under a same-task triple click —
      // both settle at exactly one file — so the second export is asserted too.
      await button.click();
      await expect
        .poll(() => names.length, {
          timeout: readyMs,
          message: "a later click still exports (lock released)",
        })
        .toBe(2);
      expect(names[1]).toMatch(row.name);

      page.off("download", onDownload);
      expect(realErrors(errors)).toEqual([]);
    });
  }

  // The key mapping is a design choice, not an accident: paperwriter already
  // ran "current" and "all" side by side, and collapsing them into one lock
  // would change that tool's behaviour (which belongs to B12). One global key
  // would pass every row above, so the concurrency is pinned here.
  test("paperwriter-creator keeps its two export keys independent", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const errors = trackErrors(page);

    await page.goto(appUrl("/paperwriter-creator"));
    await page.locator("textarea").first().fill("CimaGen single flight");
    await expect(
      page.getByRole("button", { name: "Current Page", exact: true }),
      "pages render",
    ).toBeEnabled({ timeout: 120_000 });

    const names: string[] = [];
    const onDownload = (download: import("@playwright/test").Download): void => {
      names.push(download.suggestedFilename());
    };
    page.on("download", onDownload);

    await page.evaluate(() => {
      const find = (label: string): HTMLButtonElement => {
        const button = [...document.querySelectorAll("button")].find(
          (candidate) => (candidate.textContent || "").trim() === label,
        );
        if (!button) throw new Error(`missing control: ${label}`);
        return button as HTMLButtonElement;
      };
      find("Current Page").click();
      find("Download All").click();
    });

    const count = await settle(names, page, 90_000);
    expect(
      count,
      `settled after ${count} download(s): ${names.join(", ")}`,
    ).toBe(2);
    for (const name of names) expect(name).toMatch(/^handwritten_page_1\.png$/);

    page.off("download", onDownload);
    expect(realErrors(errors)).toEqual([]);
  });
});
