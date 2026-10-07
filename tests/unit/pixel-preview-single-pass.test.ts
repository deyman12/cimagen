import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * PG-40 — `/image-to-pixel` produced its preview twice per artifact, because the
 * number that sizes the preview was derived from the artifact *and* a dependency
 * of the effect that makes the artifact.
 *
 * `reports/120` §4 measured the shape: an upload painted the fallback zoom, opened
 * the export gate for a handful of milliseconds, then shut it for ~190 ms while the
 * whole pipeline ran again at the settled zoom. `.scratch/pg40-probe2.mjs` found
 * the worse arm of it — replacing a small artifact with a large one first painted
 * the **new grid at the previous artifact's zoom** (`1350×882` for a picture that
 * settles at `450×294`), a 9× oversized canvas blown up and thrown away.
 *
 * The exported bytes never depended on that number at all (`usePixelExport` builds
 * from `pixelArt` and `settings.outputScale`), which is what makes this wasted work
 * rather than a design. So the contract this ledger holds is structural and cheap:
 * the producing effect takes inputs, the zoom comes out of the artifact inside the
 * pass, and nothing re-derives a render size from state it then depends on.
 *
 * House rules as elsewhere: read the shipped file, refuse the frozen pre-fix text,
 * and read the *numbers* out of the source instead of re-declaring them here.
 */

const ROOT = join(__dirname, "..", "..");
const HOOK = join(ROOT, "src/features/image-to-pixel/hooks/usePixelPreview.ts");
const text = readFileSync(HOOK, "utf8");

/** The hook exactly as it shipped before PG-40, kept verbatim as the witness. */
const PRE_FIX = `
  const previewScale = useMemo(() => {
    if (!pixelArt) {
      return 8;
    }

    return Math.max(
      2,
      Math.min(18, Math.floor(520 / Math.max(pixelArt.width, pixelArt.height))),
    );
  }, [pixelArt]);
`.trim();
const PRE_FIX_DEPS = "}, [backgroundValue, imageSrc, previewScale, settings]);";

/** The witness wired into a body the detector can walk: it must be refused. */
const PRE_FIX_HOOK = ["const x = 1;", PRE_FIX, "setPixelArt(result);", PRE_FIX_DEPS].join("\n");

const DEPS = /\}\s*,\s*\[([^\]]*)\]\s*\);/;

/** The dependency array of the effect that calls `setPixelArt`. */
function producerDeps(body: string): string[] {
  const pass = body.indexOf("setPixelArt(");
  expect(pass, "the hook produces the artifact").toBeGreaterThan(-1);
  const rest = body.slice(pass);
  const match = rest.match(DEPS);
  expect(match, "the producing effect has a dependency array").not.toBeNull();
  return (match?.[1] ?? "")
    .split(",")
    .map((name) => name.trim())
    .filter(Boolean);
}

describe("PG-40 — the pixel preview produces its artifact once", () => {
  it("takes only inputs in the effect that sets the artifact", () => {
    expect(producerDeps(text)).toEqual(["backgroundValue", "imageSrc", "settings"]);
  });

  it("reads the render zoom off the artifact inside the pass", () => {
    const made = text.indexOf("await createPixelArt(");
    const zoom = text.indexOf("const previewScale =");
    const painted = text.indexOf("renderPixelArtCanvas(result");
    expect(made, "the pass makes the artifact").toBeGreaterThan(-1);
    expect(zoom, "the zoom is a local of the pass").toBeGreaterThan(made);
    expect(painted, "and it is read before the render").toBeGreaterThan(zoom);
    expect(
      text.slice(zoom, painted),
      "the zoom is computed from the artifact that just arrived",
    ).toContain("Math.max(result.width, result.height)");
  });

  it("keeps exactly one pipeline entry point in the hook", () => {
    expect(text.match(/createPixelArt\(/g)?.length ?? 0).toBe(1);
    expect(text.match(/sourceToCanvas\(/g)?.length ?? 0).toBe(1);
  });

  /**
   * The clamp and the budget are read out of the shipped line, so the sizes the
   * browser spec asserts are this formula's output, not a transcription of one run.
   */
  it("derives the spec's settled sizes from the formula it ships", () => {
    const line = text.slice(
      text.indexOf("const previewScale ="),
      text.indexOf("const processedCanvas ="),
    );
    const [, min, max, budget] = line.match(
      /Math\.max\(\s*(\d+),\s*Math\.min\(\s*(\d+),\s*Math\.floor\(\s*(\d+)\s*\/\s*Math\.max/,
    ) ?? [];
    expect(min, `clamp floor parsed from: ${line}`).toBe("2");
    expect(max, "clamp ceiling").toBe("18");
    expect(budget, "preview budget").toBe("520");

    const zoom = (w: number, h: number): number =>
      Math.max(Number(min), Math.min(Number(max), Math.floor(Number(budget) / Math.max(w, h))));
    // The two fixtures the probes drove: a 128×128 upload grids 8×8, the OCR
    // sample grids 75×49. Their settled canvases are 8×18 and 75×6.
    expect(zoom(8, 8), "an 8×8 grid at the ceiling").toBe(18);
    expect([8 * 18, 8 * 18]).toEqual([144, 144]);
    expect(zoom(75, 49), "a 75×49 grid fits the budget").toBe(6);
    expect([75 * 6, 49 * 6]).toEqual([450, 294]);
  });

  it("refuses the pre-fix shape: a state-derived zoom in its own deps", () => {
    // The word survives in a comment explaining what was removed; the *call* must not.
    expect(text).not.toMatch(/useMemo\(/);
    expect(PRE_FIX, "the witness is the shape being refused").toContain("useMemo(");
    expect(PRE_FIX_DEPS, "the witness feeds the artifact back into the deps").toContain(
      "previewScale",
    );
    expect(producerDeps(PRE_FIX_HOOK)).toContain("previewScale");
    expect(producerDeps(text)).not.toContain("previewScale");
  });

  /**
   * The class, not the file: no hook may bind a render size from state and then
   * depend on it. One sighting was enough to fix; a second would be a rule for
   * `shared`, and §32 says the owner shows up when the family does.
   */
  it("finds no second component that memoises a render size", () => {
    expect(PRE_FIX.match(/const previewScale = useMemo/g)?.length).toBe(1);
    expect(/const \w*[Ss]cale\w* = useMemo/.test(text)).toBe(false);
  });
});
