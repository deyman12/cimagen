import path from "node:path";
import { fileURLToPath } from "node:url";
import { request } from "@playwright/test";

import {
  collectBuildInputs,
  distFreshness,
  distMarkerMtime,
  freshnessFailure,
  type Freshness,
} from "./distFreshness.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(here, "..", "..");

/**
 * Freshness guard: the suite drives the PRODUCTION build, so a `dist` older
 * than the sources makes every result a report about code that no longer
 * exists. `pretest` rebuilds for `npm test`, but `npx playwright test …` does
 * not, and `reuseExistingServer` hides even that.
 */
function assertFreshDist(): void {
  const freshness: Freshness = distFreshness(
    collectBuildInputs(projectRoot),
    distMarkerMtime(projectRoot),
  );
  if (!freshness.ok) {
    throw new Error(freshnessFailure(freshness));
  }
}

/**
 * Identity guard: `reuseExistingServer` would happily reuse ANY server on the
 * preview port — a foreign app once produced 30 green-but-fake smoke runs on
 * another project's vite preview. Fail the whole suite unless the served
 * HTML is unmistakably CimaGen.
 */
export default async function globalSetup() {
  assertFreshDist();

  const base = process.env.CIMAGEN_PREVIEW_URL ?? "http://localhost:4611";
  const ctx = await request.newContext();
  try {
    const res = await ctx.get(`${base}/cimagen/`);
    const html = await res.text();
    if (!/<title>[^<]*CimaGen/i.test(html)) {
      throw new Error(
        `Preview at ${base}/cimagen/ is not CimaGen (title mismatch). ` +
          "Stop the foreign server or use another port.",
      );
    }
  } finally {
    await ctx.dispose();
  }
}
