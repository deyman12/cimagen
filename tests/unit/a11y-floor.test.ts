import { readFileSync, readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";

import { describe, expect, it } from "vitest";

import {
  announce,
  getSnapshot,
  retireIfCurrent,
  subscribe,
} from "../../src/shared/lib/liveAnnouncer.js";

/**
 * D1: the accessibility floor is global CSS plus one app-shell live region.
 * The store half runs for real (it is a plain module — no renderer needed);
 * the presence half is a source census in the style of the B12 spec, because
 * what a mechanical edit can silently break is *ownership* (a funnel dropping
 * its announce, a site dropping its hook line, a stylesheet losing a block).
 * The rendered behaviour is the browser suite's job — tests/tools/a11y-floor.spec.ts.
 */

/* ------------------------------------------------------------- the store */

describe("the live-announcer store", () => {
  it("starts empty — the shell region mounts with no text", () => {
    expect(getSnapshot()).toBe("");
  });

  it("publishes every message to subscribers and keeps the last one", () => {
    const seen: string[] = [];
    const unsubscribe = subscribe(() => seen.push(getSnapshot()));

    announce("Exporting...");
    announce("Download started: a.png");
    unsubscribe();

    expect(seen).toEqual(["Exporting...", "Download started: a.png"]);
    expect(getSnapshot()).toBe("Download started: a.png");
  });

  it("alters an identical consecutive message so the region really mutates", () => {
    announce("Processing...");
    const once = getSnapshot();
    expect(once).toBe("Processing...");

    // Same text again: a live region ignores an unchanged string, so the
    // store must alternate a zero-width suffix to force a mutation.
    announce("Processing...");
    expect(getSnapshot()).toBe("Processing...\u200B");
    expect(getSnapshot()).not.toBe(once);

    announce("Processing...");
    expect(getSnapshot()).toBe("Processing...");

    // A distinct message resets the alternation, then repeats its own way.
    announce("Other message");
    expect(getSnapshot()).toBe("Other message");
    announce("Other message");
    expect(getSnapshot()).toBe("Other message\u200B");
  });

  it("returns a stable snapshot when nothing was announced", () => {
    const first = getSnapshot();
    expect(getSnapshot()).toBe(first);
  });

  it("stops notifying unsubscribed listeners", () => {
    let calls = 0;
    const unsubscribe = subscribe(() => {
      calls += 1;
    });

    announce("while subscribed");
    unsubscribe();
    announce("after unsubscribe");

    expect(calls).toBe(1);
  });
});

/**
 * PG-37: a start sentence is a promise, and one its own owner broke must not
 * stay in the region — a screen-reader user left on `Exporting...` after a
 * failed encode is waiting for a file that will never arrive. Withdrawal is a
 * **store** capability because the zero-width repeat above is the store's
 * private encoding: a caller comparing "is this still current?" itself would
 * have to re-implement the suffix rule, and would get it wrong from the second
 * repetition onward.
 */
describe("retireIfCurrent — a sentence is withdrawn only while it is current", () => {
  it("silences the region when nothing has spoken since", () => {
    announce("Exporting...");
    expect(retireIfCurrent("Exporting...")).toBe(true);
    expect(getSnapshot()).toBe("");
  });

  it("leaves a later sentence alone — the success path is inert", () => {
    announce("Exporting...");
    announce("Download started: a.png");
    expect(retireIfCurrent("Exporting...")).toBe(false);
    expect(getSnapshot()).toBe("Download started: a.png");
  });

  it("sees through its own zero-width repeat", () => {
    announce("Retired twice");
    announce("Retired twice");
    expect(getSnapshot()).toBe("Retired twice" + String.fromCharCode(0x200b));
    expect(retireIfCurrent("Retired twice")).toBe(true);
    expect(getSnapshot()).toBe("");
  });

  it("does not mute the sentence for the next operation", () => {
    announce("Again");
    expect(retireIfCurrent("Again")).toBe(true);
    // Re-announced after a retire: a fresh message, so the alternation resets
    // rather than carrying a suffix the region no longer holds.
    announce("Again");
    expect(getSnapshot()).toBe("Again");
  });

  it("notifies nobody when it withdraws nothing", () => {
    announce("Keep me");
    const seen: string[] = [];
    const unsubscribe = subscribe(() => seen.push(getSnapshot()));
    expect(retireIfCurrent("A sentence the region never said")).toBe(false);
    unsubscribe();
    expect(seen).toEqual([]);
    expect(getSnapshot()).toBe("Keep me");
  });
});

/* ------------------------------------------------------ source census */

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

/**
 * The 42 measured busy-overlay sites and the gate each overlay reads.
 *
 * `reports/88` changed this list twice, in opposite directions, and both edits
 * are the point rather than bookkeeping:
 *
 * - `metadata-viewer` and `svg-converter` **joined**. Both painted a processing
 *   spinner (`animate-spin`) that no live region ever described; the census that
 *   opened IN-08 counted them by their imports and could not say what the user
 *   heard.
 * - `pdf-converter` **left**. Its `isProcessing` is set only by `handleExport`,
 *   so this line was never a preview announcement — it was the export verb
 *   spoken from the wrong component. Now that the export goes through
 *   `useExportSingleFlight`, keeping it reports one stage twice, and two
 *   `announce()` calls in the same task leave the region showing only the last:
 *   measured at `/pdf-converter`, `Exporting...` was never seen at all.
 *   `tests/tools/announce-coverage.spec.ts` holds that assertion.
 */
const SITES: Array<[string, string]> = [
  ["src/features/advanced-cropper/components/ImagePreviewCard.tsx", "isProcessing"],
  ["src/features/background-remover/components/BeforeAfterPreview.tsx", "isJobRunning"],
  ["src/features/blackpink-creator/components/BlackpinkPreviewCard.tsx", "isRendering"],
  ["src/features/bluearchive-logo/components/BlueArchiveLogoPreviewCard.tsx", "isRendering"],
  ["src/features/color-palette-extractor/components/PalettePreviewCard.tsx", "isProcessing"],
  ["src/features/duotone-creator/components/DuotonePreviewCard.tsx", "isRendering"],
  ["src/features/face-blur/components/FaceBlurPreviewCard.tsx", "isBusy"],
  ["src/features/html-to-image/components/HtmlPreviewCard.tsx", "isRendering"],
  [
    "src/features/image-adjust/components/AdjustPreviewCard.tsx",
    "isAdjusting",
  ],
  ["src/features/image-to-ansi-art/components/AnsiPreviewCard.tsx", "isProcessing"],
  ["src/features/image-to-ascii/components/AsciiPreviewCard.tsx", "isProcessing"],
  ["src/features/image-to-emoji-mosaic/components/EmojiMosaicPreviewCard.tsx", "isProcessing"],
  ["src/features/image-to-line-art/components/LineArtPreviewCard.tsx", "isProcessing"],
  ["src/features/image-to-pixel/components/PixelPreviewCard.tsx", "isProcessing"],
  ["src/features/image-upscaler/components/UpscalerPreviewCard.tsx", "isBusy"],
  ["src/features/lowres-generator/components/LowResPreviewCard.tsx", "isProcessing"],
  ["src/features/meme-generator/components/MemeCanvas.tsx", "isRendering"],
  [
    "src/features/metadata-viewer/components/MetadataPreviewCard.tsx",
    "isExtracting",
  ],
  [
    "src/features/ocr-reader/components/OcrTextEditorPane.tsx",
    "isProcessing",
  ],
  ["src/features/paperwriter-creator/components/PaperWriterPreviewCard.tsx", "isRendering"],
  ["src/features/phlogo-creator/components/PhLogoPreviewCard.tsx", "isRendering"],
  ["src/features/pokemon-card-creator/components/PokemonCardPreviewCard.tsx", "isRendering"],
  ["src/features/statistic-frame-creator/components/StatisticFramePreviewCard.tsx", "isRendering"],
  ["src/features/svg-converter/components/SvgPreviewCard.tsx", "isProcessing"],
  ["src/features/thumbnail-creator/components/ThumbnailPreviewCard.tsx", "isRendering"],
  ["src/features/wasted-creator/components/WastedPreviewCard.tsx", "isRendering"],
  ["src/features/watermark-tool/components/WatermarkPreviewArea.tsx", "isRendering"],
  ["src/features/collage-maker/components/CollagePreviewCard.tsx", "isRendering"],
  ["src/features/image-splitter/components/SplitterPreviewCard.tsx", "isRendering"],
  ["src/features/qr-code-studio/components/QrStudioCard.tsx", "isBusy"],
  ["src/features/redact-brush/components/RedactPreviewCard.tsx", "isRendering"],
  ["src/features/pdf-to-image/components/PdfToImagePreviewCard.tsx", "isLoading"],
  ["src/features/heic-to-jpg/components/HeicPreviewCard.tsx", "isDecoding"],
  ["src/features/gif-maker/components/GifPreviewCard.tsx", "isRendering"],
  ["src/features/video-frame-extractor/components/VideoPreviewCard.tsx", "isCapturing"],
  ["src/features/image-diff-checker/components/ImageDiffPreviewCard.tsx", "isComparing"],
  ["src/features/screenshot-beautifier/components/ScreenshotBeautifierPreviewCard.tsx", "isRendering"],
  ["src/features/before-after-combiner/components/BeforeAfterPreviewCard.tsx", "isRendering"],
  ["src/features/passport-photo-maker/components/PassportPhotoPreviewCard.tsx", "isProcessing"],
  ["src/features/background-blur/components/BackgroundBlurPreviewCard.tsx", "isProcessing"],
  ["src/features/color-splash/components/ColorSplashPreviewCard.tsx", "isRendering"],
  ["src/features/photo-filters/components/PhotoFiltersPreviewCard.tsx", "isRendering"],
];

/**
 * A call site — the definition line has no arguments and cannot match. Built
 * fresh per use: a shared `/g` regex carries `lastIndex` between `.test()` and
 * `matchAll()`, which can silently skip matches.
 */
function callSites(text: string): RegExpMatchArray[] {
  return [
    ...text.matchAll(
      /useAnnounceStatus\(\s*([A-Za-z_$][\w$]*)\s*,\s*"([^"]*)"\s*\)/g,
    ),
  ];
}

