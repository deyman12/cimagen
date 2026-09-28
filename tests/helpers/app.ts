import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

/** Absolute paths to deterministic test fixtures (tests/fixtures/). */
export const FIXTURES = {
  smallImage: path.join(here, "..", "fixtures", "small-image.png"),
  textImage: path.join(here, "..", "fixtures", "text-image.png"),
  facePhoto: path.join(here, "..", "fixtures", "face-photo.png"),
  gpsImage: path.join(here, "..", "fixtures", "gps-image.jpg"),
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
