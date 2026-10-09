import { expect, test, type Page } from "@playwright/test";
import fs from "node:fs";
import {
  appUrl,
  autoDownloadModels,
  realErrors,
  trackErrors,
} from "../helpers/app";
import { uploadImage } from "../helpers/upload";
import { expectDownload } from "../helpers/downloads";
import { FIXTURES } from "../helpers/app";

// Background removal runs a pipeline in `removalPipeline.ts`: the segmentation
// model produces a mask, that mask is resized to the output canvas and blurred
// by `feather / 4`, then composited. QB-4 measured the four tiers and made
// `balanced` the default (`modelRegistry.ts:167`), and that tier is MediaPipe
// DeepLab — so on these arms the ~13.94 MB vision runtime is fetched, and only
// after the QL-2 dialog. `fast` (quickmatte-worker) stays model-free but is no
// longer where the page starts. The page gains a SECOND file input once "image"
// background mode is selected — which is exactly why uploads go through the
// visible trigger, never an input index.

type AlphaStats = {
  w: number;
  h: number;
  pixels: number;
  opaque: number;
  transparent: number;
  partial: number;
  keptFrac: number;
};

type StatsSource =
  | { kind: "canvas"; index: number }
  | { kind: "image"; b64: string; mime: string };

/**
 * Alpha census of a page canvas or of encoded image bytes, decoded in the page.
 * `keptFrac` is the share of pixels that retain *any* alpha — the count that is
 * independent of canvas size, which is what the preview and the export have to
 * agree on. The `partial` band (0 < alpha < 255) is the softness term.
 */
async function alphaStats(page: Page, source: StatsSource): Promise<AlphaStats> {
  return page.evaluate(async (src) => {
    let canvas: HTMLCanvasElement | OffscreenCanvas;
    if (src.kind === "canvas") {
      const element = document.querySelectorAll("canvas")[src.index];
      if (!element) throw new Error("no canvas at index " + src.index);
      canvas = element;
    } else {
      const bin = atob(src.b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i += 1) {
        bytes[i] = bin.charCodeAt(i) & 0xff;
      }
      const bitmap = await createImageBitmap(
        new Blob([bytes], { type: src.mime }),
      );
      const surface = new OffscreenCanvas(bitmap.width, bitmap.height);
      surface.getContext("2d")!.drawImage(bitmap, 0, 0);
      bitmap.close();
      canvas = surface;
    }

    const context = canvas.getContext("2d", {
      willReadFrequently: true,
    }) as unknown as CanvasRenderingContext2D | null;
    if (!context) throw new Error("no 2d context");
    const data = context.getImageData(0, 0, canvas.width, canvas.height).data;

    let opaque = 0;
    let transparent = 0;
    let partial = 0;
    for (let i = 3; i < data.length; i += 4) {
      const a = data[i] ?? 0;
      if (a === 255) opaque += 1;
      else if (a === 0) transparent += 1;
      else partial += 1;
    }
    const pixels = canvas.width * canvas.height;
    return {
      w: canvas.width,
      h: canvas.height,
      pixels,
      opaque,
      transparent,
      partial,
      keptFrac: (pixels - transparent) / pixels,
    };
  }, source);
}