describe("index.css carries the floor's two blocks", () => {
  const CSS = readFileSync(join(ROOT, "src", "index.css"), "utf8").replace(
    /\r\n/g,
    "\n",
  );

  it("has the keyboard focus ring, unlayered and token-coloured", () => {
    expect(CSS).toMatch(
      /:focus-visible \{\s*outline: 2px solid var\(--color-primary-500\);\s*outline-offset: 2px;\s*\}/,
    );
  });

  it("has the reduced-motion block with all four declarations", () => {
    const start = CSS.indexOf("@media (prefers-reduced-motion: reduce)");
    expect(start, "reduced-motion media query").toBeGreaterThanOrEqual(0);
    const end = CSS.indexOf("\n}", start);
    expect(end, "reduced-motion block is closed at top level").toBeGreaterThan(start);
    const block = CSS.slice(start, end);

    expect(block).toContain("animation-duration: 0.01ms !important;");
    expect(block).toContain("animation-iteration-count: 1 !important;");
    expect(block).toContain("transition-duration: 0.01ms !important;");
    expect(block).toContain("scroll-behavior: auto !important;");
  });

  it("gates the theme-transition fade on reduced-motion: no-preference", () => {
    // Same cascade layer + `!important` as the floor: `.theme-transition *` is
    // more specific than `*`, so if this rule is not gated the theme fade
    // outranks the floor and animates under reduce.
    const gate = CSS.indexOf("@media (prefers-reduced-motion: no-preference)");
    const rule = CSS.indexOf(".theme-transition,");
    expect(gate, "no-preference media query").toBeGreaterThanOrEqual(0);
    expect(rule, ".theme-transition rule follows the gate").toBeGreaterThan(gate);
    expect(CSS.indexOf("\n}", gate)).toBeGreaterThan(rule);
  });
});

