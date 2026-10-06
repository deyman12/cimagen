/**
 * EX-02: the resizer's target-size arithmetic, with no DOM in it.
 *
 * Every number this file can produce is a claim about a file the user is about to
 * download, so the two bounds are measured rather than picked (`reports/104`):
 * this browser allocated, painted and encoded a 16384 x 16384 canvas, and at
 * 20000 x 20000 it still reported the requested `width`/`height` and still handed
 * back a 2D context, but `fillRect` painted nothing and `toBlob()` returned
 * `null`. That is the failure mode the upper bound exists to refuse *before* the
 * work: `exportCanvasToBlob` would then report it as "the format may not be
 * supported by your browser", which blames the wrong thing.
 */

/** A canvas of zero pixels cannot be encoded, so 1 is the real floor. */
export const MIN_DIMENSION = 1;

/** Largest side proven to survive a real encode on the measured browser. */
export const MAX_DIMENSION = 16384;

export const MIN_PERCENT = 1;

/**
 * 400 % is the largest scale that can be applied to the biggest input the intake
 * accepts without immediately crossing `MAX_DIMENSION`; beyond it the refusal
 * arrives on the row, not in the control.
 */
export const MAX_PERCENT = 400;

export type ResizeMode = "pixels" | "percent";

export type SourceSize = {
  width: number;
  height: number;
};

/** The settings panel's whole state, held flat so `useResettableSettings` compares it. */
export type ResizeSettings = {
  mode: ResizeMode;
  width: number;
  height: number;
  percent: number;
  lockAspect: boolean;
  presetId: string;
};

/**
 * A computed output size plus the two facts the surface has to tell the user:
 * whether the browser can be asked for it, and whether it abandons the source's
 * shape. Both are derived here so a component cannot invent either one.
 */
export type ResolvedSize = {
  width: number;
  height: number;
  /** `null` when the size is producible; otherwise why this row will be skipped. */
  refusal: string | null;
  /** The target ratio differs from the source ratio: the image will be stretched. */
  distorted: boolean;
};

/** Rounding an edge to 0 would ask for a canvas that cannot be encoded. */
function toPixel(value: number): number {
  if (!Number.isFinite(value)) return MIN_DIMENSION;
  return Math.max(MIN_DIMENSION, Math.round(value));
}

function ratioOf(size: SourceSize): number {
  return size.width / size.height;
}

/** `true` when the two ratios agree to within a pixel of rounding drift. */
function sameShape(source: SourceSize, target: SourceSize): boolean {
  const expected = ratioOf(source) * target.height;
  return Math.abs(expected - target.width) <= 1;
}

/** Height that keeps the source shape at `width`. */
export function heightForWidth(source: SourceSize, width: number): number {
  return toPixel((source.height / source.width) * width);
}

/** Width that keeps the source shape at `height`. */
export function widthForHeight(source: SourceSize, height: number): number {
  return toPixel((source.width / source.height) * height);
}

function limitRefusal(target: SourceSize): string | null {
  const longest = Math.max(target.width, target.height);
  if (longest <= MAX_DIMENSION) return null;
  return `${target.width} x ${target.height} exceeds the ${MAX_DIMENSION} px limit`;
}

/**
 * The one place a target size is decided.
 *
 * The aspect lock lives *here*, in pixels mode: with the lock on, `width` drives
 * and `height` is derived from **this** source's own shape. It cannot be a rule
 * about how the panel writes the two fields, because the panel holds one width
 * for a batch of files whose ratios differ — a writer-side lock would pair the
 * numbers against whichever image happened to be on screen and then apply that
 * single pair to every row, stretching all of them. With the lock off the two
 * fields are used exactly as written, and `distorted` says so. Percent mode
 * scales both source sides, so its shape cannot drift either way.
 */
export function resolveTargetSize(
  source: SourceSize,
  settings: ResizeSettings,
): ResolvedSize {
  if (settings.mode === "percent") {
    const scaled = {
      width: toPixel((source.width * settings.percent) / 100),
      height: toPixel((source.height * settings.percent) / 100),
    };
    return {
      ...scaled,
      refusal: limitRefusal(scaled),
      distorted: !sameShape(source, scaled),
    };
  }

  const width = toPixel(settings.width);
  const target = {
    width,
    height: settings.lockAspect
      ? heightForWidth(source, width)
      : toPixel(settings.height),
  };

  return {
    width: target.width,
    height: target.height,
    refusal: limitRefusal(target),
    distorted: !sameShape(source, target),
  };
}

export type SizeChange = "reduce" | "enlarge" | "same";

/**
 * Which word the surface may use about this resize. `reduce` and `enlarge` are
 * claims about pixel count, so they compare area, not one side: 2000 x 400 from
 * 1000 x 1000 has more pixels but is not an enlargement of a shape.
 */
export function describeChange(
  source: SourceSize,
  target: SourceSize,
): SizeChange {
  const before = source.width * source.height;
  const after = target.width * target.height;
  if (before === after) return "same";
  return after > before ? "enlarge" : "reduce";
}

export type ResizePreset = {
  id: string;
  label: string;
  width: number;
  height: number;
  /** What the pair is for, in the option's own description line. */
  note: string;
};

/** The select's first option: the panel's numbers are the user's, not a preset's. */
export const CUSTOM_PRESET_ID = "custom";

/**
 * Named sizes people are asked for in practice. Each is an explicit pair, so
 * applying one while the lock is on turns the lock off — see
 * `hooks/useImageResizer.ts`.
 */
export const RESIZE_PRESETS: readonly ResizePreset[] = [
  { id: "square-social", label: "Square 1080", width: 1080, height: 1080, note: "Social post" },
  { id: "square-icon", label: "Square 512", width: 512, height: 512, note: "Icon, avatar" },
  { id: "hd", label: "HD 1280 x 720", width: 1280, height: 720, note: "16:9 video" },
  { id: "full-hd", label: "Full HD 1920 x 1080", width: 1920, height: 1080, note: "16:9 screen" },
  { id: "portrait", label: "Portrait 1080 x 1920", width: 1080, height: 1920, note: "9:16 story" },
];

export function findPreset(id: string): ResizePreset | null {
  return RESIZE_PRESETS.find((preset) => preset.id === id) ?? null;
}

/** `800 x 600` — the spelling used in rows, badges and file names. */
export function formatSize(size: SourceSize): string {
  return `${size.width} x ${size.height}`;
}
