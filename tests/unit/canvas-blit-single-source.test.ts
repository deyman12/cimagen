import { readFileSync, readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  drawCanvasSurface,
  fitCanvasToMaxDimension,
} from "../../src/shared/lib/canvasUtils.js";

/**
 * IN-03 item 3 — the whole-image canvas families have been measured, and the
 * half that was textually identical has one owner.
 *
 * The row reopened when EX-02 made image-resizer the third multi-file intake,
 * and it pointed at "16 named whole-image resamplers" as the work item a queue
 * abstraction would inherit. Measuring the tree by **code shape** rather than by
 * helper name found both a bigger family and a smaller foldable part of it:
 * **9** features defined the same identity blit under the same name, and **4
 * more** ship the same five statements inline where no name grep could see them.
 * Only the 9 were behaviour-identical; the 4 differ in their null-canvas guard,
 * which is the one line that decides whether a missing preview canvas shows the
 * user an error banner or nothing at all. So the fold took the 9, the census
 * pins the rest, and the queue hook itself stays deferred at one per-item-status
 * consumer (§32 needs a second real user).
 *
 * House rules inherited from `filename-single-source.test.ts`: walk `src` by
 * shape, pin the counts, name every exemption with its structural reason, and
 * show the detector working on the spellings it exists to refuse.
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

const SRC = sourceFiles(join(ROOT, "src"));
const rel = (abs: string): string => relative(ROOT, abs).split(sep).join("/");
const read = (abs: string): string => readFileSync(abs, "utf8");

/* ------------------------------------------------------------- normalisation */

/**
 * The comparison form. Four re-spellings of one statement sequence are not four
 * behaviours, so the census compares text the way a reviewer reads it: comments
 * gone, the private `ctx2d(x)` one-liner inlined to what it is, `ctx` and
 * `context` the same name, a braced one-statement `if` the same as an unbraced
 * one, and whitespace collapsed. Everything that survives this is a real
 * difference in what the code does.
 */
