import { readFileSync, readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";

import { createElement, type FunctionComponent } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { JobProgressProps } from "../../src/shared/ui/JobProgress.tsx";

/**
 * IN-05: the progress/status contract is one shared surface
 * (`src/shared/ui/JobProgress.tsx`).
 *
 * The `reports/79` census decided the shape, and this spec is the proof of the
 * claims that census supports:
 *
 * 1. HONESTY. A measured number renders a determinate `role="progressbar"`; a
 *    stage with no number renders the spinner and **no bar**. Nothing here can
 *    manufacture an indeterminate bar of invented length, and an out-of-range
 *    or non-finite upstream percentage is clamped into the range the element
 *    declares rather than published past it.
 * 2. SINGLE SOURCE. One file in `src/` owns `role="progressbar"` and
 *    `aria-busy`, the five long-job surfaces all import it, and the
 *    feature-local component it replaced is gone.
 * 3. NOT A LIVE REGION. The stage line is ordinary content here; announcement
 *    stays with the app's single `StatusAnnouncer` (D1), so a progress card
 *    cannot start talking for itself.
 *
 * React DOM server is used instead of a renderer dependency: this repo has no
 * DOM test environment and none is added here. Rendered behaviour over a real
 * job (an OCR percentage that actually advances) is the browser suite's job —
 * see `tests/tools/job-progress.spec.ts`.
 */

const ROOT = join(__dirname, "..", "..");
const SHARED_PATH = join(ROOT, "src", "shared", "ui", "JobProgress.tsx");

/** The six surfaces the census measured as long enough to need a contract. */
const ADOPTERS = [
  "src/features/image-upscaler/components/UpscalerLoadingOverlay.tsx",
  "src/features/image-upscaler/components/UpscalerResultDetailsCard.tsx",
  "src/features/ocr-reader/components/OcrTextEditorPane.tsx",
  "src/features/background-remover/components/BeforeAfterPreview.tsx",
  "src/features/image-compressor/components/CompressorExportCard.tsx",
  "src/features/image-resizer/components/ResizerExportCard.tsx",
];

function sourceOf(rel: string): string {
  return readFileSync(join(ROOT, rel), "utf8");
}

function walkFiles(dir: string, out: string[] = []): string[] {
  readdirSync(dir, { withFileTypes: true }).forEach((entry) => {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      walkFiles(full, out);
    } else if (entry.name.endsWith(".tsx") || entry.name.endsWith(".ts")) {
      out.push(full);
    }
  });
  return out;
}

const relOf = (full: string): string =>
  relative(ROOT, full).split(sep).join("/");

/** Render through the reconciler so the component gets a real tree. */
async function render(props: JobProgressProps): Promise<string> {
  const mod = await import(SHARED_PATH.replace(/\\/g, "/"));
  return renderToStaticMarkup(
    createElement(mod.default as FunctionComponent<object>, props),
  );
}