describe("the two export funnels announce", () => {
  it("announces export start exactly once, after the single-flight claim", () => {
    const file = "src/shared/hooks/useExportSingleFlight.ts";
    const text = textOf(file);

    expect(countAll(text, /\bannounce\(/g)).toBe(1);
    const claim = text.indexOf("inFlight.current.add(key)");
    const ann = text.indexOf('announce("Exporting...")');
    const ret = text.indexOf("return true;");
    expect(claim, "the claim exists").toBeGreaterThanOrEqual(0);
    expect(ann, "the announce is between claim and success").toBeGreaterThan(claim);
    expect(ann).toBeLessThan(ret);
  });

  it("announces the download by filename inside downloadBlob only", () => {
    const file = "src/shared/lib/exportImage.ts";
    const text = textOf(file);

    expect(countAll(text, /\bannounce\(/g)).toBe(1);
    const blob = text.indexOf("export function downloadBlob");
    const next = text.indexOf("export async function downloadCanvas");
    const ann = text.indexOf("announce(`Download started: ${filename}`)");
    expect(ann, "the announce sits inside downloadBlob").toBeGreaterThan(blob);
    expect(ann).toBeLessThan(next);
  });
});

describe("the shell exposes exactly one polite live region", () => {
  it("StatusAnnouncer renders role=status aria-live=polite off the store", () => {
    const text = textOf("src/shared/ui/StatusAnnouncer.tsx");
    expect(text).toMatch(/role="status"/);
    expect(text).toMatch(/aria-live="polite"/);
    expect(text).toMatch(/useSyncExternalStore\(subscribe, getSnapshot\)/);
    expect(text).toMatch(/className="sr-only"/);
  });

  it("App mounts it once, in the shell", () => {
    const text = textOf("src/app/App.tsx");
    expect(countAll(text, /<StatusAnnouncer \/>/g)).toBe(1);
  });
});

describe("every busy-overlay site announces Processing...", () => {
  it("is called by exactly the 42 measured sites", () => {
    const users = ALL.filter(
      ({ rel, text }) =>
        rel !== "src/shared/hooks/useAnnounceStatus.ts" &&
        callSites(text).length > 0,
    )
      .map(({ rel }) => rel)
      .sort();

    expect(users).toEqual(SITES.map(([file]) => file).sort());
  });

  it("passes its own overlay gate and the app's Processing... string", () => {
    for (const [file, gate] of SITES) {
      const text = textOf(file);
      expect(text, `${file} announces on ${gate}`).toMatch(
        new RegExp(
          `useAnnounceStatus\\(${gate}, "Processing\\.\\.\\."\\);`,
        ),
      );
      // The gate must be a real busy flag, not a literal invented for the
      // call: the overlay conditional reads the same identifier in the file.
      expect(
        countAll(text, new RegExp(`\\b${gate}\\b`, "g")),
        `${file} reads ${gate} beyond the call`,
      ).toBeGreaterThanOrEqual(2);
    }
  });

  it("never announces anything but Processing... from a preview site", () => {
    const messages = ALL.flatMap(({ text }) =>
      callSites(text).map((m) => m[2]),
    );
    expect(messages.length).toBe(42);
    expect(new Set(messages)).toEqual(new Set(["Processing..."]));
  });

  /**
   * PG-23 moved this pin. It used to read the whole hook as one line
   * (`if (active) announce(message);`), so the shape and the claim were the same
   * text — the claim being that an idle mount says nothing. That claim still
   * holds and still needs pinning; what changed is that the hook now owns the
   * falling edge too, which one regex could only preserve by deleting the new
   * half. Split into the two facts the arm guards: the start sits inside an
   * `active` branch, and a fall with no open episode returns before either
   * sentence is spoken.
   */
  it("is edge-triggered on active, so an idle mount stays silent", () => {
    const text = textOf("src/shared/hooks/useAnnounceStatus.ts");
    expect(text).toMatch(/if \(active\) \{[\s\S]*?announce\(message\);/);
    expect(text).toMatch(/if \(!started\.current\) return;/);
    expect(text).toMatch(/\[active, message, doneMessage\]/);
  });
});
