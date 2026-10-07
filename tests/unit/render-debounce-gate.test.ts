import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * PG-35: a route whose export artifact is painted behind a debounce must gate that
 * export on the paint.
 *
 * `reports/109` §3 measured the defect one route at a time: `disabled: !imageSrc`
 * reads the *input*, while the canvas the download reads is painted 120–220 ms later
 * behind a `setTimeout` plus an async decode. Clicking the moment the button lit up
 * returned the previous frame — and since the filename is computed from state at
 * click time, the artifact arrived named for what the user asked for and holding what
 * they had not (`TOTALLY DIFFERENT` carried `HELLO WORLD`'s checksum,
 * `pokemon_card_SQUIRTLE.png` carried PIKACHU's bytes).
 *
 * The scan is a census, not a list — the PG-30 lesson (`reports/108` §1) is that a
 * guard keyed on file names or on the word "Export" goes blind the moment someone
 * names a file well. A site joins by shape: a `useState(false)` busy flag whose setter
 * is written **inside a `useEffect` that contains a `setTimeout`**, in a feature that
 * also downloads something. That single rule finds **21** features. `isDirty` and
 * `isDragging` are excluded because their setters live in other effects; the remaining
 * output-state features and the four export-time producers are excluded by *named
 * exemption*, each with a structural proof.
 *
 * Two arms decide honest-or-not for a gated site, and both were measured broken:
 *  - **placement** — `setBusy(true)` runs before the `setTimeout`, so the flag covers
 *    the debounce window as well as the paint. Raised *inside* the callback, it says
 *    nothing about the window — the shape that shipped.
 *  - **gate** — an export `disabled:` expression mentions that same flag.
 *
 * Eleven sites pass (the nine creator routes PG-35 measured, `image-adjust` — the
 * `disabled: !hasCanvas || isAdjusting` precedent that pass copied — and
 * `html-to-image`). `html-to-image` only joined after PG-25 re-measured it. PG-35 had
 * exempted it on the proof "gates on the captured canvas value", and that proof is the
 * defect: `capturedCanvas` is `renderer.result?.canvas`, which during the 260 ms
 * debounce *is* the previous document. A PNG clicked at fill+0..300 ms exported that
 * previous document 4/4 times (zero red pixels in a 1568×1028 raster whose centre
 * should have been `#ff0000`), button enabled for every click. Reading a produced value
 * keeps a button dark until output exists; it says nothing about whether that output is
 * current, so a route whose produced value survives the next render needs the paint in
 * its gate as well.
 *
 * Ten are exempt, each holding to one of two structural proofs, and neither proof is a
 * freshness claim. Six gate on a *produced value* (`svgOutput`, `hasPixelArt`, …)
 * rather than on a canvas ref — the honest mechanism, but their freshness rests on a
 * value this guard cannot see the production time of, which is exactly the assumption
 * `html-to-image` just falsified. Those six are this row's residual, not its alibi. The
 * other four re-derive the artifact at click time, like `advanced-cropper` scales at
 * export time, so their download can never be one frame behind.
 */

const ROOT = join(__dirname, "..", "..");

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...sourceFiles(full));
    else if (/\.tsx?$/.test(entry.name)) out.push(full);
  }
  return out;
}

const read = (abs: string): string =>
  readFileSync(abs, "utf8").replace(/\r\n/g, "\n");

/** `src/features/<slug>/hooks/<file>.ts` → `<slug>`. */
const featureOf = (rel: string): string => rel.split("/")[2] ?? "(unknown)";

const lineAt = (source: string, index: number): number =>
  source.slice(0, index).split("\n").length;

function indicesOf(source: string, needle: string, from = 0): number[] {
  const out: number[] = [];
  for (let i = source.indexOf(needle, from); i >= 0; i = source.indexOf(needle, i + 1)) {
    out.push(i);
  }
  return out;
}

/**
 * A `disabled:` or `disabled={…}` read out to its terminator, so a gate written across
 * six lines (`pokemon-card-creator`) is still one expression. Anchored at line start,
 * which is what drops the Tailwind `disabled:opacity-50` inside a class string.
 */
