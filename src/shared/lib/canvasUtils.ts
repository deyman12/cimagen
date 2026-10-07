/**
 * Canvas helpers (formerly src/utils/canvasUtils.js — behavior unchanged except
 * that a null 2D context now throws an explicit Error instead of a TypeError).
 */

/** Anything sourceToCanvas accepts. */
export type ImageSource =
  | string
  | Blob
  | HTMLCanvasElement
  | OffscreenCanvas
  | ImageData
  | HTMLImageElement
  | ImageBitmap;

/**
 * A debounced render's right to write. The scheduling effect owns one per attempt and
 * revokes it in its own cleanup, so a render the user superseded while the previous one
 * was still awaiting its decode neither clears the busy flag (which would re-enable an
 * export button pointing at a stale canvas — PG-35) nor paints over the newer frame.
 */
export type RenderTicket = { active: boolean };

export function createCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.floor(width));
  canvas.height = Math.max(1, Math.floor(height));
  return canvas;
}

function getContext2d(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Unable to acquire 2D canvas context");
  }
  return ctx;
}

export function cloneCanvas(
  source: HTMLCanvasElement | OffscreenCanvas,
): HTMLCanvasElement {
  const canvas = createCanvas(source.width, source.height);
  const ctx = getContext2d(canvas);
  ctx.drawImage(source, 0, 0);
  return canvas;
}

/**
 * Paint `source` onto `target` at 1:1, resizing `target` to `source` first.
 *
 * `IN-03` item 3 found this written out **9** times across 9 features. The copies
 * were not near-identical, they were *the same text* — five statements in the
 * same order, differing only in a comment, in brace style around one `return`,
 * and in whether the local context is called `context` or `ctx`. That is what
 * makes this fold provable instead of argued: the unit ledger compares each
 * frozen pre-fold body against this one after stripping comments and names, so
 * "behaviour-preserving" is an executed equality, not a claim about intent.
 *
 * Two things are deliberately kept as they arrived, not unified:
 *
 * - **`getContext("2d")!`, not {@link getContext2d}.** Every one of the nine
 *   copies carries a note saying the `!` freezes the pre-migration JavaScript's
 *   `TypeError` on a null context. Routing them through `getContext2d` would
 *   turn that into an explicit `Error` — a behaviour change no cleanup owns, and
 *   the reason this file now holds both context contracts on purpose.
 * - **The `clearRect` after the resize.** Setting `width` already clears a
 *   canvas, so the call is redundant; nine features shipped it, and deleting it
 *   would make this owner prove something the copies never promised.
 *
 * Not here — the census finds **11** further whole-surface blit *sites* in **10**
 * files, and none of them is this text: the **4** files that null-check the
 * context and return instead of throwing (`bluearchive-logo`, `lowres-generator`,
 * `paperwriter-creator`, `pokemon-card-creator`; the first two keep a private
 * `drawCanvasSurfaceIfContext` so this name has exactly one definition); the
 * **3** creator editors that guard each ref separately inside a `forEach` and
 * would lose their error banner to a silent no-op (`blackpink-creator`,
 * `phlogo-creator`, `wasted-creator`); the **3** sites in **2** files that size a
 * fresh canvas from an `HTMLImageElement` rather than blit canvas to canvas
 * (`app-icon-generator`, `pokemon-card-creator/lib`); and `lowres-generator`'s
 * `reduceColorDepth`, which is {@link cloneCanvas}'s shape with the `!` context
 * contract. Each differs on a line that decides what the user sees when something
 * is missing, or what pixels come out.
 */
export function drawCanvasSurface(
  target: HTMLCanvasElement | null,
  source: HTMLCanvasElement | null,
): void {
  if (!target || !source) return;

  const context = target.getContext("2d")!;
  target.width = source.width;
  target.height = source.height;
  context.clearRect(0, 0, target.width, target.height);
  context.drawImage(source, 0, 0);
}

export function imageDataToCanvas(imageData: ImageData): HTMLCanvasElement {
  const canvas = createCanvas(imageData.width, imageData.height);
  const ctx = getContext2d(canvas);
  ctx.putImageData(imageData, 0, 0);
  return canvas;
}

/** Loads a URL string or Blob (via temporary ObjectURL) into an <img>. */
export function loadImageElement(source: string | Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    let objectUrl: string | null = null;

    image.onload = () => {
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
      resolve(image);
    };

    image.onerror = () => {
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
      reject(new Error("Unable to load image source"));
    };

    if (typeof source === "string") {
      image.crossOrigin = "anonymous";
      image.src = source;
      return;
    }

    if (source instanceof Blob) {
      objectUrl = URL.createObjectURL(source);
      image.src = objectUrl;
      return;
    }

    reject(new Error("Unsupported image source"));
  });
}

