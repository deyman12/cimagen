import { expect, test } from "@playwright/test";
import fs from "node:fs";
import {
  acceptModelConsent,
  appUrl,
  autoDownloadModels,
  modelConsentDialog,
  realErrors,
  trackErrors,
  FIXTURES,
} from "../helpers/app";
import { uploadImage } from "../helpers/upload";
import { expectDownload } from "../helpers/downloads";

// Face detection runs on upload; export buttons stay disabled until at
// least one face is found (audits/maintenance/03). This is why the fixture
// is a real-face photograph — the shipped anime sample is deliberately
// undetectable and would only exercise the zero-face path.
//
// The detector's ~11.5 MB of MediaPipe bytes are behind the DEC-Q4-1 consent
// dialog, so a spec that wants a result answers the dialog first.

test.describe("face blur", () => {
  test("the detection cut-off control names itself honestly (QB-1)", async ({
    page,
  }) => {
    // Investigation 01 §F.2: "Detection Sensitivity" was a minimum-confidence
    // cut-off — the label inverted user intent (raising it removed faces).
    // The control is now "Minimum face confidence", where stricter = higher.
    await page.goto(appUrl("/face-blur"));

    // The −/+ step buttons this control gained (Q5-4) carry aria-labels that
    // contain the same noun, so the slider is pinned by role rather than by a
    // substring label — a `getByLabel` here would now match three nodes.
    const slider = page.getByRole("slider", { name: "Minimum face confidence" });
    await expect(slider).toBeVisible();
    await expect(slider).toHaveAttribute("min", "0.2");
    await expect(slider).toHaveAttribute("max", "0.8");
    await expect(slider).toHaveValue("0.35");
    await expect(slider).toHaveAttribute("step", "0.05");
    await expect(
      page.getByText("Detection Sensitivity", { exact: true }),
    ).toHaveCount(0);
    // The hint explains the direction in the user's terms.
    await expect(
      page.getByText(/Raise it to drop false hits/),
    ).toBeVisible();
  });

  test("the ± step controls move the value by one step and disable at the bound (Q5-4)", async ({
    page,
  }) => {
    // The settings card renders its sliders before any image is uploaded, so the
    // control contract is driven on the empty page — no detection, no model.
    const errors = trackErrors(page);
    await page.goto(appUrl("/face-blur"));

    // Integer slider: one press is exactly one step and the readout follows.
    const strength = page.getByRole("slider", { name: "Blur Strength" });
    await expect(strength).toHaveValue("18");
    await page.getByRole("button", { name: "Increase Blur Strength" }).click();
    await expect(strength).toHaveValue("19");
    await expect(page.getByText("19", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Decrease Blur Strength" }).click();
    await expect(strength).toHaveValue("18");

    // Fractional slider: the step lands on the lattice, not on a float artefact.
    // 0.25 + 0.05 is 0.30000000000000004 in the raw arithmetic; the readout must
    // be the clean value, which is the whole point of the shared grid maths.
    const padding = page.getByRole("slider", { name: "Face Padding" });
    await expect(padding).toHaveValue("0.25");
    await page.getByRole("button", { name: "Increase Face Padding" }).click();
    await expect(padding).toHaveValue("0.3");
    await expect(page.getByText("0.3", { exact: true })).toBeVisible();

    // The bound the native control owns reaches the button: Home drives the
    // slider to min, and the decrease step is disabled there, enabled again
    // after one press back off the edge.
    const confidence = page.getByRole("slider", {
      name: "Minimum face confidence",
    });
    const decreaseConfidence = page.getByRole("button", {
      name: "Decrease Minimum face confidence",
    });
    await confidence.press("Home");
    await expect(confidence).toHaveValue("0.2");
    await expect(decreaseConfidence).toBeDisabled();
    await page
      .getByRole("button", { name: "Increase Minimum face confidence" })
      .click();
    await expect(confidence).toHaveValue("0.25");
    await expect(decreaseConfidence).toBeEnabled();

    expect(realErrors(errors), "no page errors while stepping").toEqual([]);
  });

  test("Blur Strength is not inverted — more strength removes more detail (Q5-5)", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const errors = trackErrors(page);
    await page.goto(appUrl("/face-blur"));
    const consent = autoDownloadModels(page);
    await uploadImage(page, FIXTURES.facePhoto);

    const exportPng = page.getByRole("button", { name: "PNG", exact: true });
    await expect(exportPng, "a face is found").toBeEnabled({ timeout: 120_000 });
    await page.getByRole("button", { name: "Blur all faces" }).click();

    const box = '[data-region-kind="detected"]';
    await expect(page.locator(box).first()).toBeVisible();

    // Sample the first detected region: its inline percentages are the box's
    // place on the displayed image, which scales linearly onto the processed
    // canvas's own pixel grid, so the fraction is the same at either size.
    const rectOf = async (): Promise<{
      left: number;
      top: number;
      width: number;
      height: number;
    }> => {
      const pct = async (key: "left" | "top" | "width" | "height") =>
        page.locator(box).first().evaluate((node, k) => {
          const style = (node as HTMLElement).style as unknown as Record<string, string>;
          const match = /(-?\d+(?:\.\d+)?)%/.exec(style[k] ?? "");
          return match ? Number(match[1]) / 100 : NaN;
        }, key);
      return {
        left: await pct("left"),
        top: await pct("top"),
        width: await pct("width"),
        height: await pct("height"),
      };
    };

    // Mean absolute horizontal luminance step inside the region: a proxy for
    // how much fine detail survives. Blur smooths detail away, so this number
    // must FALL as strength RISES. The 20% inset keeps the sample in the
    // blurred interior and off the feathered mask edge.
    const detail = (r: Awaited<ReturnType<typeof rectOf>>) =>
      page.evaluate((region) => {
        const canvas = [...document.querySelectorAll("canvas")].find(
          (c) => c.parentElement?.classList.contains("overflow-hidden"),
        );
        if (!canvas) return -1;
        const context = canvas.getContext("2d");
        if (!context) return -1;
        const w = canvas.width;
        const h = canvas.height;
        const x0 = Math.round(region.left * w);
        const y0 = Math.round(region.top * h);
        const bw = Math.round(region.width * w);
        const bh = Math.round(region.height * h);
        const insetX = Math.floor(bw * 0.2);
        const insetY = Math.floor(bh * 0.2);
        const sw = Math.max(1, bw - 2 * insetX);
        const sh = Math.max(1, bh - 2 * insetY);
        if (sw <= 1 || sh <= 1) return -1;
        const { data } = context.getImageData(x0 + insetX, y0 + insetY, sw, sh);
        const lum = (i: number) =>
          0.299 * data[i]! + 0.587 * data[i + 1]! + 0.114 * data[i + 2]!;
        let total = 0;
        let count = 0;
        for (let y = 0; y < sh; y += 1) {
          for (let x = 0; x < sw - 1; x += 1) {
            const cur = (y * sw + x) * 4;
            const next = (y * sw + x + 1) * 4;
            total += Math.abs(lum(cur) - lum(next));
            count += 1;
          }
        }
        return count > 0 ? total / count : -1;
      }, r);

    const r = await rectOf();
    expect(r.width, "the region has measurable extent").toBeGreaterThan(0);

    const baseline = await detail(r);
    expect(baseline, "a region was sampled").toBeGreaterThan(0);

    const strength = page.getByRole("slider", { name: "Blur Strength" });

    // Max strength: the detail must be smoothed to below the default reading.
    await strength.press("End");
    await expect
      .poll(() => detail(r), { message: "36px blur removes more detail than 18px" })
      .toBeLessThan(baseline);
    const strongest = await detail(r);

    // Min strength: the detail must sit above the default reading.
    await strength.press("Home");
    await expect
      .poll(() => detail(r), { message: "4px blur keeps more detail than 18px" })
      .toBeGreaterThan(baseline);
    const weakest = await detail(r);

    // The claim in the user's terms: higher strength = less surviving detail =
    // a STRONGER blur. If the control were inverted, weakest would be below
    // strongest and this would fail.
    expect(
      weakest,
      "min strength keeps more detail (weaker blur) than max strength",
    ).toBeGreaterThan(strongest);

    expect(await consent.drain()).toBeGreaterThan(0);
    expect(realErrors(errors), "no page errors while blurring").toEqual([]);
  });

  test("the preview mirrors the downloaded file on a large photo (owner Area 3)", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const errors = trackErrors(page);
    await page.goto(appUrl("/face-blur"));
    const consent = autoDownloadModels(page);
    // Larger than PREVIEW_MAX_DIMENSION, so the interactive preview really is
    // downscaled and its absolute-pixel blur would otherwise over-blur relative
    // to the full-resolution download — the exact defect the owner flagged.
    await uploadImage(page, FIXTURES.facePhotoLarge);

    const exportPng = page.getByRole("button", { name: "PNG", exact: true });
    await expect(exportPng, "a face is found in the large photo").toBeEnabled({
      timeout: 120_000,
    });
    await page.getByRole("button", { name: "Blur all faces" }).click();

    const box = '[data-region-kind="detected"]';
    await expect(page.locator(box).first()).toBeVisible();
    const rectOf = async () =>
      page.locator(box).first().evaluate((node) => {
        const s = (node as HTMLElement).style;
        const pct = (k: "left" | "top" | "width" | "height") =>
          Number(/(-?\d+(?:\.\d+)?)%/.exec(s[k] ?? "")?.[1] ?? NaN) / 100;
        return {
          left: pct("left"),
          top: pct("top"),
          width: pct("width"),
          height: pct("height"),
        };
      });

    // The live preview canvas's own pixel box; both readings are resampled to it so
    // the comparison is parity, not a resolution artefact.
    const preview = await page.evaluate(() => {
      const canvas = [...document.querySelectorAll("canvas")].find(
        (c) => c.parentElement?.classList.contains("overflow-hidden"),
      );
      return canvas ? { w: canvas.width, h: canvas.height } : null;
    });
    expect(preview, "the preview canvas is present").not.toBeNull();
    expect(
      Math.max(preview!.w, preview!.h),
      "the large photo actually downscaled into the preview",
    ).toBeLessThanOrEqual(1100);

    const setStrength = (v: number) =>
      page
        .getByRole("slider", { name: "Blur Strength" })
        .evaluate((el, val) => {
          const setter = Object.getOwnPropertyDescriptor(
            window.HTMLInputElement.prototype,
            "value",
          )!.set!;
          setter.call(el, String(val));
          el.dispatchEvent(new Event("input", { bubbles: true }));
        }, v);

    // Mean horizontal luminance step in a 20%-inset region, resampled to `tw x th`.
    // source "preview" reads the live canvas; a data URL reads the download.
    const detailOf = (
      r: Awaited<ReturnType<typeof rectOf>>,
      tw: number,
      th: number,
      source: string,
    ) =>
      page.evaluate(
        async ({ r, tw, th, source }) => {
          let img: CanvasImageSource;
          if (source === "preview") {
            img = [...document.querySelectorAll("canvas")].find((c) =>
              c.parentElement?.classList.contains("overflow-hidden"),
            )!;
          } else {
            const loaded = new Image();
            await new Promise((res, rej) => {
              loaded.onload = res;
              loaded.onerror = rej;
              loaded.src = source;
            });
            img = loaded;
          }
          const work = document.createElement("canvas");
          work.width = tw;
          work.height = th;
          const cx = work.getContext("2d")!;
          cx.imageSmoothingEnabled = true;
          cx.imageSmoothingQuality = "high";
          cx.drawImage(img, 0, 0, tw, th);
          const x0 = Math.round(r.left * tw), y0 = Math.round(r.top * th);
          const bw = Math.round(r.width * tw), bh = Math.round(r.height * th);
          const ix = Math.floor(bw * 0.2), iy = Math.floor(bh * 0.2);
          const sw = Math.max(1, bw - 2 * ix), sh = Math.max(1, bh - 2 * iy);
          if (sw <= 1 || sh <= 1) return -1;
          const { data } = cx.getImageData(x0 + ix, y0 + iy, sw, sh);
          const lum = (i: number) =>
            0.299 * data[i]! + 0.587 * data[i + 1]! + 0.114 * data[i + 2]!;
          let total = 0, count = 0;
          for (let y = 0; y < sh; y += 1)
            for (let x = 0; x < sw - 1; x += 1) {
              total += Math.abs(lum((y * sw + x) * 4) - lum((y * sw + x + 1) * 4));
              count += 1;
            }
          return count ? total / count : -1;
        },
        { r, tw, th, source },
      );

    // The 120 ms debounce + async render means the preview trails the slider; poll
    // until its reading stops moving so the comparison is of a settled frame.
    const waitPreview = async (
      r: Awaited<ReturnType<typeof rectOf>>,
      tw: number,
      th: number,
    ) => {
      await page.waitForTimeout(700);
      let prev = -2;
      let cur = await detailOf(r, tw, th, "preview");
      for (let i = 0; i < 16 && Math.abs(cur - prev) > 0.005; i += 1) {
        prev = cur;
        await page.waitForTimeout(250);
        cur = await detailOf(r, tw, th, "preview");
      }
      return cur;
    };

    const r = await rectOf();
    const { w, h } = preview!;

    // Parity: at the default strength, the preview and the download agree within a
    // few percent when both are measured at the preview's own resolution.
    await setStrength(24);
    const previewD = await waitPreview(r, w, h);
    const [download] = await Promise.all([
      page.waitForEvent("download", { timeout: 60_000 }),
      exportPng.click(),
    ]);
    const saved = await download.path();
    const dataUrl =
      "data:image/png;base64," + fs.readFileSync(saved!).toString("base64");
    const exportD = await detailOf(r, w, h, dataUrl);
    const relGap = Math.abs(previewD - exportD) / Math.max(previewD, exportD);
    expect(previewD, "the region was sampled").toBeGreaterThan(0);
    expect(
      relGap,
      `preview (${previewD.toFixed(3)}) and download (${exportD.toFixed(3)}) must match at equal resolution`,
    ).toBeLessThan(0.12);

    // Not inverted: more strength is less surviving detail, at the preview surface
    // too (the Q5-5 test proves this on the small fixture; this repeats it while a
    // downscale is actually in play, so a scaling refactor cannot hide an inversion).
    await setStrength(4);
    const weak = await waitPreview(r, w, h);
    await setStrength(36);
    const strong = await waitPreview(r, w, h);
    expect(weak, "min strength keeps more detail than max strength").toBeGreaterThan(
      strong,
    );

    expect(await consent.drain()).toBeGreaterThan(0);
    expect(realErrors(errors), "no page errors while comparing preview to export").toEqual(
      [],
    );
  });

  test("detects faces in a real photo and exports all three formats", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const errors = trackErrors(page);
    await page.goto(appUrl("/face-blur"));
    const consent = autoDownloadModels(page);
    await uploadImage(page, FIXTURES.facePhoto);

    const exportPng = page.getByRole("button", { name: "PNG", exact: true });
    await expect(
      exportPng,
      "detection finds the face and export enables",
    ).toBeEnabled({ timeout: 120_000 });

    // Blur every detected face before exporting (the Phase 23 manual flow).
    await page.getByRole("button", { name: "Blur all faces" }).click();

    // Settings chips render "{n} detected" / "{n} blurred" as single nodes;
    // the result card splits label and value, so assert via the chips.
    await expect(page.getByText(/[1-9]\d* detected/)).toBeVisible();
    await expect(page.getByText(/[1-9]\d* blurred/)).toBeVisible();

    await expectDownload(page, () => exportPng.click(), { extension: "png" });
    await expectDownload(
      page,
      () =>
        page
          .getByRole("button", { name: "JPG", exact: true })
          .click(),
      { extension: "jpg" },
    );
    await expectDownload(
      page,
      () =>
        page
          .getByRole("button", { name: "WEBP", exact: true })
          .click(),
      { extension: "webp" },
    );

    expect(
      await consent.drain(),
      "the detector asked before it downloaded",
    ).toBeGreaterThan(0);
    expect(realErrors(errors)).toEqual([]);
  });

  test("downloads model assets only after an image and an explicit Download", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const modelAssetRequests: string[] = [];
    page.on("request", (request) => {
      if (/vision_wasm|\.wasm(\?|$)|\.tflite(\?|$)/.test(request.url())) {
        modelAssetRequests.push(request.url());
      }
    });

    await page.goto(appUrl("/face-blur"));

    // Route mounted and the settings card is showing the detector selector —
    // the point where the old mount-time preload had already fired the
    // ~11.5 MB MediaPipe WASM/model requests.
    await expect(
      page.getByText("Detection Method", { exact: true }),
    ).toBeVisible();
    await expect(page.locator('input[type="file"]').first()).toBeAttached();
    expect(
      modelAssetRequests,
      "cold route must not request MediaPipe WASM or model assets",
    ).toEqual([]);

    await uploadImage(page, FIXTURES.facePhoto);

    // DEC-Q4-1: the image asks, and the ask is the dialog — naming the runtime
    // and the weights, with their measured size, before any of it moves.
    const dialog = modelConsentDialog(page);
    await expect(dialog).toBeVisible({ timeout: 30_000 });
    await expect(dialog.getByText("MediaPipe WASM runtime")).toBeVisible();
    await expect(dialog.getByText("BlazeFace short-range weights")).toBeVisible();
    await expect(dialog.getByText("10.98 MB", { exact: true })).toBeVisible();
    expect(
      modelAssetRequests,
      "a disclosed request is not a sent one — asking must not fetch"
    ).toEqual([]);

    await expect(
      dialog.getByRole("button", { name: "Download 11.51 MB" }),
      "the button says what the download costs",
    ).toBeVisible();
    await acceptModelConsent(page);

    const exportPng = page.getByRole("button", { name: "PNG", exact: true });
    await expect(exportPng).toBeEnabled({ timeout: 120_000 });

    // Detection now performs the deferred initialization through the same
    // loader the mount-time preload used before — one step behind consent.
    expect(
      modelAssetRequests.some((url) => /vision_wasm/.test(url)),
      "the download fetches the MediaPipe WASM runtime",
    ).toBe(true);
    expect(
      modelAssetRequests.some((url) => /\.tflite/.test(url)),
      "the download fetches the face model",
    ).toBe(true);
  });

  test("the tile scan keeps the whole-frame face where the frame put it (QS-1)", async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const errors = trackErrors(page);
    await page.goto(appUrl("/face-blur"));
    const consent = autoDownloadModels(page);
    await uploadImage(page, FIXTURES.facePhoto);

    const exportPng = page.getByRole("button", { name: "PNG", exact: true });
    await expect(
      exportPng,
      "the default tier's 2x2 scan finds the face",
    ).toBeEnabled({ timeout: 120_000 });

    // The strongest detection is first: mergeFaceDetections sorts by score
    // before it slices, so index 0 is the same face in both tiers.
    const boxes = page.getByTitle("Click to toggle blur for this face");
    const readBox = async (index: number) => {
      const el = boxes.nth(index);
      return el.evaluate((node) => {
        const style = (node as HTMLElement).style;
        const pct = (value: string) =>
          Number(/(\d+(?:\.\d+)?)%/.exec(value)?.[1] ?? NaN);
        return { left: pct(style.left), top: pct(style.top) };
      });
    };

    await expect(boxes, "one face on this fixture").toHaveCount(1);
    const framePass = await readBox(0);

    await page.getByRole("button", { name: "Quality", exact: true }).click();
    // The tier switch re-runs detection; the button was already enabled, so
    // the boxes are the only honest completion signal.
    await expect
      .poll(() => boxes.count(), { timeout: 120_000 })
      .toBeGreaterThan(1);

    const tilePass = await readBox(0);
    expect(
      Math.abs(tilePass.left - framePass.left),
      "a tile back-map must not move the face the frame already found",
    ).toBeLessThan(2);
    expect(Math.abs(tilePass.top - framePass.top)).toBeLessThan(2);

    expect(
      await consent.drain(),
      "the detector asked before it downloaded",
    ).toBeGreaterThan(0);
    expect(realErrors(errors)).toEqual([]);
  });
});