function gateExpressions(source: string): string[] {
  const out: string[] = [];
  for (const at of [
    ...indicesOf(source, "disabled:"),
    ...indicesOf(source, "disabled={"),
  ]) {
    const lineStart = source.lastIndexOf("\n", at) + 1;
    if (source.slice(lineStart, at).trim() !== "") continue;
    const expression = readGateExpression(source, at);
    if (expression !== null && !expression.includes(`"`)) out.push(expression);
  }
  return out;
}

function readGateExpression(source: string, at: number): string | null {
  let i = at + (source[at + "disabled".length] === ":" ? "disabled:".length : "disabled=".length);
  while (source[i] === " " || source[i] === "\t") i += 1;
  let start = i;
  let depth = 0;
  if (source[i] === "{") {
    start += 1;
    i += 1;
  }
  for (; i < source.length; i += 1) {
    const ch = source[i];
    if (ch === "(" || ch === "[" || ch === "{") depth += 1;
    else if (ch === ")" || ch === "]" || ch === "}") {
      if (depth > 0) depth -= 1;
      else return flatten(source.slice(start, i));
    } else if (depth === 0 && (ch === "," || ch === ";")) {
      return flatten(source.slice(start, i));
    }
  }
  return null;
}

const flatten = (text: string): string => text.replace(/\s+/g, " ").trim();