describe("JobProgress — the determinate/indeterminate rule", () => {
  it("renders a named, clamped bar when a measured number exists", async () => {
    const markup = await render({
      stage: "Upscaling",
      percent: 40,
      barLabel: "Upscale inference progress",
      elapsedLabel: "12s",
    });

    expect(markup).toMatch(
      /role="progressbar"[^>]*aria-label="Upscale inference progress"/,
    );
    expect(markup).toContain('aria-valuemin="0"');
    expect(markup).toContain('aria-valuemax="100"');
    expect(markup).toContain('aria-valuenow="40"');
    expect(markup).toContain('aria-valuetext="40%"');
    expect(markup).toContain("Upscaling");
    expect(markup).toContain("Elapsed: 12s");
    expect(markup).toContain("width:40%");
  });

  it("renders no bar at all while the stage is unmeasurable", async () => {
    for (const percent of [undefined, null]) {
      const markup = await render({
        stage: "Removing background",
        percent,
        barLabel: "OCR recognition progress",
      } as JobProgressProps);
      expect(markup, `percent=${String(percent)}`).not.toContain("progressbar");
      // The job is still marked busy and still named, so the surface is not silent.
      expect(markup).toContain('aria-busy="true"');
      expect(markup).toContain("Removing background");
    }
  });

  it("refuses a bar whose accessible name is missing", async () => {
    // The props union makes `percent` without `barLabel` a type error; this is
    // the runtime backstop for a caller that reaches around it.
    const markup = await render({
      stage: "Upscaling",
      percent: 60,
    } as unknown as JobProgressProps);
    expect(markup).not.toContain("progressbar");
  });

  it("treats 0 as a measurement and only null as unmeasured", async () => {
    // The distinction the OCR surface depends on: its hook seeds 0 before the
    // library reports anything, and the call site maps that seed to `null`.
    // Folding null into 0 here would make a fabricated reading look honest.
    const zero = await render({
      stage: "Reading English",
      percent: 0,
      barLabel: "OCR recognition progress",
    });
    expect(zero).toContain('aria-valuenow="0"');
    expect(zero).toContain('aria-valuetext="0%"');
  });

  it("clamps a mis-reporting upstream into the range it declares", async () => {
    const over = await render({
      stage: "Upscaling",
      percent: 137,
      barLabel: "Upscale inference progress",
    });
    expect(over).toContain('aria-valuenow="100"');
    expect(over).toContain("width:100%");

    const under = await render({
      stage: "Upscaling",
      percent: -5,
      barLabel: "Upscale inference progress",
    });
    expect(under).toContain('aria-valuenow="0"');

    // NaN/Infinity are not measurements; they must not become a fake 0% bar
    // that reads as "stuck at the start".
    for (const bogus of [Number.NaN, Number.POSITIVE_INFINITY]) {
      const markup = await render({
        stage: "Upscaling",
        percent: bogus,
        barLabel: "Upscale inference progress",
      });
      expect(markup, `percent=${bogus}`).not.toContain("progressbar");
    }
  });

  it("keeps the spinner out of the accessibility tree", async () => {
    const markup = await render({ stage: "Upscaling" });
    expect(markup).toContain('aria-hidden="true"');
    expect(markup).not.toContain("role=\"status\"");
    expect(markup).not.toContain("aria-live");
  });
});

describe("JobProgress — single source", () => {
  it("is the only file in src that owns a progressbar or a busy flag", () => {
    const owners = walkFiles(join(ROOT, "src"))
      .map(relOf)
      .filter((rel) => rel !== "src/shared/ui/JobProgress.tsx")
      .filter((rel) => {
        const text = sourceOf(rel);
        return (
          text.includes('role="progressbar"') || text.includes("aria-busy=")
        );
      });

    expect(owners, "files with their own progressbar/aria-busy").toEqual([]);
  });

  it("is imported by exactly the five measured long-job surfaces", () => {
    const importers = walkFiles(join(ROOT, "src", "features"))
      .map(relOf)
      .filter((rel) => sourceOf(rel).includes("shared/ui/JobProgress.tsx"))
      .sort();

    expect(importers).toEqual([...ADOPTERS].sort());
  });

  it("has replaced the feature-local export-progress component", () => {
    expect(() =>
      readFileSync(
        join(
          ROOT,
          "src/features/image-upscaler/components/UpscalerExportProgress.tsx",
        ),
        "utf8",
      ),
    ).toThrow();
  });

  it("is fed a measured number, never one invented at the call site", () => {
    const barLabels = new Map<string, string>();
    ADOPTERS.forEach((rel) => {
      const text = sourceOf(rel);
      const percentArg = /percent=\{([^}]*)\}/.exec(text)?.[1] ?? null;
      const hasBar = text.includes("barLabel=");

      if (hasBar) {
        expect(percentArg, `${rel} passes a bar label but no percent`)
          .not.toBeNull();
        // A literal here would be a fabricated measurement.
        expect(percentArg, `${rel} hard-codes its percentage`)
          .not.toMatch(/^\s*\d/);
        const label = /barLabel="([^"]+)"/.exec(text)?.[1] ?? "";
        expect(label, `${rel} names its bar`).not.toBe("");
        barLabels.set(rel, label);
      } else {
        // The background-removal job has no quantity channel: it must not
        // grow a bar by casting its stage into a number.
        expect(percentArg, `${rel} sends a percent with no bar label`)
          .toBeNull();
      }
    });

    // Two upscaler jobs can run at once — a preview pass and a full-resolution
    // export share the pipeline's stage vocabulary — so their bars must not
    // arrive under one accessible name. Measured: clicking export while the
    // preview was still loading put two `[aria-busy]` surfaces in the tree, both
    // labelled "Upscale inference progress".
    expect(
      new Set(barLabels.values()).size,
      `every bar names its own job (${JSON.stringify([...barLabels])})`,
    ).toBe(barLabels.size);
    expect([...barLabels.values()].sort()).toEqual(
      [
        "Compression progress",
        "OCR recognition progress",
        "Resize progress",
        "Upscale inference progress",
        "Upscale preview progress",
      ].sort(),
    );
  });
});
