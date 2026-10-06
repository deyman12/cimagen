/**
 * Blue Archive logo constants (formerly src/utils/bluearchive-logo/constants.js;
 * values unchanged).
 */
import type { ImageFormat } from "../../../shared/lib/exportTypes.js";

/** Format keys accepted by the export pipeline ("png" | "jpg" | "webp"). */
export type BlueArchiveExportFormat = ImageFormat;

/** Canvas x/y decoration offset used by the halo/cross overlays. */
export type BlueArchiveOffset = {
  x: number;
  y: number;
};

/** Option row for the export-format select (structurally a CreatorSelectOption). */
export type BlueArchiveExportFormatOption = {
  value: BlueArchiveExportFormat;
  label: string;
  description: string;
};

export const BLUEARCHIVE_CANVAS_HEIGHT = 250;
export const BLUEARCHIVE_CANVAS_WIDTH = 900;
export const BLUEARCHIVE_FONT_SIZE = 84;
export const BLUEARCHIVE_TEXT_BASELINE = 0.68;
export const BLUEARCHIVE_HORIZONTAL_TILT = -0.4;
export const BLUEARCHIVE_PADDING_X = 10;

export const DEFAULT_HALO_OFFSET: BlueArchiveOffset = {
  x: -15,
  y: 0,
};

export const DEFAULT_CROSS_OFFSET: BlueArchiveOffset = {
  x: -15,
  y: 0,
};

/**
 * The tunables a `Reset` puts back — and the reason PG-26 splits them out.
 *
 * `leftText` / `rightText` are the user's own words, so they are deliberately
 * *not* in this object: a reset here returns the halo position and transparency
 * without deleting what the user typed. This is the split `reports/94` §4 refused
 * to shortcut with a whole-panel button.
 */
export const DEFAULT_BLUEARCHIVE_PARAM_SETTINGS = {
  decorationOffsetX: DEFAULT_HALO_OFFSET.x,
  decorationOffsetY: DEFAULT_HALO_OFFSET.y,
  transparentMode: false,
};

/** Hollow-cut polygon in a 500x500 reference space ([x, y] pairs). */
export const BLUEARCHIVE_HOLLOW_PATH: Array<[number, number]> = [
  [284, 136],
  [321, 153],
  [159, 410],
  [148, 403],
];

export const BLUEARCHIVE_FONT_DECLARATION = `${BLUEARCHIVE_FONT_SIZE}px "RoGSanSrfStd-Bd", "GlowSansSC-Normal-Heavy_diff", apple-system, BlinkMacSystemFont, Segoe UI, Helvetica, Arial, sans-serif`;

export const BLUEARCHIVE_EXPORT_FORMAT_OPTIONS: Array<BlueArchiveExportFormatOption> =
  [
    {
      value: "png",
      label: "PNG",
      description: "Lossless export with alpha support.",
    },
    {
      value: "jpg",
      label: "JPG",
      description: "Smaller file size with a white background.",
    },
    {
      value: "webp",
      label: "WEBP",
      description:
        "Compressed export with good quality at smaller sizes.",
    },
  ];
