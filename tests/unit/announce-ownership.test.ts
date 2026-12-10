import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * IN-08: announce *ownership*, guarded as an inventory.
 *
 * The audit that opened this item counted features that do not import
 * `useAnnounceStatus`. Measuring the built app instead of reading imports
 * (`reports/88` §1) moved the line: silence is a property of a **verb**, not of
 * a feature, and three owners already cover the verbs a tool can perform —
 *
 *   preview/processing busy  → `useAnnounceStatus(flag, "Processing...")`
 *   processing finished      → the same hook's `SETTLE_MS` closer (PG-23)
 *   export started           → `useExportSingleFlight.tryBegin()` → "Exporting..."
 *   artifact handed over     → `downloadBlob()` → "Download started: <file>"
 *   export ended with no file→ the same hook's `end()` withdraws that sentence (PG-37)
 *
 * The last row is a *withdrawal*, not a fifth sentence: a failed export is
 * reported by the feature's `role="alert"` banner, which is assertive, and the
 * polite region must simply stop promising.
 *
 * A feature that bypasses an owner is not missing a feature flag, it is missing
 * a message. So these arms guard the bypasses, derived from the sources rather
 * than listed:
 *
 * - Arm 1 — only the shared export lib may build a download anchor. Seven
 *   features hand-rolled one; each was eight lines of `URL.createObjectURL` +
 *   `click()` + `revokeObjectURL` that silently opted out of the announce the
 *   shared helper performs.
 * - Arm 2 — a spinner painted *outside* an export card means the app is showing
 *   the user a busy state, so the feature must own the spoken half of it.
 * - Arm 3 — a spinner painted *on* an export card for an **async** export means
 *   the export itself takes time, so it must go through the single-flight that
 *   announces it. The asyncness test is what keeps the arm honest: `svg`'s
 *   export button shows the preview-conversion flag and its own export is
 *   synchronous, so claiming "Exporting..." there would be a false busy report.
 * - Arm 4 — the message text has owners. A feature calling `announce()`
 *   directly invents a fifth sentence no other tool says.
 *
 * What this file cannot see is whether the flag *really* flips and the region
 * *really* mutates. That is `tests/tools/announce-coverage.spec.ts`, which drives
 * each surface and reads the live region. The two layers fail for different
 * reasons: this one when ownership drifts, that one when ownership is present
 * but inert.
 */

const ROOT = join(__dirname, "..", "..");

