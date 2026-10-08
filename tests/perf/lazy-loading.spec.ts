import { expect, test, type Page } from "@playwright/test";
import { appUrl, realErrors, trackErrors } from "../helpers/app";

// A6 lazy-loading gate (phase 07). Invariant: heavy feature runtimes must
// never enter the eager application path — a fresh visit to "/" may transfer
// only the boot closure, the home view, shared shell chunks and tree-shaken
// icons. Detection is CONTENT-BASED: every JS asset the home route actually
// transfers is fetched and scanned for markers that live inside the heavy
// libraries' own code. That keeps the assertion stable across rebuilds (no
// hashed chunk filenames, no byte budgets) and catches hoisting regardless of
// where it comes from — App, routes.ts, a shared module, or the entry itself.
//
// Each marker below was verified against the production build to (a) appear
// in the library's chunk and (b) NOT appear in any home-loaded chunk.
//
// A marker has to be a string from the library's own code, not its package
// name: the download manifest (`src/shared/model/modelAssets.ts`) is eager
// since QL-2 — the consent gate has to name every byte before any request
// goes out — so it spells `tesseract.js@7.0.0/...` inside the entry chunk.
// That is a disclosure string, not the OCR runtime, so the tesseract arm
// reads `cacheMethod` instead: one occurrence, in tesseract's own chunk,
// zero occurrences in `src/`.

const HEAVY_MARKERS: ReadonlyArray<{ marker: string; library: string }> = [
  { marker: "TensorFlow", library: "@tensorflow/tfjs (upscaler runtime)" },
  { marker: "GraphRunner", library: "MediaPipe tasks-vision wasm glue" },
  { marker: "cacheMethod", library: "tesseract (OCR runtime)" },
  { marker: "html2canvas-container", library: "html2canvas" },
  { marker: "jsPDF", library: "jspdf (PDF export)" },
  { marker: "JSZip", library: "jszip" },
  { marker: "Konva", library: "konva (watermark overlay)" },
  { marker: "ExifReader", library: "exifreader (metadata)" },
];

async function collectHomeJsAssets(page: Page): Promise<string[]> {
  const urls = new Set<string>();
  page.on("request", (req) => {
    if (/\/assets\/[^?]+\.js(?:\?|$)/.test(req.url())) urls.add(req.url());
  });
  await page.goto(appUrl("/"));
  // Home rendered = the tool grid is present; everything eager has arrived.
  await expect(page.getByText("Open tool").first()).toBeVisible({
    timeout: 30_000,
  });
  // Small settle so any late static-import waterfall step is captured.
  await page.waitForLoadState("networkidle");
  return [...urls];
}

test.describe("lazy-loading boundaries (A6)", () => {
  test("home route transfers no heavy feature runtime", async ({ page }) => {
    test.setTimeout(120_000);
    const errors = trackErrors(page);

    const jsUrls = await collectHomeJsAssets(page);
    expect(jsUrls.length, "listener captured home's JS assets").toBeGreaterThan(
      0,
    );

    const offenders: Array<{ file: string; marker: string; library: string }> =
      [];
    for (const url of jsUrls) {
      const response = await page.request.get(url);
      const body = await response.text();
      for (const { marker, library } of HEAVY_MARKERS) {
        if (body.includes(marker)) {
          offenders.push({ file: url.split("/").pop() ?? url, marker, library });
        }
      }
    }

    expect(
      offenders,
      "no home-transferred JS chunk may contain a heavy feature runtime",
    ).toEqual([]);
    expect(realErrors(errors)).toEqual([]);
  });

  test("home transfers no model/wasm media before any tool is opened", async ({
    page,
  }) => {
    // Companion negative assertion on non-JS media: vision wasm/models and
    // upscaler weights are CDN- or asset-resolved and have stable filename
    // shapes, so URL matching is rebuild-stable here (same style as the
    // A3b face-blur gate).
    test.setTimeout(60_000);
    const media: string[] = [];
    page.on("request", (req) => {
      if (/\.(wasm|tflite|bin|onnx)(\?|$)/i.test(req.url())) {
        media.push(req.url());
      }
    });
    await page.goto(appUrl("/"));
    await expect(page.getByText("Open tool").first()).toBeVisible({
      timeout: 30_000,
    });
    expect(media, "home must not fetch any model/binary asset").toEqual([]);
  });
});
