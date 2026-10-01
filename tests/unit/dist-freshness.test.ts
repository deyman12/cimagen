// Anomaly (4): the browser suite runs against `dist`, and `reuseExistingServer`
// means nothing in the run notices a `dist` that predates the sources. The fold
// below is what `tests/helpers/global-setup.ts` refuses to run without.
import { describe, expect, it } from "vitest";

import {
  distFreshness,
  freshnessFailure,
  newestInput,
  type BuildInput,
} from "../helpers/distFreshness.js";

const T0 = 1_700_000_000_000; // an arbitrary epoch; only differences matter
const input = (file: string, ageMs: number): BuildInput => ({
  file,
  mtimeMs: T0 + ageMs,
});

describe("distFreshness", () => {
  it("accepts a build written after every input", () => {
    const inputs = [input("src/a.ts", 0), input("src/b.ts", 1_000)];
    expect(distFreshness(inputs, T0 + 5_000)).toEqual({ ok: true });
  });

  it("accepts the same-millisecond case a coarse clock produces", () => {
    // `npm run build` writes the marker in the same tick it last read an input
    // on a 1 ms-grained filesystem clock; refusing that would fail every run.
    expect(distFreshness([input("index.html", 5_000)], T0 + 5_000)).toEqual({ ok: true });
  });

  it("names the newest input when one is newer than the build", () => {
    const inputs = [
      input("src/old.ts", 0),
      input("src/features/html-to-image/lib/htmlFetcher.ts", 9_000),
      input("src/newer.ts", 3_000),
    ];
    const result = distFreshness(inputs, T0 + 1_000);
    expect(result).toMatchObject({
      ok: false,
      reason: "stale",
      newestInput: { file: "src/features/html-to-image/lib/htmlFetcher.ts" },
      distMtimeMs: T0 + 1_000,
    });
  });

  it("refuses when there is no build at all", () => {
    expect(distFreshness([input("src/a.ts", 0)], null)).toMatchObject({
      ok: false,
      reason: "no-dist",
    });
  });

  it("refuses an input list it cannot see, instead of calling it fresh", () => {
    // Walking from the wrong root yields [] — that is a broken collector, not
    // evidence of freshness.
    expect(distFreshness([], T0)).toMatchObject({ ok: false, reason: "no-inputs" });
  });

  it("picks the maximum, not the last entry", () => {
    expect(newestInput([input("a", 5), input("b", 9), input("c", 1)]))?.toEqual({
      file: "b",
      mtimeMs: T0 + 9,
    });
    expect(newestInput([])).toBeNull();
  });

  it("tells the reader which file moved and what to run", () => {
    const stale = distFreshness([input("src/app/routes.ts", 8_000)], T0 + 2_000);
    if (stale.ok) throw new Error("expected a stale verdict");
    const message = freshnessFailure(stale);
    expect(message).toContain("src/app/routes.ts");
    expect(message).toContain("STALE");
    expect(message).toContain("npm run build");

    const missing = distFreshness([input("src/app/routes.ts", 8_000)], null);
    if (missing.ok) throw new Error("expected a no-dist verdict");
    expect(freshnessFailure(missing)).toContain("npm run build");
  });
});