const srcFiles = (dir: string): string[] => {
  const out: string[] = [];
  const walk = (d: string): void => {
    for (const name of readdirSync(d)) {
      const p = join(d, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (p.endsWith(".tsx") || p.endsWith(".ts")) out.push(p);
    }
  };
  walk(join(ROOT, dir));
  return out;
};

const relOf = (abs: string): string => relative(ROOT, abs).split(sep).join("/");

const read = (rel: string): string => readFileSync(join(ROOT, rel), "utf8");

/** Every `.tsx` component of one feature, as repo-relative paths. */
const featureComponents = (feature: string): string[] =>
  srcFiles(join("src", "features", feature))
    .map(relOf)
    .filter((rel) => rel.endsWith(".tsx"));

const featureDirs = readdirSync(join(ROOT, "src", "features"));

const contains = (rel: string, needle: string): boolean =>
  read(rel).includes(needle);

/* ------------------------------------------------------------------ arm 1 */

describe("the download anchor has one owner", () => {
  const ANCHOR = 'createElement("a")';

  /** Derived, so a new hand-rolled download is a red test, not a silent one. */
  const anchorFiles = srcFiles("src")
    .map(relOf)
    .filter((rel) => contains(rel, ANCHOR))
    .sort();

  it("only the shared export lib builds an anchor", () => {
    expect(anchorFiles, "files that create a download anchor").toEqual([
      "src/shared/lib/exportImage.ts",
    ]);
  });

  it("the shared owner is the one that announces the handover", () => {
    const text = read("src/shared/lib/exportImage.ts");
    expect(text).toContain("announce(`Download started: ${filename}`)");
  });
});

/* ------------------------------------------------------------ arms 2 and 3 */

describe("a painted busy state owns its spoken half", () => {
  const SPINNER = "animate-spin";

  const exportCardsOf = (feature: string): string[] =>
    featureComponents(feature).filter((rel) =>
      /ExportCard\.tsx$/.test(rel),
    );

  const busyInExportCard = (feature: string): boolean =>
    exportCardsOf(feature).some((rel) => contains(rel, SPINNER));

  const busyOutsideExportCard = (feature: string): boolean =>
    featureComponents(feature)
      .filter((rel) => !exportCardsOf(feature).includes(rel))
      .some((rel) => contains(rel, SPINNER));

  const hasSpinner = (feature: string): boolean =>
    featureComponents(feature).some((rel) => contains(rel, SPINNER));

  /**
   * Is the function wired as this feature's export actually `async`? The
   * handler is found by the identifier passed to `onExport:`, then searched
   * across the slice, because some features define it in a separate export
   * hook. Absent a handler, treat it as not-async: the arm only ever *adds*
   * an obligation when it can name the operation.
   */
  const exportHandlerIsAsync = (feature: string): boolean => {
    const files = srcFiles(join("src", "features", feature)).map(relOf);
    const names = new Set<string>();
    for (const rel of files) {
      for (const match of read(rel).matchAll(/onExport:\s*([A-Za-z_$][\w$]*)/g)) {
        names.add(match[1] as string);
      }
    }
    if (names.size === 0) return false;
    for (const rel of files) {
      const text = read(rel);
      for (const name of names) {
        if (new RegExp(`(const|function)\\s+${name}\\s*(=\\s*async|\\()`)
          .test(text) &&
          new RegExp(`(const|function)\\s+${name}\\s*=\\s*async`).test(text)) {
          return true;
        }
      }
    }
    return false;
  };

  /**
   * The *call*, never the import. An earlier draft of this arm matched the bare
   * identifier, so deleting a feature's `useAnnounceStatus(...)` line and
   * leaving its import behind kept the guard green — battery arm U-M3 proved
   * that, and a guard that green-lights its own subject is worse than none.
   */
  const hasAnnounceHook = (feature: string): boolean =>
    srcFiles(join("src", "features", feature))
      .map(relOf)
      .some((rel) => contains(rel, "useAnnounceStatus("));

  const hasSingleFlight = (feature: string): boolean =>
    srcFiles(join("src", "features", feature))
      .map(relOf)
      .some((rel) => contains(rel, "useExportSingleFlight("));

  const hasAnyOwner = (feature: string): boolean =>
    hasAnnounceHook(feature) || hasSingleFlight(feature);

  /**
   * Deliberately coarse: *some* live-region owner, not a specific one. The
   * reason is measured, not theoretical — `pdf-converter` paints a spinner in
   * its preview toolbar that is driven by the **export** flag, so demanding
   * `useAnnounceStatus` there would report one operation twice (it now says
   * "Exporting..." from the shared funnel). Which verb a given busy state
   * owes is a runtime question and belongs to
   * `tests/tools/announce-coverage.spec.ts`; this arm only refuses a feature
   * that paints busy and owns no path to the live region at all.
   */
  const previewSilent = featureDirs
    .filter((feature) => hasSpinner(feature) && !hasAnyOwner(feature))
    .sort();

  const exportSilent = featureDirs
    .filter(
      (feature) =>
        busyInExportCard(feature) &&
        exportHandlerIsAsync(feature) &&
        !hasSingleFlight(feature),
    )
    .sort();

  it("no feature paints a processing spinner without announcing it", () => {
    expect(previewSilent, "features with a busy state and no live region owner").toEqual(
      [],
    );
  });

  it("no feature paints a busy export button without the export owner", () => {
    expect(
      exportSilent,
      "features whose async export shows busy but never says so",
    ).toEqual([]);
  });

  /**
   * The arm-3 exemption is a measurement, not a preference: `svg-converter`'s
   * export card swaps its label on the *preview conversion* flag and its own
   * export is a synchronous Blob build, so "Exporting..." would report a wait
   * that does not exist. If that export ever becomes async the sentence above
   * goes false and this arm says so.
   */
  it("the sync-export exemption still describes svg", () => {
    const svg = "src/features/svg-converter/hooks/useSvgConverter.ts";
    expect(read(svg)).toMatch(/const handleExport = \(\): void =>/);
    expect(exportHandlerIsAsync("svg-converter")).toBe(false);
    expect(busyInExportCard("svg-converter")).toBe(true);
  });

  /**
   * Arm 2's shape is only meaningful if the derivation still finds spinners
   * where the product actually shows them. A census that silently matched zero
   * files would pass forever, so the counts are pinned to the measured ones.
   */
  it("the spinner census still sees the surfaces it was written against", () => {
    const withAnySpinner = featureDirs.filter(
      (feature) => busyInExportCard(feature) || busyOutsideExportCard(feature),
    );
    expect(withAnySpinner.length).toBeGreaterThanOrEqual(25);
    expect(busyOutsideExportCard("metadata-viewer")).toBe(true);
    expect(busyOutsideExportCard("svg-converter")).toBe(true);
    expect(busyInExportCard("ico-converter")).toBe(true);
    expect(busyInExportCard("pdf-converter")).toBe(true);
    // app-icon and ico paint busy ONLY on the export card, so arm 2 must not
    // demand a preview announcement from them — that would double-report.
    expect(busyOutsideExportCard("app-icon-generator")).toBe(false);
    expect(busyOutsideExportCard("ico-converter")).toBe(false);
  });
});

/* ------------------------------------------------------------------ arm 4 */

describe("the announcement text has owners", () => {
  /**
   * `image-upscaler` announces `state.stage` — progress strings owned by the
   * job-progress contract (`reports/86`), not a fifth tool-facing sentence.
   */
  const ALLOWED = [
    "src/shared/hooks/useAnnounceStatus.ts",
    "src/shared/hooks/useExportSingleFlight.ts",
    "src/shared/lib/exportImage.ts",
    "src/shared/lib/liveAnnouncer.ts",
    "src/features/image-upscaler/hooks/useImageUpscaler.ts",
    "src/features/image-upscaler/hooks/useUpscalerExport.ts",
  ].sort();

  const callers = srcFiles("src")
    .map(relOf)
    .filter((rel) => {
      const text = read(rel);
      return (
        /(^|[^.\w])announce\(/m.test(text) &&
        !rel.endsWith("shared/lib/liveAnnouncer.ts")
      );
    })
    .sort();

  it("only the owners call announce()", () => {
    expect(callers.filter((rel) => rel !== "src/shared/lib/liveAnnouncer.ts").sort())
      .toEqual(ALLOWED.filter((rel) => rel !== "src/shared/lib/liveAnnouncer.ts"));
  });

  /** The four sentences, as the browser layer will observe them. */
  it("the owners say the four sentences and no more", () => {
    expect(read("src/shared/hooks/useAnnounceStatus.ts")).toContain(
      "announce(message)",
    );
    expect(read("src/shared/hooks/useExportSingleFlight.ts")).toContain(
      'announce("Exporting...")',
    );
    expect(read("src/shared/lib/exportImage.ts")).toContain("Download started:");
    expect(read("src/shared/hooks/useAnnounceStatus.ts")).toContain(
      'DEFAULT_DONE_MESSAGE = "Processing complete."',
    );
  });

  /**
   * PG-23's terminal sentence is the hook's, not the features'. This arm is the
   * narrow version of that claim: no feature may *copy* the closer, since that
   * is how a hand-written one starts (`announce()` itself is already refused by
   * the arm above). Only the shared owner re-arms the cancel-on-next-start that
   * keeps a slider burst from shouting (EV-159), so a copied sentence is a tool
   * that silently does not coalesce.
   */
  it("no feature words its own completion", () => {
    const offenders = srcFiles(join("src", "features"))
      .map(relOf)
      .filter((rel) => contains(rel, "Processing complete."))
      .sort();
    expect(offenders, "feature files that say the owner's closer").toEqual([]);
  });

  /**
   * The coalescing is a property of the owner, so the owner must keep both
   * halves: a cancel that only clears a timer without re-arming would strand
   * the region on "Processing..." exactly as the missing sentence did.
   */
  it("the completion is cancelled by the next start, not merely timed", () => {
    const text = read("src/shared/hooks/useAnnounceStatus.ts");
    expect(text).toContain("clearTimeout(pending.current)");
    expect(text).toContain("if (!started.current)");
    expect(text).toMatch(/started\.current = false;\s*announce\(doneMessage\)/);
  });

  /**
   * The two export sentences have an order: the handover is what *keeps* the
   * promise, so a release that runs first would withdraw a sentence the run has
   * not replaced yet. Invisible at the surface — a clear and an `announce`
   * inside one task coalesce into a single commit (EV-148 from the DOM side),
   * which is exactly why the ordering is pinned in source instead. Measured over
   * every `tryBegin` site that also hands over a file.
   */
  it("the handover is said before the flight releases", () => {
    const checked: string[] = [];
    for (const rel of srcFiles(join("src", "features"))
      .map(relOf)
      .sort()) {
      const text = read(rel);
      if (!text.includes("flight.tryBegin(")) continue;
      // Window each claim between itself and the next claim in the same file: a
      // later handler's handover is not this one's business.
      const claims: number[] = [];
      for (let from = 0; ; ) {
        const found = text.indexOf("flight.tryBegin(", from);
        if (found === -1) break;
        claims.push(found);
        from = found + 1;
      }
      claims.forEach((claim, i) => {
        const stop = i + 1 < claims.length ? claims[i + 1]! : text.length;
        const window = text.slice(claim, stop);
        const release = window.indexOf("flight.end(");
        const handover = /\bdownload[A-Z]\w*\(/.exec(window);
        // A window that hands nothing over is not a promise this arm can read.
        if (release === -1 || handover === null) return;
        checked.push(`${rel}:${text.slice(0, claim).split("\n").length}`);
        expect(
          handover.index < release,
          `${rel}: the release at line ${
            text.slice(0, claim + release).split("\n").length
          } precedes the handover at line ${
            text.slice(0, claim + handover.index).split("\n").length
          } — the region would be retired before the file is named`,
        ).toBe(true);
      });
    }
    // The claim reads the *first* handover, not the last: a per-format batch
    // loop may legitimately interleave later ones, so the wider claim would
    // over-constrain a shape that is not a bug. 41 of the 42 measured
    // `tryBegin` windows hand a file over here; the 42nd is `html-to-image`,
    // which sits outside this funnel entirely (PG-37's side finding).
    expect(
      checked.length,
      `the claim is only as wide as the sites measured (${checked.join(", ")})`,
    ).toBe(41);
    expect(
      checked.some((site) => site.startsWith("src/features/lowres-generator/")),
      "the one callback-emitting site is in the census",
    ).toBe(true);
  });

  /**
   * PG-37 / EV-167. The export verb had the same missing half in a different
   * shape: `tryBegin` opened "Exporting..." and `end` said nothing, so an export
   * that ended without handing a file over left the region promising one —
   * measured stranded on four routes (`reports/115`). The closer lives here for
   * the same reason PG-23's lives in `useAnnounceStatus`: a caller cannot be
   * trusted to know whether the sentence it wrote is still the current one.
   * Both halves are pinned because the *conditions* are the claim, not the call:
   * retire only when the funnel is fully released, or a second format still
   * encoding is spoken for by a silence.
   */
  it("the export sentence is closed by the owner that opened it", () => {
    const text = read("src/shared/hooks/useExportSingleFlight.ts");
    expect(text).toContain('announce("Exporting...")');
    const end = /const end = useCallback[\s\S]*?\}, \[\]\);/.exec(text);
    expect(end, "the release half of the funnel").not.toBeNull();
    expect(end?.[0]).toContain('retireIfCurrent("Exporting...")');
    expect(end?.[0]).toContain("inFlight.current.size === 0");
  });

  /**
   * Withdrawal is the narrowest capability the store offers, so it is also the
   * one most easily used as a mute. Derived from the sources like arm 4: a
   * feature that clears the region is a tool that decided silence is its own.
   */
  it("only the shared owners withdraw a sentence", () => {
    const withdrawers = srcFiles("src")
      .map(relOf)
      .filter((rel) => contains(rel, "retireIfCurrent("))
      .sort();
    expect(withdrawers).toEqual([
      "src/shared/hooks/useExportSingleFlight.ts",
      "src/shared/lib/liveAnnouncer.ts",
    ]);
  });
});