const DECLARATION = /const \[(is[A-Z]\w+), (set[A-Z]\w+)\] = useState\(false\)/g;
const EXPORT_CALL = /downloadCanvas\(|downloadBlob\(|toBlob\(|toDataURL\(/;

type Candidate = {
  feature: string;
  rel: string;
  flag: string;
  setter: string;
  raiseBeforeTimer: boolean;
  raiseLine: number;
  timerLine: number;
};

function candidatesIn(rel: string, source: string): Candidate[] {
  const out: Candidate[] = [];
  for (const decl of source.matchAll(DECLARATION)) {
    const flag = decl[1]!;
    const setter = decl[2]!;
    for (const effectAt of indicesOf(source, "useEffect(")) {
      const effectEnd = source.indexOf("\n  }, [", effectAt);
      if (effectEnd < 0) continue;
      const timerAt = indicesOf(source, "setTimeout(", effectAt).find(
        (i) => i < effectEnd,
      );
      if (timerAt === undefined) continue;
      // The effect owns the flag only if it writes it. This is what keeps a file with
      // four busy flags down to the one that means "the artifact is being painted".
      if (!new RegExp(`\\b${setter}\\(`).test(source.slice(effectAt, effectEnd)))
        continue;
      const raiseAt = indicesOf(source, `${setter}(true)`, effectAt).find(
        (i) => i <= effectEnd,
      );
      out.push({
        feature: featureOf(rel),
        flag,
        raiseBeforeTimer: raiseAt !== undefined && raiseAt < timerAt,
        raiseLine: raiseAt === undefined ? -1 : lineAt(source, raiseAt),
        rel,
        setter,
        timerLine: lineAt(source, timerAt),
      });
    }
  }
  return out;
}

/** The measured exemptions, each with the structural fact that earns it. */
const EXEMPT: Array<{
  feature: string;
  proof: { kind: "gate-needle"; needle: string } | { kind: "produces-at-export"; producer: string };
  why: string;
}> = [
  // Gate reads a produced value, so it is one honest shape removed from this arm: it
  // cannot be stale-by-input, but nothing here proves when the value was produced —
  // `html-to-image` is the route where that gap turned out to be a defect.
  { feature: "image-to-ansi-art", proof: { kind: "gate-needle", needle: "ansiResult" }, why: "gates on the produced frame" },
  { feature: "image-to-ascii", proof: { kind: "gate-needle", needle: "hasResult" }, why: "gates on the produced text" },
  { feature: "image-to-emoji-mosaic", proof: { kind: "gate-needle", needle: "hasMosaic" }, why: "gates on the produced mosaic" },
  { feature: "image-to-pixel", proof: { kind: "gate-needle", needle: "hasPixelArt" }, why: "gates on the produced pixel art" },
  { feature: "lowres-generator", proof: { kind: "gate-needle", needle: "hasProcessedPreview" }, why: "gates on the processed preview" },
  { feature: "svg-converter", proof: { kind: "gate-needle", needle: "svgOutput" }, why: "gates on the emitted SVG source" },
  // Artifact re-derived inside the export handler, so the download is never the
  // preview canvas. Same class as advanced-cropper scaling at export time.
  { feature: "background-remover", proof: { kind: "produces-at-export", producer: "removeBackground" }, why: "runs the model again at export" },
  { feature: "face-blur", proof: { kind: "produces-at-export", producer: "renderFaceBlur" }, why: "blurs at full size on export" },
  { feature: "image-to-line-art", proof: { kind: "produces-at-export", producer: "createLineArtExportCanvas" }, why: "traces again at export" },
  { feature: "meme-generator", proof: { kind: "produces-at-export", producer: "renderMeme" }, why: "renders the export canvas on click" },
];

const EXEMPT_FEATURES = EXEMPT.map((e) => e.feature).sort();

/**
 * The counter-case. `advanced-cropper` scales at export time and never repaints its
 * preview when Output Width changes, so `reports/109` §3 measured it as the one route
 * whose first click was honest — and a busy-flag gate here would disable a button
 * whose artifact was already correct. Its gate does read `isExporting`, which is the
 * download lock and not a paint, so the arm refuses only the render-flag names.
 */
const SCALES_AT_EXPORT = "advanced-cropper";

/** The nine creator routes PG-35 measured, the `image-adjust` precedent and `html-to-image`. */
const GATED_FEATURES = [
  "blackpink-creator",
  "bluearchive-logo",
  "duotone-creator",
  "html-to-image",
  "image-adjust",
  "paperwriter-creator",
  "phlogo-creator",
  "pokemon-card-creator",
  "statistic-frame-creator",
  "thumbnail-creator",
  "wasted-creator",
];

const FILES = sourceFiles(join(ROOT, "src", "features"))
  .map((abs) => ({ abs, rel: abs.slice(ROOT.length + 1).replace(/\\/g, "/") }))
  .map(({ rel }) => ({ rel, source: read(join(ROOT, rel)) }));

const gatesByFeature = new Map<string, string[]>();
const sourcesByFeature = new Map<string, string[]>();
for (const { rel, source } of FILES) {
  const feature = featureOf(rel);
  gatesByFeature.set(
    feature,
    [...(gatesByFeature.get(feature) ?? []), ...gateExpressions(source)],
  );
  sourcesByFeature.set(feature, [...(sourcesByFeature.get(feature) ?? []), source]);
}

const exportedFeatures = new Set(
  [...sourcesByFeature]
    .filter(([, sources]) => sources.some((s) => EXPORT_CALL.test(s)))
    .map(([feature]) => feature),
);

const CANDIDATES = FILES.flatMap(({ rel, source }) =>
  exportedFeatures.has(featureOf(rel)) ? candidatesIn(rel, source) : [],
);

const gated = CANDIDATES.filter((c) => !EXEMPT_FEATURES.includes(c.feature));
const exempt = CANDIDATES.filter((c) => EXEMPT_FEATURES.includes(c.feature));

/** Every verdict against one site, as sentences. Shared by the census and the probe. */
function offenses(c: Candidate, gates: string[]): string[] {
  const out: string[] = [];
  if (!gates.some((g) => new RegExp(`\\b${c.flag}\\b`).test(g))) {
    out.push(
      `gate never mentions ${c.flag} (gates found: ${gates.join(" | ") || "none"})`,
    );
  }
  if (!c.raiseBeforeTimer) {
    out.push(
      `${c.setter}(true) is at line ${c.raiseLine} against the timer at line ${c.timerLine} — the debounce window is untracked, so the button enables over a canvas that still holds the previous picture`,
    );
  }
  return out;
}

const describeSite = (c: Candidate): string =>
  `${c.feature}: ${c.rel} (${c.flag})`;

describe("PG-35: a debounced render gates the export it feeds", () => {
  it("finds the debounced-render population by shape, not by name", () => {
    expect(
      [...new Set(CANDIDATES.map((c) => c.feature))].sort(),
      `the scan found:\n${CANDIDATES.map((c) => `  ${describeSite(c)}`).join("\n")}`,
    ).toEqual([...GATED_FEATURES, ...EXEMPT_FEATURES].sort());
  });

  it("holds the ten gated routes PG-35 measured, no more and no fewer", () => {
    expect(
      [...new Set(gated.map((c) => c.feature))].sort(),
      `gated sites:\n${gated.map((c) => `  ${describeSite(c)}`).join("\n")}`,
    ).toEqual(GATED_FEATURES);
  });

  it("keeps every exemption earning its place with a structural proof", () => {
    expect(
      [...new Set(exempt.map((c) => c.feature))].sort(),
      `exempted sites:\n${exempt.map((c) => `  ${describeSite(c)}`).join("\n")}`,
    ).toEqual(EXEMPT_FEATURES);

    for (const entry of EXEMPT) {
      const gates = gatesByFeature.get(entry.feature) ?? [];
      const sources = sourcesByFeature.get(entry.feature) ?? [];
      const proof = entry.proof;
      if (proof.kind === "gate-needle") {
        expect(
          gates.some((g) => g.includes(proof.needle)),
          `${entry.feature} is exempt because its gate reads ${proof.needle} (${entry.why}); its gates are now ${gates.join(" | ")}`,
        ).toBe(true);
      } else {
        expect(
          sources.some(
            (s) =>
              s.includes(`await ${proof.producer}(`) && EXPORT_CALL.test(s),
          ),
          `${entry.feature} is exempt because ${proof.producer} runs inside the export handler; that call is gone, so the download may again be reading a canvas the debounce paints`,
        ).toBe(true);
      }
    }
  });

  it("passes both arms on every gated site", () => {
    const offenders = gated
      .flatMap((c) =>
        offenses(c, gatesByFeature.get(c.feature) ?? []).map(
          (verdict) => `${describeSite(c)} → ${verdict}`,
        ),
      );
    expect(offenders, `\n${offenders.join("\n")}`).toEqual([]);
  });

  it("never gates the route that scales at export time", () => {
    expect(
      CANDIDATES.filter((c) => c.feature === SCALES_AT_EXPORT),
      `${SCALES_AT_EXPORT} has no debounced render effect; a flag here would mean the census moved`,
    ).toEqual([]);
    const gates = gatesByFeature.get(SCALES_AT_EXPORT) ?? [];
    expect(
      gates.filter((g) => /isProcessing|isRendering|isAdjusting|isDetecting/.test(g)),
      `${SCALES_AT_EXPORT} exports honestly from the first click, so no *render* flag may enter its gate (${SCALES_AT_EXPORT}'s measured gate is ${gates.join(" | ")}; the isExporting term there is the download lock, not a paint)`,
    ).toEqual([]);
  });

  it("refuses the shape that shipped", () => {
    const preFix = `
export default function usePlantedProbe() {
  const [isRendering, setIsRendering] = useState(false);
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  useEffect(() => {
    if (!imageSrc) {
      return undefined;
    }
    debounceRef.current = setTimeout(() => {
      setIsRendering(true);
      void renderCanvases();
    }, 150);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [imageSrc, renderCanvases]);
  return {
    exportCard: {
      disabled: !imageSrc,
      onExport: handleExport,
    },
  };
}
`;
    const rel = "src/features/planted-probe/hooks/usePlantedProbe.ts";
    const found = candidatesIn(rel, preFix);
    expect(found, "the scan must claim the pre-fix shape").toHaveLength(1);
    const verdicts = offenses(found[0]!, gateExpressions(preFix));
    expect(verdicts, "…and both arms must fail it").toHaveLength(2);
    expect(verdicts.join("\n")).toContain("the debounce window is untracked");
    expect(gateExpressions(preFix), "…with the stale gate named").toEqual([
      "!imageSrc",
    ]);
  });
});