test.describe("background remover", () => {
  test("upload -> consented model result -> PNG export", async ({ page }) => {
    test.setTimeout(180_000);
    const errors = trackErrors(page);
    await page.goto(appUrl("/background-remover"));
    const consent = autoDownloadModels(page);
    await uploadImage(page, FIXTURES.sampleBefore);

    const exportPng = page.getByRole("button", { name: "PNG", exact: true });
    await expect(exportPng, "processing completes and export enables")
      .toBeEnabled({ timeout: 120_000 });

    await expectDownload(page, () => exportPng.click(), { extension: "png" });
    expect(
      await consent.drain(),
      "the balanced default reached the gate before it reached DeepLab",
    ).toBeGreaterThan(0);
    expect(realErrors(errors)).toEqual([]);
  });

  test("export keeps the source resolution and the preview's cutout", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const errors = trackErrors(page);
    await page.goto(appUrl("/background-remover"));
    const consent = autoDownloadModels(page);
    // A portrait, not the landing page's `before.jpg`. The default tier is
    // DeepLab v3 — 21 Pascal VOC classes, no subject in a photo of a notebook
    // page — and it measured 0.2% of pixels retained on that image, so every
    // number below would have been a census of an empty mask.
    await uploadImage(page, FIXTURES.facePhoto);

    const exportPng = page.getByRole("button", { name: "PNG", exact: true });
    await expect(exportPng, "processing completes and export enables")
      .toBeEnabled({ timeout: 120_000 });

    // The Export buttons enable on `!hasImage` alone — an image being *chosen*
    // is not the same moment the preview has composited. The result summary
    // only renders once `result` exists, and `setResult()` runs after both
    // canvases are drawn, so the advertised size is the honest anchor.
    const previewRow = page.getByText("Preview", { exact: true });
    await expect(
      previewRow,
      "the preview summary renders once the canvas is composited",
    ).toBeAttached({ timeout: 120_000 });
    const advertised = await previewRow
      .locator("xpath=following-sibling::p[1]")
      .innerText();
    const [advertisedWidth, advertisedHeight] = advertised
      .split(" x ")
      .map((part) => Number(part.trim()));

    // The preview draws two canvases: the untouched source and the composited
    // result. The result is the one with the transparency band, so the pick is
    // by measurement rather than by DOM order, and its size must be the size
    // the panel advertises — otherwise this test would be reading a blank
    // canvas and every number below would be vacuous.
    const canvasCount = await page.locator("canvas").count();
    expect(canvasCount, "the preview renders a before and an after canvas")
      .toBe(2);
    const measured = await Promise.all(
      Array.from({ length: canvasCount }, (_, index) =>
        alphaStats(page, { kind: "canvas", index }),
      ),
    );
    const preview = measured.reduce((best, entry) =>
      entry.partial > best.partial ? entry : best,
    );
    expect(
      [preview.w, preview.h],
      `the measured canvas is the advertised ${advertised}`,
    ).toEqual([advertisedWidth, advertisedHeight]);

    const [download] = await Promise.all([
      page.waitForEvent("download", { timeout: 120_000 }),
      exportPng.click(),
    ]);
    const pngPath = await download.path();
    expect(pngPath, "download persisted to disk").not.toBeNull();
    const exported = await alphaStats(page, {
      kind: "image",
      b64: fs.readFileSync(pngPath!).toString("base64"),
      mime: "image/png",
    });

    // Inert control: the same reader on the uploaded source. An RGB PNG has no
    // alpha channel, so `keptFrac === 1` is what proves the counts below are
    // measurements of the mask rather than of an always-empty channel.
    const source = await alphaStats(page, {
      kind: "image",
      b64: fs.readFileSync(FIXTURES.facePhoto).toString("base64"),
      mime: "image/png",
    });
    expect(source.keptFrac, "the fixture itself is fully opaque").toBe(1);

    // Export must stay at the source resolution: the preview's 960 cap belongs
    // to `useBackgroundRemover.ts` only, never to `useBackgroundRemovalExport`.
    expect(
      [exported.w, exported.h],
      "export is the source size, not a downscaled preview",
    ).toEqual([source.w, source.h]);
    expect(Math.max(preview.w, preview.h), "preview stays capped")
      .toBeLessThanOrEqual(960);
    expect(Math.max(exported.w, exported.h), "export exceeds the preview cap")
      .toBeGreaterThan(960);

    expect(exported.transparent, "export carries real transparency")
      .toBeGreaterThan(0);
    expect(exported.opaque, "export keeps the subject opaque").toBeGreaterThan(0);
    expect(exported.partial, "the mask edge is anti-aliased").toBeGreaterThan(0);

    // Preview and export composite the same mask at different canvas sizes;
    // the retained-pixel fraction is the resolution-independent part. Measured
    // clean on this fixture: preview 0.6692 vs export 0.6654, a gap of 0.0038.
    // Doubling the blur radius in the export path alone (arm `M6`) opens it to
    // 0.0115, so 0.01 sits between the two.
    expect(
      Math.abs(preview.keptFrac - exported.keptFrac),
      `preview and export agree on retained pixels (preview ${preview.keptFrac.toFixed(4)}, export ${exported.keptFrac.toFixed(4)})`,
    ).toBeLessThan(0.01);
    expect(
      exported.keptFrac,
      "the mask actually removed background",
    ).toBeLessThan(source.keptFrac - 0.05);

    // The partially-transparent band is the softness term. It answers a
    // different question from the coverage above: how wide the edge ramp is,
    // which a feather change moves even when it leaves the coverage nearly
    // where it was. Measured: 1.2290 clean (bands 0.05596 preview vs 0.04554
    // export). Arm `M6` — export blur doubled — lands at 0.6314, because the
    // export band grows 1.95x while the preview's does not move; that is what
    // sets the 0.9 floor.
    const previewBand = preview.partial / preview.pixels;
    const exportedBand = exported.partial / exported.pixels;
    const softnessRatio = previewBand / exportedBand;
    const softnessClaim = `edge softness preview/export = ${softnessRatio.toFixed(4)} (bands ${previewBand.toFixed(5)} vs ${exportedBand.toFixed(5)})`;
    expect(softnessRatio, softnessClaim).toBeGreaterThanOrEqual(0.9);
    expect(softnessRatio, softnessClaim).toBeLessThan(1.5);

    expect(
      await consent.drain(),
      "the preview and the export share one consented model load",
    ).toBeGreaterThan(0);
    expect(realErrors(errors)).toEqual([]);
  });

  // QB-2: `edgeTolerance` scales a colour-distance cut-off, so it is live on the
  // heuristic and refine tiers and dead on `deeplab-single` — which classifies
  // pixels and has no colour term to scale. The panel therefore shows the slider
  // only where it can act. No upload needed: the defect was a visible control,
  // so the guard is its visibility per tier.
  test("Edge Tolerance appears only on the tiers that read it", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await page.goto(appUrl("/background-remover"));

    const edge = page.getByLabel("Edge Tolerance");
    // Chosen by click rather than left at the default: QB-4 may move the default
    // tier, and this guard is about the rule, not about where the page starts.
    await page.getByRole("button", { name: "Fast", exact: true }).click();
    await expect(page.locator("strong", { hasText: "QuickMatte Worker" })).toBeVisible();
    await expect(edge, "the fast tier reads edgeTolerance").toBeVisible();

    await page.getByRole("button", { name: "Balanced", exact: true }).click();
    await expect(page.locator("strong", { hasText: "DeepLab Local" })).toBeVisible();
    await expect(
      edge,
      "deeplab-single has no colour-distance term for edgeTolerance to scale",
    ).toHaveCount(0);
    // The rest of the panel is still there — the slider is hidden by rule, not
    // by a settings card that failed to render. Targeted by role: R6-1 gave this
    // slider step buttons whose labels ("Decrease/Increase Mask Feather") would
    // make a substring getByLabel resolve to three nodes.
    await expect(
      page.getByRole("slider", { name: "Mask Feather", exact: true }),
    ).toBeVisible();

    await page.getByRole("button", { name: "Quality", exact: true }).click();
    await expect(
      edge,
      "the refine pass feeds edgeTolerance into its colour score",
    ).toBeVisible();

    await page.getByRole("button", { name: "Heavy", exact: true }).click();
    await expect(edge, "multipass refines too").toBeVisible();

    expect(realErrors(errors)).toEqual([]);
  });
});