function canon(text: string): string {
  let t = text.replace(/\/\*[\s\S]*?\*\//g, " ");
  t = t
    .split("\n")
    .map((line) => {
      const i = line.indexOf("//");
      if (i < 0) return line;
      const before = line.slice(0, i);
      for (const quote of ['"', "'", "`"]) {
        if ((before.match(new RegExp(quote, "g")) ?? []).length % 2 === 1) {
          return line;
        }
      }
      return before;
    })
    .join("\n");
  t = t.replace(/\bctx2d\(\s*([A-Za-z_$][\w.]*)\s*\)/g, '$1.getContext("2d")!');
  t = t.replace(/\bctx\b/g, "context");
  t = t.replace(/\bif\s*\(([^()]*)\)\s*\{\s*return;\s*\}/g, "if ($1) return;");
  return t.replace(/\s+/g, " ").trim();
}

const canonOf = (file: string): string => canon(read(file));

/* ------------------------------------------------------------------ shapes */

/**
 * The identity blit: size `X` from `Y`, then clear `X` and draw `Y` at the origin
 * with no scaling. Back-references on both operands make the finding
 * *whole-surface 1:1*, so a scaled draw, a crop, or a blit of a different source
 * than it sized from cannot match. Both optional limbs are optional for a
 * measured reason: the redundant `clearRect` (the owner keeps it, `applyBlur`
 * has no room for it because a `context.filter` sits between), and the context
 * acquisition — which is why the acquisition is *not* how members are sorted
 * into contracts. Half of them take the context before the resize, outside this
 * window, and half after it, inside.
 */
const BLIT_SHAPE =
  /(\w+)\.width\s*=\s*(\w+)\.width;\s*\1\.height\s*=\s*\2\.height;\s*(?:const\s+\w+\s*=\s*\1\.getContext\(\s*"2d"\s*\)(?:!;|;\s*if\s*\(\s*!\w+\s*\)\s*return;)\s*)?(?:\w+\.clearRect\(0,\s*0,\s*\1\.width,\s*\1\.height\);\s*)?(\w+)\.drawImage\(\s*\2,\s*0\s*,\s*0\s*\)/g;

/** A blit whose context is *checked* after the resize: lowres, paperwriter. */
const BLIT_TOL_AFTER =
  /(\w+)\.width\s*=\s*(\w+)\.width;\s*\1\.height\s*=\s*\2\.height;\s*const\s+(\w+)\s*=\s*\1\.getContext\(\s*"2d"\s*\);\s*if\s*\(\s*!\3\s*\)\s*return;/g;

/** A blit whose context is *checked* before the resize: bluearchive, pokemon. */
const BLIT_TOL_BEFORE =
  /const\s+(\w+)\s*=\s*(\w+)\.getContext\(\s*"2d"\s*\);\s*if\s*\(\s*!\1\s*\)\s*return;\s*\2\.width\s*=\s*(\w+)\.width;\s*\2\.height\s*=\s*\3\.height;/g;

/**
 * The whole tolerant half, in either order. Deliberately narrower than "a file
 * that checks its context": `AppIconPreviewCard` and `PdfThumbnailCanvas` both
 * null-check a context and are *not* family members, because they size from a
 * number rather than from another canvas. Requiring the resize to sit against
 * the check is what keeps the census a census of this family.
 */
const tolerantBlit = (canonical: string): boolean =>
  canonical.match(BLIT_TOL_AFTER) !== null ||
  canonical.match(BLIT_TOL_BEFORE) !== null;

/** An aspect-fit resample: `getAspectFitScale` then one scaled draw of the source. */
const FIT_SHAPE =
  /getAspectFitScale\(\s*([\w.]+)\.width,\s*\1\.height,\s*(\w+),\s*\2(?:,\s*)?\);[\s\S]{0,340}?\1,\s*0,\s*0,/g;

/** The two lines that decide the resample's filter, and therefore its pixels. */
const SMOOTHING_HIGH =
  /imageSmoothingEnabled\s*=\s*true;\s*\w+\.imageSmoothingQuality\s*=\s*"high";/;

/** A member whose source operand the file declares an image, not a canvas. */
const imageSourced = (canonical: string, source: string): boolean =>
  new RegExp(`\\b${source}\\s*[:=][^;]{0,24}(?:HTMLImageElement|new Image\\(\\))`).test(
    canonical,
  );

function authorsBy(
  matcher: RegExp,
  filter: (file: string, match: string) => boolean = () => true,
): string[] {
  const hits = new Set<string>();
  for (const file of SRC) {
    const text = canonOf(file);
    for (const match of text.match(matcher) ?? []) {
      if (filter(file, match)) hits.add(rel(file));
    }
  }
  return [...hits].sort();
}

const OWNER = "src/shared/lib/canvasUtils.ts";
const ownerPath = join(ROOT, OWNER);
const ownerText = read(ownerPath);

/**
 * The owner's canonical statement sequence, extracted rather than retyped — so
 * the equality arms compare the owner as it *is*, not as this file remembers it.
 */
function ownerBody(functionName: string, slice: RegExp): string {
  const start = ownerText.indexOf(`export function ${functionName}(`);
  expect(start, `${functionName} is defined in the owner`).toBeGreaterThan(-1);
  const match = canon(ownerText.slice(start)).match(slice);
  expect(match, `${functionName} detector sees the owner's own body`).not.toBeNull();
  return (match as RegExpMatchArray)[0];
}

/** Guard, context acquisition, resize, clear, draw — the whole contract. */
const OWNER_BLIT = ownerBody(
  "drawCanvasSurface",
  /if \(!target \|\| !source\) return;[\s\S]{0,220}?drawImage\(source, 0, 0\);/,
);

/** The same for the fit: short-circuit, scale, size, smoothing, scaled draw. */
const OWNER_FIT = ownerBody(
  "fitCanvasToMaxDimension",
  /if \( !maxDimension \|\|[\s\S]{0,700}?return canvas;/,
);

/**
 * The owner's blit spelled with another member's operand names. Comparing
 * contracts *through a rename* rather than through the literal text is what makes
 * "the identical half has one owner" survive a copy that re-spells `target` as
 * `surface`: a pasted-back duplicate carries the guard and the asserted context
 * too, and it references its own file's parameter names while doing so, so this
 * is the form that catches it. (The operand names are the only freedom a copy
 * has — `ctx`/`context`, brace style and comments are already normalised away.)
 */
function ownerBlitFor(target: string, source: string): string {
  return OWNER_BLIT.replaceAll(/\btarget\b/g, target).replaceAll(/\bsource\b/g, source);
}

/** The owner's contract, hand-written anywhere in this file under any operands? */
function handWritesOwnerBlit(canonical: string): boolean {
  return [...canonical.matchAll(BLIT_SHAPE)].some(
    (match) =>
      match[1] !== undefined &&
      match[2] !== undefined &&
      canonical.includes(ownerBlitFor(match[1], match[2])),
  );
}

/* ------------------------------------------------ the frozen pre-fold copies */

/**
 * The nine bodies that were in the tree until this fold, copied verbatim (file,
 * then the text between the function's braces). They are the fold's evidence:
 * arm "the nine copies were this owner" runs each through the same normaliser
 * and compares it against the owner, so the identity claim is an executed
 * equality rather than a sentence in a comment.
 */
const PRE_FOLD_BLITS: Array<[string, string]> = [
  [
    "advanced-cropper/lib/cropHelpers.ts",
    `
  if (!target || !source) return;

  // NOTE: original assumed a 2D context is always available (would throw a
  // TypeError otherwise); \`!\` keeps that behavior identical.
  const context = target.getContext("2d")!;
  target.width = source.width;
  target.height = source.height;
  context.clearRect(0, 0, target.width, target.height);
  context.drawImage(source, 0, 0);
`,
  ],
  [
    "background-remover/lib/backgroundRemovalHelpers.ts",
    `
  if (!target || !source) return;

  // NOTE: \`!\` — a null 2D context would already have thrown a TypeError in the
  // original JS; keeping the non-null assertion preserves that behavior.
  const context = target.getContext("2d")!;
  target.width = source.width;
  target.height = source.height;
  context.clearRect(0, 0, target.width, target.height);
  context.drawImage(source, 0, 0);
`,
  ],
  [
    "html-to-image/lib/htmlHelpers.ts",
    `
  if (!target || !source) return;

  // NOTE (latent bug, behavior freeze): the original threw a TypeError when
  // the 2d context was unavailable (null \`context!\` preserves that outcome).
  const context = target.getContext("2d")!;
  target.width = source.width;
  target.height = source.height;
  context.clearRect(0, 0, target.width, target.height);
  context.drawImage(source, 0, 0);
`,
  ],
  [
    "image-to-line-art/lib/lineArtHelpers.ts",
    `
  if (!target || !source) {
    return;
  }

  // \`!\` preserves the original TypeError on a null 2D context (behavior frozen).
  const context = target.getContext("2d")!;
  target.width = source.width;
  target.height = source.height;
  context.clearRect(0, 0, target.width, target.height);
  context.drawImage(source, 0, 0);
`,
  ],
  [
    "image-to-pixel/lib/pixelHelpers.ts",
    `
  if (!target || !source) {
    return;
  }

  const ctx = target.getContext("2d")!; // NOTE: throws on null ctx like pre-migration
  target.width = source.width;
  target.height = source.height;
  ctx.clearRect(0, 0, target.width, target.height);
  ctx.drawImage(source, 0, 0);
`,
  ],
  [
    "image-upscaler/lib/imageUpscalerHelpers.ts",
    `
  if (!target || !source) return;

  // NOTE: original JS assumed a 2D context is always available; a null context
  // would throw at runtime either way, so the non-null assertion preserves behavior.
  const context = target.getContext("2d")!;
  target.width = source.width;
  target.height = source.height;
  context.clearRect(0, 0, target.width, target.height);
  context.drawImage(source, 0, 0);
`,
  ],
  [
    "meme-generator/lib/editorHelpers.ts",
    `
  if (!target || !source) return;

  // NOTE (behavior freeze): a 2D context is always available for a real canvas;
  // the original assumed non-null.
  const context = target.getContext("2d")!;
  target.width = source.width;
  target.height = source.height;
  context.clearRect(0, 0, target.width, target.height);
  context.drawImage(source, 0, 0);
`,
  ],
  [
    "watermark-tool/lib/editorLayerUtils.ts",
    `
  if (!target || !source) return;

  // NOTE (behavior freeze): a 2D context is always available for a real canvas.
  const context = target.getContext("2d")!;
  target.width = source.width;
  target.height = source.height;
  context.clearRect(0, 0, target.width, target.height);
  context.drawImage(source, 0, 0);
`,
  ],
  [
    "face-blur/lib/faceBlurHelpers.ts",
    `
  if (!target || !source) return;

  const context = ctx2d(target);
  target.width = source.width;
  target.height = source.height;
  context.clearRect(0, 0, target.width, target.height);
  context.drawImage(source, 0, 0);
`,
  ],
];

/**
 * The two aspect-fit copies (`face-blur` via the private `ctx2d` one-liner,
 * `image-upscaler` via the assertion). They are the row's own example — "bodies
 * identical but for `ctx2d` vs `getContext("2d")!`" — and inlining the former
 * is what makes "identical" checkable instead of arguable.
 */
const PRE_FOLD_FITS: Array<[string, string]> = [
  [
    "face-blur/lib/faceBlurHelpers.ts",
    `
  if (
    !maxDimension ||
    Math.max(sourceCanvas.width, sourceCanvas.height) <= maxDimension
  ) {
    return sourceCanvas;
  }

  const scale = getAspectFitScale(
    sourceCanvas.width,
    sourceCanvas.height,
    maxDimension,
    maxDimension,
  );
  const canvas = createCanvas(
    Math.max(1, Math.round(sourceCanvas.width * scale)),
    Math.max(1, Math.round(sourceCanvas.height * scale)),
  );
  const context = ctx2d(canvas);
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  context.drawImage(sourceCanvas, 0, 0, canvas.width, canvas.height);
  return canvas;
`,
  ],
  [
    "image-upscaler/lib/imageUpscalerHelpers.ts",
    `
  if (
    !maxDimension ||
    Math.max(sourceCanvas.width, sourceCanvas.height) <= maxDimension
  ) {
    return sourceCanvas;
  }

  const scale = getAspectFitScale(
    sourceCanvas.width,
    sourceCanvas.height,
    maxDimension,
    maxDimension,
  );
  const canvas = createCanvas(
    Math.max(1, Math.round(sourceCanvas.width * scale)),
    Math.max(1, Math.round(sourceCanvas.height * scale)),
  );
  const context = canvas.getContext("2d")!;
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  context.drawImage(sourceCanvas, 0, 0, canvas.width, canvas.height);
  return canvas;
`,
  ],
];

/* ------------------------------------------------- the blits that stayed put */

/**
 * The four members the fold refused, copied verbatim from the tree as it stands
 * after it. Two take the context before the resize and two after, which is why
 * the tolerant detector is a pair rather than one regex — and why a single
 * "files that null-check a context" grep would have swept in two components that
 * are not in this family at all (see the non-vacuity arm).
 */
const TOLERANT_BLITS: Array<[string, string]> = [
  [
    "bluearchive-logo/hooks/useBlueArchiveLogo.ts",
    `
  if (!target || !source) { return; }
  const context = target.getContext("2d");
  if (!context) { return; }
  target.width = source.width;
  target.height = source.height;
  context.clearRect(0, 0, target.width, target.height);
  context.drawImage(source, 0, 0);
`,
  ],
  [
    "pokemon-card-creator/hooks/usePokemonCardCreator.ts",
    `
  if (!target) return;
  const ctx = target.getContext("2d");
  if (!ctx) return;
  target.width = canvas.width;
  target.height = canvas.height;
  ctx.clearRect(0, 0, target.width, target.height);
  ctx.drawImage(canvas, 0, 0);
`,
  ],
  [
    "lowres-generator/hooks/useLowResPreview.ts",
    `
  if (!surface || !source) { return; }
  surface.width = source.width;
  surface.height = source.height;
  const context = surface.getContext("2d");
  if (!context) { return; }
  context.clearRect(0, 0, surface.width, surface.height);
  context.drawImage(source, 0, 0);
`,
  ],
  [
    "paperwriter-creator/components/PaperWriterPreviewCard.tsx",
    `
  if (!node || !page) return;
  const ctx = node.getContext("2d");
  if (!ctx) return;
  node.width = page.width;
  node.height = page.height;
  ctx.clearRect(0, 0, node.width, node.height);
  ctx.drawImage(page, 0, 0);
`,
  ],
];

/**
 * The three members with the owner's `!` contract and none of its guard: two
 * creators that iterate a ref pair, and one pipeline that blits into a canvas it
 * created on the line above.
 */
const UNGUARDED_BLITS: Array<[string, string]> = [
  [
    "blackpink-creator/hooks/useBlackpinkCreator.ts",
    `
  const ctx = target.getContext("2d")!;
  target.width = canvas.width;
  target.height = canvas.height;
  ctx.clearRect(0, 0, target.width, target.height);
  ctx.drawImage(canvas, 0, 0);
`,
  ],
  [
    "lowres-generator/lib/imageDegradation.ts",
    `
  const result = document.createElement("canvas");
  result.width = canvas.width;
  result.height = canvas.height;
  const ctx = result.getContext("2d")!;
  ctx.drawImage(canvas, 0, 0);
`,
  ],
];

/* ------------------------------------------------------------------- census */

describe("whole-image canvas families are measured and the identical half has one owner (IN-03 item 3)", () => {
  it("leaves the owner as the only author of the guarded identity blit", () => {
    // The whole contract this owner serves — guard, asserted context, resize,
    // clear, draw — checked per site under that site's own operand names, so a
    // pasted-back duplicate cannot hide behind a rename.
    const authors = SRC.filter((file) =>
      handWritesOwnerBlit(canonOf(file)),
    ).map(rel);
    expect(authors.sort(), "files hand-writing the owner's blit contract").toEqual([
      OWNER,
    ]);
  });

  it("defines each folded helper exactly once, in the owner", () => {
    for (const name of ["drawCanvasSurface", "fitCanvasToMaxDimension"]) {
      const definers = SRC.filter((file) =>
        new RegExp(`function\\s+${name}\\s*\\(`).test(read(file)),
      ).map(rel);
      expect(definers, `${name} definitions`).toEqual([OWNER]);
    }
    // The pre-fold name the two creator editors used is gone, so the owner's
    // name is not reachable through a second spelling.
    const drawCanvas = SRC.filter((file) =>
      /function\s+drawCanvas\s*\(/.test(read(file)),
    ).map(rel);
    expect(drawCanvas, "drawCanvas re-spellings").toEqual([]);
  });

  it("keeps no feature barrel re-exporting a folded name", () => {
    const barrels = SRC.filter((file) => /\/lib\/index\.ts$/.test(rel(file)));
    const shims = barrels
      .filter((file) =>
        /export\s*\{[^}]*\b(drawCanvasSurface|fitCanvasToMaxDimension|drawCanvas)\b[^}]*\}/s.test(
          read(file),
        ),
      )
      .map(rel);
    expect(
      shims,
      "a barrel that still re-exports the owner keeps a second door open",
    ).toEqual([]);
  });

  /**
   * The fold's safety claim, executed: nine bodies that were in the tree, run
   * through the same normaliser as the owner's, compared for equality. Comment,
   * brace style and the `ctx`/`context`/`ctx2d` spellings are all shown to carry
   * no behaviour, because nothing else survives.
   */
  it("the nine copies were this owner", () => {
    for (const [where, body] of PRE_FOLD_BLITS) {
      expect(canon(body), where).toBe(OWNER_BLIT);
    }
    expect(PRE_FOLD_BLITS).toHaveLength(9);
  });

  it("the two aspect-fit copies were this owner", () => {
    for (const [where, body] of PRE_FOLD_FITS) {
      expect(canon(body), where).toBe(OWNER_FIT);
    }
    expect(PRE_FOLD_FITS).toHaveLength(2);
  });

  /**
   * Exhaustion: no other file in `src` normalises equal to either owner. This is
   * the arm that turns "we folded the identical ones" into a checked statement —
   * a copy re-added under any name, in any brace style, is caught here.
   *
   * The two halves are checked at different strengths, and the difference is the
   * code's, not the test's: the blit's only free names are its two operands (the
   * guard and the context line reference those same parameters), while the fit
   * also binds `scale`, `canvas` and `maxDimension` locally, so a renamed paste
   * of *it* would need a per-file substitution rather than the operand swap
   * {@link ownerBlitFor} does. The literal check still catches anything written
   * the way both copies were written, which is what came back here.
   */
  it("leaves no feature body equal to an owner", () => {
    const equal = SRC.filter(
      (file) =>
        handWritesOwnerBlit(canonOf(file)) || canonOf(file).includes(OWNER_FIT),
    ).map(rel);
    expect(
      equal.sort(),
      "files whose canonical text still contains an owner body",
    ).toEqual([OWNER]);
    // And the fit's identity claim is not resting on a detector that cannot see
    // it: the owner's body contains its own sequence.
    expect(canonOf(join(ROOT, OWNER))).toContain(OWNER_FIT);
  });

  /* ------------------------------------------------------------- consumers */

  it("has every folded feature reaching the owner", () => {
    const importer = (name: string): string[] =>
      SRC.filter((file) =>
        new RegExp(
          `import\\s*\\{[^}]*\\b${name}\\b[^}]*\\}\\s*from\\s*"[^"]*shared\\/lib\\/canvasUtils\\.js"`,
          "s",
        ).test(read(file)),
      )
        .map(rel)
        .sort();

    expect(importer("drawCanvasSurface")).toEqual([
      "src/features/advanced-cropper/hooks/useAdvancedCropper.ts",
      "src/features/background-blur/hooks/useBackgroundBlur.ts",
      "src/features/background-remover/hooks/useBackgroundRemover.ts",
      "src/features/face-blur/hooks/useFaceBlur.ts",
      "src/features/html-to-image/hooks/useHtmlToImage.ts",
      "src/features/image-histogram/components/HistogramChartCard.tsx",
      "src/features/image-to-line-art/hooks/useLineArtPreview.ts",
      "src/features/image-to-pixel/hooks/usePixelPreview.ts",
      "src/features/image-upscaler/hooks/useImageUpscaler.ts",
      "src/features/meme-generator/hooks/useMemeEditor.ts",
      "src/features/passport-photo-maker/hooks/usePassportPhotoMaker.ts",
      "src/features/watermark-tool/hooks/useWatermarkEditor.ts",
    ]);

    expect(importer("fitCanvasToMaxDimension")).toEqual([
      "src/features/face-blur/hooks/useFaceBlur.ts",
      "src/features/face-blur/lib/blurPipeline.ts",
      "src/features/face-blur/lib/detectionPipeline.ts",
      "src/features/image-upscaler/lib/upscalePipeline.ts",
    ]);

    const callSites = (name: string): number =>
      SRC.reduce(
        (total, file) =>
          rel(file) === OWNER
            ? total
            : total + (read(file).match(new RegExp(`${name}\\(`, "g")) ?? []).length,
        0,
      );
    // 18 paint calls across the twelve features (most blit a before/after pair;
    // the histogram chart card blits its rendered chart onto the visible
    // canvas, the passport maker blits its replaced-background result, and
    // the background blur blits its stored segmentation subject),
    // 4 downscale calls (face-blur reaches the fit owner from three
    // modules).
    expect(callSites("drawCanvasSurface"), "blit call sites").toBe(18);
    expect(callSites("fitCanvasToMaxDimension"), "fit call sites").toBe(4);
  });

  /* -------------------------------------------------------------- residuals */

  /**
   * The family that is left, in four classes, each with the line that puts it
   * outside the owner:
   *
   * - **checked context** (4) — `bluearchive-logo`, `lowres-generator`,
   *   `paperwriter-creator`, `pokemon-card-creator`. Their null path returns
   *   quietly; the owner's throws. A third contract, not the folded one.
   * - **no surface guard** (3) — `blackpink`, `phlogo`, `wasted`. They inline the
   *   same statements in a `.forEach` over two refs and guard each ref *inside*
   *   the loop, with no `if (!target || !source) return;` in front of the blit.
   *   For them a null ref is a `TypeError` their own `try/catch` turns into the
   *   feature's error banner; through the owner it would be a silent no-op. That
   *   is a product decision about a visible state, not a spelling.
   * - **image-sourced** (3 sites in 2 files) — `app-icon-generator`,
   *   `pokemon-card-renderer`. They size a canvas from an `HTMLImageElement`,
   *   which is not what this owner takes; the family that owns those is
   *   `sourceToCanvas`, whose context helper throws `Error` where these freeze a
   *   `TypeError`.
   * - **clone into a fresh target** (1) — `lowres-generator`'s `reduceColorDepth`,
   *   which is {@link cloneCanvas}'s shape with the `!` contract.
   */
  it("classifies every blit the detector sees, and names all of them", () => {
    const members: Array<{ file: string; target: string; source: string }> = [];
    for (const file of SRC) {
      for (const match of canonOf(file).matchAll(BLIT_SHAPE)) {
        members.push({ file: rel(file), target: match[1] ?? "", source: match[2] ?? "" });
      }
    }
    expect(
      members.length,
      "whole-surface 1:1 blit sites in src",
    ).toBe(12);

    const groups = {
      ownerContract: new Set<string>(),
      checkedContext: new Set<string>(),
      noSurfaceGuard: new Set<string>(),
      imageSourced: new Set<string>(),
      cloneIntoFreshTarget: new Set<string>(),
    };
    for (const { file: where, target, source } of members) {
      const abs = join(ROOT, where);
      const canonical = canonOf(abs);
      if (where === OWNER) groups.ownerContract.add(where);
      else if (tolerantBlit(canonical)) groups.checkedContext.add(where);
      else if (imageSourced(canonical, source)) groups.imageSourced.add(where);
      else if (canonical.includes(`const ${target} = document.createElement(`)) {
        groups.cloneIntoFreshTarget.add(where);
      } else groups.noSurfaceGuard.add(where);
    }
    const sorted = (set: Set<string>): string[] => [...set].sort();

    expect(sorted(groups.ownerContract)).toEqual([OWNER]);
    expect(sorted(groups.checkedContext)).toEqual([
      "src/features/bluearchive-logo/hooks/useBlueArchiveLogo.ts",
      "src/features/lowres-generator/hooks/useLowResPreview.ts",
      "src/features/paperwriter-creator/components/PaperWriterPreviewCard.tsx",
      "src/features/pokemon-card-creator/hooks/usePokemonCardCreator.ts",
    ]);
    expect(sorted(groups.noSurfaceGuard)).toEqual([
      "src/features/blackpink-creator/hooks/useBlackpinkCreator.ts",
      "src/features/phlogo-creator/hooks/usePhLogoCreator.ts",
      "src/features/wasted-creator/hooks/useWastedCreator.ts",
    ]);
    expect(sorted(groups.imageSourced)).toEqual([
      "src/features/app-icon-generator/hooks/useAppIconGenerator.ts",
      "src/features/pokemon-card-creator/lib/pokemonCardRenderer.ts",
    ]);
    expect(sorted(groups.cloneIntoFreshTarget)).toEqual([
      "src/features/lowres-generator/lib/imageDegradation.ts",
    ]);

    // Nothing is both: the classes are a partition, not six overlapping lists.
    const all = Object.values(groups).flatMap((set) => [...set]);
    expect(new Set(all).size, "no file in two classes").toBe(all.length);
    expect(all.length, "every file the census sees is classified").toBe(
      new Set(members.map((m) => m.file)).size,
    );
    // And no residual is secretly the owner's contract under its own names.
    for (const where of all.filter((file) => file !== OWNER)) {
      expect(
        handWritesOwnerBlit(canonOf(join(ROOT, where))),
        `${where} is not the owner's contract`,
      ).toBe(false);
    }
  });

  /**
   * The two tolerant sites kept a private helper with the owner's exact name
   * until this fold gave that name to an exported shared function. They are now
   * named for what they do differently, so a grep for the owner finds one
   * definition — and the rename is the only non-behavioural edit this row made to
   * a file it did not otherwise fold.
   */
  it("gives the folded name exactly one definition", () => {
    const definers = (name: string): string[] =>
      SRC.filter((file) => new RegExp(`function\\s+${name}\\s*\\(`).test(read(file)))
        .map(rel)
        .sort();
    expect(definers("drawCanvasSurfaceIfContext")).toEqual([
      "src/features/bluearchive-logo/hooks/useBlueArchiveLogo.ts",
      "src/features/lowres-generator/hooks/useLowResPreview.ts",
    ]);
    // Its call sites moved with it, so the owner's count cannot absorb them.
    expect(
      SRC.reduce(
        (n, file) =>
          n + (read(file).match(/drawCanvasSurfaceIfContext\(/g) ?? []).length,
        0,
      ),
      "tolerant blit definitions + call sites",
    ).toBe(6);
    // The fit has the same hazard in one file: `background-remover`'s copy is a
    // near-miss (it never sets `imageSmoothingQuality`, so it resamples at the
    // context default) that shipped under the owner's exact name. Two functions,
    // one name, different pixels — the rename makes the difference visible at
    // every call site instead of only to a reader who opens both files.
    expect(definers("fitCanvasToMaxDimensionDefaultSmoothing")).toEqual([
      "src/features/background-remover/lib/backgroundRemovalHelpers.ts",
    ]);
    expect(
      SRC.reduce(
        (n, file) =>
          n +
          (read(file).match(/fitCanvasToMaxDimensionDefaultSmoothing\(/g) ?? []).length,
        0,
      ),
      "default-smoothing fit definitions + call sites",
    ).toBe(5);
  });

  /**
   * The aspect-fit family's remaining members, told apart by the two lines that
   * set the resampling filter. `background-remover` and `watermark-tool` resample
   * with the context's default quality where the owner asks for `"high"`, and
   * `meme-generator` delegates to its own `scaleCanvas`. Those are pixel
   * decisions, so the census pins them rather than unifying them (the `PG-18`
   * precedent: preserve a shipped counting basis, do not silently move pixels).
   */
  it("pins the aspect-fit variants that differ by their smoothing", () => {
    const fitAuthors = authorsBy(FIT_SHAPE);
    expect(fitAuthors).toEqual(
      [
        OWNER,
        "src/features/background-remover/lib/backgroundRemovalHelpers.ts",
        "src/features/watermark-tool/lib/watermarkRenderer.ts",
      ].sort(),
    );
    const smoothed = fitAuthors.filter((file) =>
      canonOf(join(ROOT, file)).match(SMOOTHING_HIGH),
    );
    expect(
      smoothed,
      "only the owner pairs an aspect fit with imageSmoothingQuality high",
    ).toEqual([OWNER]);
    // `meme-generator`'s `fitCanvas` computes this scale but hands it to its own
    // `scaleCanvas`, so it is not a second inline resample — and the detector
    // says so rather than being told so.
    const meme = canonOf(join(ROOT, "src/features/meme-generator/lib/previewScaling.ts"));
    expect(meme).toContain("getAspectFitScale(");
    expect(meme).not.toMatch(FIT_SHAPE);
    // `lineArtHelpers` also asks for an aspect-fit scale, but for a layout size,
    // not to draw — so it must not read as a resampler.
    expect(
      canonOf(join(ROOT, "src/features/image-to-line-art/lib/lineArtHelpers.ts")),
    ).not.toMatch(FIT_SHAPE);
  });

  /* ------------------------------------------------------- the owner itself */

  /**
   * Behaviour, not shape: an op-log of a fake canvas. `getBoundingClientRect`
   * style assertions would be inference; this is what the five statements
   * actually do, in order — including the detail that the context is taken from
   * the canvas *before* it is resized, which is what keeps the frozen
   * `TypeError` reachable and what a reordering refactor would break.
   */
  type Op = string;

  function recordingContext(ops: Op[]): CanvasRenderingContext2D {
    const ctx = {
      clearRect: (x: number, y: number, w: number, h: number) =>
        ops.push(`clearRect(${x},${y},${w},${h})`),
      drawImage: (source: unknown, ...rest: number[]) =>
        ops.push(
          `drawImage(${labelOf(source)}${rest.length === 2 ? "at" : "scaled"}: ${rest.join(",")})`,
        ),
    } as unknown as Record<string, unknown>;
    for (const key of ["imageSmoothingEnabled", "imageSmoothingQuality", "filter"]) {
      let value: unknown;
      Object.defineProperty(ctx, key, {
        get: () => value,
        set: (next: unknown) => {
          value = next;
          ops.push(`${key}=${String(next)}`);
        },
        enumerable: true,
      });
    }
    return ctx as unknown as CanvasRenderingContext2D;
  }

  /** Which canvas a draw took its picture from — the op log names the operand. */
  function labelOf(candidate: unknown): string {
    const label = (candidate as { __label?: string } | null)?.__label;
    return label ? `${label}@` : "unknown@";
  }

  function recordingCanvas(
    label: string,
    width: number,
    height: number,
    ops: Op[],
  ): HTMLCanvasElement {
    let ctx: CanvasRenderingContext2D | null = null;
    const dims: Record<string, number> = { width, height };
    const canvas = {
      __label: label,
      getContext: (kind: string) => {
        ops.push(`${label}.getContext(${kind})`);
        ctx = ctx ?? recordingContext(ops);
        return ctx;
      },
    } as unknown as HTMLCanvasElement;
    for (const key of ["width", "height"] as const) {
      Object.defineProperty(canvas, key, {
        get: () => dims[key],
        set: (next: number) => {
          dims[key] = next;
          ops.push(`${label}.${key}=${next}`);
        },
        enumerable: true,
      });
    }
    return canvas;
  }

  /**
   * `createCanvas` reaches for `document`, and this file runs in the `node`
   * environment, so the fake canvas factory is installed for the whole suite —
   * every canvas it hands out records into whichever op log is current.
   */
  let activeOps: Op[] = [];

  beforeAll(() => {
    (globalThis as { document?: unknown }).document = {
      createElement: (tag: string) => {
        expect(tag).toBe("canvas");
        return recordingCanvas("canvas", 0, 0, activeOps);
      },
    };
  });

  afterAll(() => {
    delete (globalThis as { document?: unknown }).document;
  });

  it("paints the surface in the order the nine copies painted it", () => {
    const ops: Op[] = [];
    const target = recordingCanvas("target", 10, 10, ops);
    const source = recordingCanvas("source", 64, 32, ops);

    drawCanvasSurface(target, source);

    expect(ops).toEqual([
      "target.getContext(2d)",
      "target.width=64",
      "target.height=32",
      "clearRect(0,0,64,32)",
      "drawImage(source@at: 0,0)",
    ]);
  });

  it("does nothing at all when either canvas is missing", () => {
    for (const args of [
      [null, null],
      [undefined, undefined],
    ] as unknown as [HTMLCanvasElement | null, HTMLCanvasElement | null][]) {
      const ops: Op[] = [];
      drawCanvasSurface(
        args[0] ?? null,
        recordingCanvas("source", 8, 8, ops),
      );
      drawCanvasSurface(recordingCanvas("target", 8, 8, ops), args[1] ?? null);
      expect(ops, `${String(args[0])} / ${String(args[1])}`).toEqual([]);
    }
  });

  it("resamples to fit, and hands back the source itself when it already fits", () => {
    const ops: Op[] = [];
    const fits = recordingCanvas("fits", 200, 100, ops);
    expect(fitCanvasToMaxDimension(fits, 400)).toBe(fits);
    expect(fitCanvasToMaxDimension(fits, undefined as unknown as number)).toBe(fits);
    expect(ops, "the short-circuit costs no canvas work at all").toEqual([]);

    const ops2: Op[] = [];
    activeOps = ops2;
    const big = recordingCanvas("big", 2000, 1000, ops2);
    const out = fitCanvasToMaxDimension(big, 500);
    expect(out).not.toBe(big);
    expect(ops2).toEqual([
      "canvas.width=500",
      "canvas.height=250",
      "canvas.getContext(2d)",
      "imageSmoothingEnabled=true",
      "imageSmoothingQuality=high",
      "drawImage(big@scaled: 0,0,500,250)",
    ]);
    // The source is drawn, not a copy of it, and the result is the new canvas.
    expect(out.width).toBe(500);
    expect(out.height).toBe(250);
  });

  it("never resamples to a zero-length edge", () => {
    const ops: Op[] = [];
    activeOps = ops;
    const out = fitCanvasToMaxDimension(
      recordingCanvas("src", 100, 50, ops),
      0.4,
    );
    expect([out.width, out.height]).toEqual([1, 1]);
    expect(ops).toContain("drawImage(src@scaled: 0,0,1,1)");
  });

  /* ------------------------------------------------------------ non-vacuity */

  /**
   * The detectors, shown working on every spelling this repo has carried — the
   * nine pre-fold copies, the two unguarded inlines, the four tolerant ones — and
   * refusing what they must refuse: a filtered blit, a scaled resample, a
   * different-source composite, and a component that null-checks its context
   * without ever sizing from another canvas. A census that cannot see the copies
   * it names would be a list of intentions, not a measurement.
   */
  it("reads the family by shape, not by name", () => {
    for (const [where, body] of PRE_FOLD_BLITS) {
      expect(canon(body).match(BLIT_SHAPE), `the blit in ${where}`).not.toBeNull();
    }
    for (const [where, body] of PRE_FOLD_FITS) {
      expect(canon(body).match(FIT_SHAPE), `the fit in ${where}`).not.toBeNull();
    }
    for (const [where, body] of UNGUARDED_BLITS) {
      expect(
        canon(body).match(BLIT_SHAPE),
        `the unguarded blit in ${where}`,
      ).not.toBeNull();
      expect(tolerantBlit(canon(body)), `${where} is not tolerant`).toBe(false);
    }
    for (const [where, body] of TOLERANT_BLITS) {
      expect(
        canon(body).match(BLIT_SHAPE),
        `the tolerant blit in ${where}`,
      ).not.toBeNull();
      expect(tolerantBlit(canon(body)), `${where} reads as tolerant`).toBe(true);
    }

    /**
     * Two components check their 2D context and are *not* family members: they
     * size from a side length, not from another canvas. This is why the tolerant
     * detector sits against the resize instead of grepping for the check.
     */
    const CHECKED_BUT_NOT_A_BLIT = [
      'element.width = size; element.height = size; const context = element.getContext("2d"); if (!context) return; context.clearRect(0, 0, size, size);',
      'target.width = size; target.height = size; const context = target.getContext("2d"); if (!context) return;',
    ];
    for (const snippet of CHECKED_BUT_NOT_A_BLIT) {
      expect(tolerantBlit(canon(snippet)), `not a tolerant blit: ${snippet.slice(0, 30)}`).toBe(
        false,
      );
      expect(canon(snippet).match(BLIT_SHAPE), `not a blit: ${snippet.slice(0, 30)}`).toBeNull();
    }

    const NOT_A_BLIT_AT_ALL = [
      'const context = result.getContext("2d")!; result.width = canvas.width; result.height = canvas.height; context.filter = "blur(2px)"; context.drawImage(canvas, 0, 0);',
      'const context = canvas.getContext("2d")!; canvas.width = Math.round(w); canvas.height = Math.round(h); context.drawImage(source, 0, 0, canvas.width, canvas.height);',
      'const context = canvas.getContext("2d")!; canvas.width = left.width; canvas.height = left.height; context.drawImage(right, 0, 0);',
      'const context = canvas.getContext("2d")!; canvas.width = img.width; canvas.height = img.height; context.drawImage(img, 0, 0, w, h);',
    ];
    for (const snippet of NOT_A_BLIT_AT_ALL) {
      expect(
        canon(snippet).match(BLIT_SHAPE),
        `not in the family at all: ${snippet.slice(30, 74)}`,
      ).toBeNull();
    }

    // The img-sourced members *are* in the family by shape, and the classifier
    // tells them apart by what they size from — see the census arm.
    const IMG_SOURCED =
      'const img: HTMLImageElement = source; const context = canvas.getContext("2d")!; canvas.width = img.width; canvas.height = img.height; context.drawImage(img, 0, 0);';
    expect(canon(IMG_SOURCED).match(BLIT_SHAPE)).not.toBeNull();
    expect(imageSourced(canon(IMG_SOURCED), "img")).toBe(true);
    expect(imageSourced(canon(UNGUARDED_BLITS[0]![1]), "canvas")).toBe(false);
    // ...and none of this rests on an owner string that lost its own detail.
    expect(OWNER_BLIT).toContain("clearRect(0, 0, target.width, target.height)");
    expect(OWNER_BLIT).toContain('getContext("2d")!');
  });
});