export async function sourceToCanvas(source: ImageSource): Promise<HTMLCanvasElement> {
  if (!source) {
    throw new Error("Image source is required");
  }

  if (
    typeof HTMLCanvasElement !== "undefined" &&
    source instanceof HTMLCanvasElement
  ) {
    return cloneCanvas(source);
  }

  if (
    typeof OffscreenCanvas !== "undefined" &&
    source instanceof OffscreenCanvas
  ) {
    const canvas = createCanvas(source.width, source.height);
    const ctx = getContext2d(canvas);
    ctx.drawImage(source, 0, 0);
    return canvas;
  }

  if (typeof ImageData !== "undefined" && source instanceof ImageData) {
    return imageDataToCanvas(source);
  }

  if (
    typeof HTMLImageElement !== "undefined" &&
    source instanceof HTMLImageElement
  ) {
    const canvas = createCanvas(
      source.naturalWidth || source.width,
      source.naturalHeight || source.height,
    );
    const ctx = getContext2d(canvas);
    ctx.drawImage(source, 0, 0);
    return canvas;
  }

  if (typeof ImageBitmap !== "undefined" && source instanceof ImageBitmap) {
    const canvas = createCanvas(source.width, source.height);
    const ctx = getContext2d(canvas);
    ctx.drawImage(source, 0, 0);
    return canvas;
  }

  // Every canvas-like ImageSource arm is handled above; the remaining arms are
  // string | Blob, which loadImageElement accepts (cast needed because the
  // runtime `typeof X !== "undefined"` guards above prevent control-flow narrowing).
  const image = await loadImageElement(source as string | Blob);
  const canvas = createCanvas(
    image.naturalWidth || image.width,
    image.naturalHeight || image.height,
  );
  const ctx = getContext2d(canvas);
  ctx.drawImage(image, 0, 0);
  return canvas;
}

export function getAspectFitScale(
  width: number,
  height: number,
  maxWidth: number,
  maxHeight: number,
): number {
  const widthScale = maxWidth / width;
  const heightScale = maxHeight / height;
  return Math.min(widthScale, heightScale);
}

export type ResampleOptions = {
  /** Default `true`. */
  smoothing?: boolean;
  /** Default `"high"`. */
  quality?: ImageSmoothingQuality;
};

/**
 * Draw `source` into a fresh canvas of exactly `width` x `height` — the one
 * whole-image resample in the repo. Sizes are rounded, not floored: a
 * requested `199.6` is the size the caller asked for, and a 1 px shortfall
 * would silently break an advertised preset.
 *
 * Deliberately *not* here: the advanced cropper's draw, which scales a
 * source through a clipped shape with a cover-fit and a zoom offset — the
 * sizing and the crop transform are one call. Folding that onto this helper
 * would be a rewrite of shipped crop math, not a re-use of it.
 */
