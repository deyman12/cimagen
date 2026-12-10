import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

/** Absolute paths to deterministic test fixtures (tests/fixtures/). */
export const FIXTURES = {
  smallImage: path.join(here, "..", "fixtures", "small-image.png"),
  textImage: path.join(here, "..", "fixtures", "text-image.png"),
  facePhoto: path.join(here, "..", "fixtures", "face-photo.png"),
  // Same face, ~2.2× larger, so its long edge exceeds PREVIEW_MAX_DIMENSION (1100)
  // and the preview is genuinely downscaled. Only then does the preview run at a
  // different pixel scale from the (full-resolution) export, which is the condition
  // the preview↔export parity test must exercise.
  facePhotoLarge: path.join(here, "..", "fixtures", "face-photo-large.jpg"),
  gpsImage: path.join(here, "..", "fixtures", "gps-image.jpg"),
  heicPhoto: path.join(here, "..", "fixtures", "photo.heic"),
  // 64x64 solid (10,20,30); the after twin recolours a 10x10 block at
  // (20,30) to (200,20,30) — a +190 red step on exactly 100 pixels.
  diffBefore: path.join(here, "..", "fixtures", "diff-before.png"),
  diffAfter: path.join(here, "..", "fixtures", "diff-after.png"),
  // 100x100, left half pure red, right half pure blue.
  pickerSample: path.join(here, "..", "fixtures", "picker-sample.png"),
  // 100x100, left half black, right half white.
  histogramSample: path.join(here, "..", "fixtures", "histogram-sample.png"),
  videoClip: path.join(here, "..", "fixtures", "clip.mp4"),
  invalidText: path.join(here, "..", "fixtures", "invalid.txt"),
  // Pre-existing repo sample assets (same files the app ships/serves):
  sampleBefore: path.join(here, "..", "..", "public", "images", "before.jpg"),
  sampleOcr: path.join(here, "..", "..", "public", "images", "sample_imageocr.webp"),
} as const;

/** Build a /cimagen/-base URL path for a route ("/" or "/face-blur"). */
export function appUrl(routePath: string): string {
  const base = "/cimagen/";
  if (routePath === "/") return base;
  return `${base}${routePath.replace(/^\//, "")}`;
}

/**
 * Error listeners for page-level failures. Console noise that is not an
 * application failure (favicon probes, third-party warnings) is filtered;
 * anything else fails the test via `expectClean`.
 */
export function trackErrors(page: import("@playwright/test").Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
  page.on("console", (msg) => {
    if (msg.type() === "error") {
      const where = msg.location()?.url ? ` @ ${msg.location().url}` : "";
      errors.push(`console: ${msg.text()}${where}`);
    }
  });
  page.on("response", (res) => {
    if (res.status() >= 400) {
      errors.push(`http ${res.status()}: ${res.url()}`);
    }
  });
  return errors;
}

const BENIGN = [
  /favicon/i,
  /apple-touch-icon/i,
  /Download the React DevTools/i,
  /ResizeObserver loop/i,
  // Chrome's unconditional root favicon probes against a path-based deploy.
  /http 404: https?:\/\/[^/]+\/(favicon[^/]*|site\.webmanifest)$/,
  // html2canvas clones into an iframe inside the deliberately sandboxed
  // preview frame (SEC-004); the browser logging the block IS the security
  // control working. Surfaces on /html-to-image auto-render once the
  // debounced capture completes (race with the smoke check).
  /Blocked script execution .* frame is sandboxed/,
];

export function realErrors(errors: string[]): string[] {
  return errors.filter((e) => !BENIGN.some((re) => re.test(e)));
}

/**
 * DEC-Q4-1: a model download is a user decision, so a spec that needs model
 * bytes makes that decision like a person does — it clicks the dialog.
 *
 * The gate is deterministic under Playwright: every test gets a fresh context,
 * hence an empty Cache Storage vault, so the first job of a session always asks.
 * When it asks depends on the tool (the job, not the page, primes the gate), so
 * this watches for the dialog from `page.goto` onward and answers it as it
 * appears. That also means the modal never blocks the rest of the script.
 *
 * `drain()` stops the watcher and reports how many downloads were agreed to —
 * assert it is above zero in a spec whose flow must fetch weights, and the
 * "no silent model fetch" claim is then observed, not assumed. Stopping means
 * "stop looking for another job", not "leave the page behind a modal nobody
 * agreed on": a dialog already open is answered, and if nothing was ever
 * answered the watcher gets one final grace window before it reports zero, so
 * a job that starts late cannot be mistaken for a run that downloaded silently.
 */
export function autoDownloadModels(
  page: import("@playwright/test").Page,
): { drain: () => Promise<number> } {
  let stopped = false;
  let agreed = 0;

  const dialog = page.getByRole("dialog", { name: /model files/i });

  const answer = async (): Promise<void> => {
    const download = dialog.getByRole("button", { name: /^Download / });
    if (await download.isEnabled().catch(() => false)) {
      await download.click({ timeout: 5_000 }).catch(() => {});
    }
    await dialog.waitFor({ state: "detached", timeout: 120_000 }).catch(() => {});
    agreed += 1;
  };

  const loop = (async (): Promise<number> => {
    while (!stopped) {
      if (
        await dialog
          .waitFor({ state: "visible", timeout: 2_000 })
          .then(() => true, () => false)
      ) {
        await answer();
      }
      if (page.isClosed()) break;
    }
    if (agreed === 0 && !page.isClosed()) {
      if (
        await dialog
          .waitFor({ state: "visible", timeout: 4_000 })
          .then(() => true, () => false)
      ) {
        await answer();
      }
    }
    return agreed;
  })();

  return {
    drain: async () => {
      stopped = true;
      return loop;
    },
  };
}

/**
 * The one-shot form, for a spec that is asserting on the dialog itself rather
 * than watching for it in the background. Returns whether a dialog appeared.
 */
export async function acceptModelConsent(
  page: import("@playwright/test").Page,
  timeoutMs = 30_000,
): Promise<boolean> {
  return settleModelConsent(page, "download", timeoutMs);
}

/** The same dialog, answered "Not now" — the declined path. */
export async function declineModelConsent(
  page: import("@playwright/test").Page,
  timeoutMs = 30_000,
): Promise<boolean> {
  return settleModelConsent(page, "decline", timeoutMs);
}

async function settleModelConsent(
  page: import("@playwright/test").Page,
  choice: "download" | "decline",
  timeoutMs: number,
): Promise<boolean> {
  const dialog = page.getByRole("dialog", { name: /model files/i });
  const opened = await dialog
    .waitFor({ state: "visible", timeout: timeoutMs })
    .then(() => true, () => false);
  if (!opened) return false;

  await dialog
    .getByRole("button", { name: choice === "download" ? /^Download / : /^Not now$/ })
    .click();
  if (choice === "download") {
    // The download phase is still the same dialog; the tool only continues once
    // it closes, so waiting for it to go is waiting for the bytes.
    await dialog.waitFor({ state: "detached", timeout: 120_000 });
  }
  return true;
}

/** The consent dialog itself, for the spec that reads what it discloses. */
export function modelConsentDialog(
  page: import("@playwright/test").Page,
): import("@playwright/test").Locator {
  return page.getByRole("dialog", { name: /model files/i });
}
