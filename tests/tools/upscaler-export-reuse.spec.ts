import { expect, test, type Page } from "@playwright/test";
import {
  appUrl,
  autoDownloadModels,
  FIXTURES,
  realErrors,
  trackErrors,
} from "../helpers/app";
import { uploadImage } from "../helpers/upload";
import { downloadBytes, fingerprintImage } from "../helpers/artifact";

// QB-5 (investigation 03 §F.3): every export *format* re-ran the
// full-resolution inference — 39.9 s measured per extra format. The cache makes
// the second format a re-rasterization of the first pass's canvas.
//
// The claims are made on pixels and on the live region rather than on timing,
// because a 60 s `expectDownload` window cannot tell a reused result from a fast
// machine, and because the two things that could regress are exactly the two
// things these arms read:
//
//   1. the export is still the *full-resolution* pass, not the ≤760 px preview
//      that QB-5's cache could have handed out by mistake, and
//   2. the second format runs no inference at all — the pipeline's own stage
//      lines are the proof, since `upscalePipeline` emits them on every pass.

/** `text-image.png` is 840 x 566 and the Fast tier caps its preview at 760 px. */
const SOURCE_WIDTH = 840;
const SOURCE_HEIGHT = 566;

const ANNOUNCE_SCRIPT = `
  (() => {
    const texts = (window.__announcements = []);
    let last = null;
    const attach = () => {
      const region = document.querySelector('[role="status"]');
      if (!region) { requestAnimationFrame(attach); return; }
      new MutationObserver(() => {
        const text = region.textContent || "";
        if (text !== last) { last = text; texts.push(text); }
      }).observe(region, { childList: true, characterData: true, subtree: true });
    };
    attach();
  })();
`;

function announced(page: Page): Promise<string[]> {
  return page.evaluate(
    () => (window as unknown as { __announcements: string[] }).__announcements,
  );
}

test.describe("QB-5 upscaler export result cache", () => {
  test("the second format reuses the full-resolution pass and says so", async ({
    page,
  }) => {
    test.setTimeout(600_000);
    const errors = trackErrors(page);
    await page.addInitScript(ANNOUNCE_SCRIPT);

    await page.goto(appUrl("/image-upscaler"));
    const consent = autoDownloadModels(page);

    // Fast tier = ESRGAN Slim: the smallest weights, so the one inference pass
    // this test genuinely needs costs as little as the tier choice can make it.
    // Chosen *before* the upload on purpose — the upload would otherwise start a
    // preview pass on the default tier, and this test's idle anchors are written
    // for exactly one pass running at a time.
    await page.getByRole("button", { name: "Fast", exact: true }).click();
    await expect(
      page.locator("strong", { hasText: "ESRGAN Slim" }),
      "Fast tier preselects its model",
    ).toBeVisible();

    await uploadImage(page, FIXTURES.textImage);

    // QB-6: the card tells the user what the first export is going to do,
    // before it does it.
    await expect(
      page.getByText(/re-runs the upscale at full resolution/),
    ).toBeVisible();
    await expect(
      page.getByText(/another format reuses that result/),
    ).toBeVisible();

    // The export buttons enable on `hasImage` alone, so the preview job is the
    // thing that has to finish first — otherwise the click starts a second pass
    // concurrently and the stage trace below belongs to neither.
    const surface = page.locator("[aria-busy='true']");
    await expect(
      surface,
      "the preview job mounts its own surface",
    ).toHaveCount(1, { timeout: 30_000 });
    await expect(
      surface,
      "the preview job ends before the export starts",
    ).toHaveCount(0, { timeout: 420_000 });

    const png = page.getByRole("button", { name: "PNG", exact: true });
    await expect(png).toBeEnabled({ timeout: 60_000 });

    // ---- pass 1: the full-resolution inference happens here ----
    const firstMark = (await announced(page)).length;
    const pngExport = await downloadBytes(page, () => png.click(), {
      extension: "png",
    });
    const pngPixels = await fingerprintImage(page, pngExport.bytes, "image/png");

    expect(
      [pngPixels.width, pngPixels.height],
      "the export is the full-resolution pass, not the 760 px preview",
    ).toEqual([SOURCE_WIDTH * 2, SOURCE_HEIGHT * 2]);

    const firstRun = (await announced(page)).slice(firstMark);
    expect(
      firstRun.some((text) => /Upscaling/.test(text)),
      `the first export ran real inference (announced ${JSON.stringify(firstRun)})`,
    ).toBe(true);

    // ---- pass 2: format change only, no inference ----
    const secondMark = (await announced(page)).length;
    const jpg = page.getByRole("button", { name: "JPG", exact: true });
    await expect(jpg).toBeEnabled();
    const jpgExport = await downloadBytes(page, () => jpg.click(), {
      extension: "jpg",
    });
    const jpgPixels = await fingerprintImage(page, jpgExport.bytes, "image/jpeg");

    expect(
      [jpgPixels.width, jpgPixels.height],
      "the reused result is the same full-resolution canvas",
    ).toEqual([pngPixels.width, pngPixels.height]);

    const secondRun = (await announced(page)).slice(secondMark);
    expect(
      secondRun.some((text) =>
        /Reusing the full-resolution result/.test(text),
      ),
      `the reuse is spoken about (${JSON.stringify(secondRun)})`,
    ).toBe(true);

    // THE claim. These lines come out of `upscalePipeline` on every pass it
    // runs, so their absence is the absence of a pass — not a fast GPU.
    const inference = secondRun.filter((text) =>
      /Loading model|Using .+|Upscaling|Post-processing output|Warming/.test(
        text,
      ),
    );
    expect(
      inference,
      `the second format ran no inference pass (${JSON.stringify(secondRun)})`,
    ).toEqual([]);

    // Both passes share one gated model load: the consent dialog is the only
    // network-facing step in this session and it came before the preview.
    expect(
      await consent.drain(),
      "the Slim weights were consented to once and reused by both exports",
    ).toBe(1);

    expect(realErrors(errors)).toEqual([]);
  });
});
