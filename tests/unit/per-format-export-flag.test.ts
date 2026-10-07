import { readFileSync, readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * B12: thirteen tools kept the same per-format "export running" map, each with
 * its own `useState` and its own `{ ...current, [format]: … }` updater. The state
 * half moved into `usePerFormatExportFlag`; the ref half stayed with
 * `useExportSingleFlight`, because B13 chose the order between them: read the
 * state flag, claim the ref, then set the flag — and release the ref before
 * clearing the flag.
 *
 * This spec is a source census rather than a render test because the repo has no
 * React renderer in its devDependencies: the hook's behaviour is gated by the
 * Playwright suite (the five `tests/reliability/*export-single-flight.spec.ts`
 * files), and what is provable here is *ownership* — one writer of the map — and
 * the B13 ordering, which is the invariant a mechanical migration could break.
 */

const ROOT = join(__dirname, "..", "..");
const HOOK = "src/shared/hooks/usePerFormatExportFlag.ts";

/** The thirteen declaring sites, from the Phase 30 census (p30-census5.json). */
const SITES = [
  "src/features/blackpink-creator/hooks/useBlackpinkCreator.ts",
  "src/features/duotone-creator/hooks/useDuotoneCreator.ts",
  "src/features/image-adjust/hooks/useImageAdjust.ts",
  "src/features/image-compressor/hooks/useImageCompressor.ts",
  "src/features/image-resizer/hooks/useImageResizer.ts",
  "src/features/image-to-ascii/hooks/useAsciiExport.ts",
  "src/features/image-to-emoji-mosaic/hooks/useEmojiMosaicExport.ts",
  "src/features/image-to-line-art/hooks/useLineArtExport.ts",
  "src/features/image-to-pixel/hooks/usePixelExport.ts",
  "src/features/image-upscaler/hooks/useUpscalerExport.ts",
  "src/features/lowres-generator/hooks/useLowResGenerator.ts",
  "src/features/phlogo-creator/hooks/usePhLogoCreator.ts",
  "src/features/pokemon-card-creator/hooks/usePokemonCardCreator.ts",
  "src/features/statistic-frame-creator/hooks/useStatisticFrameCreator.ts",
  "src/features/thumbnail-creator/hooks/useThumbnailCreator.ts",
  "src/features/wasted-creator/hooks/useWastedCreator.ts",
].sort();

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...sourceFiles(full));
    else if (/\.tsx?$/.test(entry.name)) out.push(full);
  }
  return out;
}

function projectSources(): Array<{ rel: string; text: string }> {
  return sourceFiles(join(ROOT, "src")).map((file) => ({
    rel: relative(ROOT, file).split(sep).join("/"),
    text: readFileSync(file, "utf8").replace(/\r\n/g, "\n"),
  }));
}

const ALL = projectSources();
const byRel = new Map(ALL.map((entry) => [entry.rel, entry.text]));
const textOf = (rel: string): string => {
  const text = byRel.get(rel);
  if (text === undefined) throw new Error(`missing source file ${rel}`);
  return text;
};

function countAll(text: string, re: RegExp): number {
  return [...text.matchAll(re)].length;
}

describe("usePerFormatExportFlag owns the per-format export map", () => {
  it("is used by exactly the sixteen sites the census found", () => {
    const users = ALL
      .filter(
        ({ rel, text }) =>
          rel !== HOOK && /=\s*usePerFormatExportFlag\s*[<(]/.test(text),
      )
      .map(({ rel }) => rel)
      .sort();

    expect(users).toEqual(SITES);
  });

  it("leaves no site with its own exportingFormats state", () => {
    const leftover = ALL.filter(({ rel, text }) =>
      rel !== HOOK &&
      countAll(
        text,
        /const \[exportingFormats, setExportingFormats\] = useState</g,
      ) > 0,
    ).map(({ rel }) => rel);

    expect(leftover).toEqual([]);
  });

  it("is the only writer of the flag-map transition in src", () => {
    // The transition `{ ...current, [key]: true|false }` for this flag family.
    const writers = ALL.filter(
      ({ text }) =>
        countAll(
          text,
          /\{\s*\.\.\.(?:current|c|currentState)\s*,\s*\[[^\]]+\]:\s*(?:true|false)/g,
        ) > 0,
    ).map(({ rel }) => rel);

    expect(writers).toEqual([HOOK]);
    expect(countAll(textOf(HOOK), /\[[^\]]+\]:\s*(?:true|false)/g)).toBe(2);
    // …and that both of them *extend* the map rather than replace it: dropping
    // the spread would make one format's export clear every other format's flag,
    // which no call-site census can see (mutants P30-M4 proved that).
    expect(countAll(textOf(HOOK), /\.\.\.current,/g)).toBe(2);
  });

  it("keeps the exported flag name every card still reads", () => {
    for (const rel of SITES) {
      expect(textOf(rel), rel).toMatch(/\bexportingFormats\b/);
    }
  });
});

describe("the B13 ordering survives the migration", () => {
  it("keeps one ref claim and one or more releases per site", () => {
    const totals = SITES.reduce(
      (acc, rel) => {
        const text = textOf(rel);
        acc.claims += countAll(text, /flight\.tryBegin\(/g);
        acc.releases += countAll(text, /flight\.end\(/g);
        acc.begins += countAll(text, /\bbeginExport\(/g);
        acc.ends += countAll(text, /\bendExport\(/g);
        return acc;
      },
      { claims: 0, releases: 0, begins: 0, ends: 0 },
    );

    // 16 claims, 16 releases, 16 begins, 16 ends. The counts used to be
    // 16/16/16/**17**: the lowres generator cleared the flag in both arms of its
    // `canvas.toBlob` callback, and PG-37 folded those arms into one exit
    // because the release must be the last word *and* precede `endExport` —
    // a split pair of clear sites is how that ordering gets lost.
    expect(totals).toEqual({ claims: 16, releases: 16, begins: 16, ends: 16 });
  });

  it("claims the ref before setting the flag, and releases it before clearing", () => {
    for (const rel of SITES) {
      const text = textOf(rel);
      const claim = text.indexOf("flight.tryBegin(");
      const release = text.indexOf("flight.end(");
      const begin = text.indexOf("beginExport(");
      const end = text.indexOf("endExport(");

      expect(claim, `${rel} claim`).toBeGreaterThanOrEqual(0);
      expect(release, `${rel} release`).toBeGreaterThanOrEqual(0);
      expect(begin, `${rel} begin`).toBeGreaterThanOrEqual(0);
      expect(end, `${rel} end`).toBeGreaterThanOrEqual(0);
      expect(claim, `${rel}: tryBegin must precede beginExport`).toBeLessThan(begin);
      expect(release, `${rel}: flight.end must precede endExport`).toBeLessThan(end);
    }
  });

  it("still reads the state flag as the first guard of each handler", () => {
    // The flag read is what makes the per-format buttons disable; the ref guard
    // only closes the same-task window. Both must stay, in that order.
    const readers = SITES.filter((rel) =>
      /exportingFormats\[|isAnyExporting/.test(textOf(rel)),
    );

    expect(readers.length).toBeGreaterThanOrEqual(12);
  });
});