export function resampleToSize(
  source: HTMLCanvasElement,
  width: number,
  height: number,
  options: ResampleOptions = {},
): HTMLCanvasElement {
  const canvas = createCanvas(Math.round(width), Math.round(height));
  const ctx = getContext2d(canvas);
  ctx.imageSmoothingEnabled = options.smoothing ?? true;
  ctx.imageSmoothingQuality = options.quality ?? "high";
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/**
 * Downscale to fit the longest edge inside `maxDimension`, or hand back the
 * source untouched when it already fits.
 *
 * Two features (`face-blur`, `image-upscaler`) shipped this helper with bodies
 * that differ in exactly one token — `ctx2d(canvas)` versus
 * `canvas.getContext("2d")!`, which are the same expression, since that private
 * one-liner *is* the non-null assertion. So this fold is the same executed
 * equality as {@link drawCanvasSurface}'s, and it keeps the `!` for the same
 * reason: the pre-migration `TypeError` on a null context stays a `TypeError`.
 *
 * Deliberately *not* expressed over {@link resampleToSize}, even though the last
 * four statements are what it does: `resampleToSize` takes the throwing
 * `getContext2d`, so calling it would swap the error type on a path both
 * features had frozen the other way. Sharing an owner is not worth a behaviour
 * change that arrived disguised as a tidy-up.
 *
 * Not here: `background-remover`'s and `watermark-tool`'s copies, both of which
 * omit the two smoothing lines and therefore resample with the context default
 * quality (`"low"`) where these two ask for `"high"`. That is a picture
 * difference, not a spelling one, and unifying it is a product decision this row
 * does not make. `meme-generator`'s `fitCanvas` computes the same scale but hands
 * it to its own `scaleCanvas`, so it is not a second inline resample at all, and
 * `image-to-line-art`'s `getPreviewSize` only asks the shared
 * {@link getAspectFitScale} how big to make a canvas it then paints itself. A
 * census on `getAspectFitScale` therefore sees five files where the fit family
 * has three.
 */
export function fitCanvasToMaxDimension(
  sourceCanvas: HTMLCanvasElement,
  maxDimension: number,
): HTMLCanvasElement {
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
}

/**
 * Letter-spaced text on a canvas: the one place the tracking compensation is
 * written. `canvas` adds no spacing of its own, so a caller that draws
 * per-character has to add `letterSpacing` to every measured width itself —
 * and a wrap that forgets to wraps too generously, then draws too wide.
 *
 * `PG-18` found the meme editor and the watermark tool shipping the same three
 * limbs side by side (`meme-generator/lib/textRenderer.ts` and
 * `watermark-tool/lib/textWatermark.ts`, byte-for-byte the same arithmetic), so
 * they now share these. Two counting bases are preserved exactly as they
 * arrived, *not* unified: the width limbs count UTF-16 units (`line.length`)
 * while the draw limb counts code points (`[...text]`). They disagree for any
 * astral character — an emoji is one drawn glyph but two units — and a
 * measurement is only ever compared against the canvas that produced it, so
 * either basis is self-consistent. "Fixing" one would move shipped pixels for
 * no reported defect.
 */

/** `text` advanced by `letterSpacing` between every pair of characters. */
export function measureSpacedWidth(
  context: CanvasRenderingContext2D,
  text: string,
  letterSpacing: number,
): number {
  return (
    context.measureText(text).width +
    Math.max(0, text.length - 1) * letterSpacing
  );
}

/** The widest of already-wrapped `lines`; `0` for none, as both callers had it. */
export function widestSpacedWidth(
  context: CanvasRenderingContext2D,
  lines: readonly string[],
  letterSpacing: number,
): number {
  return Math.max(
    ...lines.map((line) => measureSpacedWidth(context, line, letterSpacing)),
    0,
  );
}

/**
 * Break `text` on whitespace so no line exceeds `maxWidth`, counting a single
 * space between words. Whitespace-only input yields `[""]`, not `[]` — both
 * callers size a box from `lines.length`, and an empty list would collapse it.
 * A word wider than `maxWidth` is never split: it owns its own line.
 */
export function wrapTextToWidth(
  context: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  letterSpacing: number,
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (!words.length) return [""];

  const lines: string[] = [];
  // NOTE (noUncheckedIndexedAccess): `words` is non-empty here (guarded above),
  // so `words[0]` is always defined.
  let current = words[0] ?? "";

  for (let index = 1; index < words.length; index += 1) {
    const word = words[index] ?? "";
    const candidate = `${current} ${word}`;
    if (measureSpacedWidth(context, candidate, letterSpacing) <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
    }
  }

  lines.push(current);
  return lines;
}

/**
 * Stroke then fill `text` one character at a time from `x`, so `align` is
 * honoured without a `letterSpacing` canvas attribute (there is none). The
 * context's `textAlign` must be the default: this positions each glyph itself.
 */
export function drawSpacedText(
  context: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  letterSpacing: number,
  align: string,
): void {
  const characters = [...text];
  if (!characters.length) {
    return;
  }

  const widths = characters.map(
    (character) => context.measureText(character).width,
  );
  const totalWidth =
    widths.reduce((sum, width) => sum + width, 0) +
    letterSpacing * Math.max(0, characters.length - 1);
  let cursorX = x;

  if (align === "center") {
    cursorX -= totalWidth / 2;
  }

  if (align === "right") {
    cursorX -= totalWidth;
  }

  characters.forEach((character, index) => {
    context.strokeText(character, cursorX, y);
    context.fillText(character, cursorX, y);
    // NOTE (noUncheckedIndexedAccess): `widths` is 1:1 with `characters`, so
    // `widths[index]` is always defined; `?? 0` only satisfies the compiler.
    cursorX += (widths[index] ?? 0) + letterSpacing;
  });
}
