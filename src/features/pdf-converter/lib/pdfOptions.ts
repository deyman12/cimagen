import {
  LAYOUT_MODES,
  type PdfLayoutMode,
  type PdfOrientation,
  type PdfPageSize,
} from "./pdfConverter.js";

export type PdfBackgroundColor = "white" | "black";

/** Option shape for the two-choice segment control. */
export type PdfSegmentOption<T extends string = string> = {
  value: T;
  label: string;
};

/** Full PDF page/layout settings managed by the hook. */
export type PdfSettings = {
  backgroundColor: PdfBackgroundColor;
  filename: string;
  layout: PdfLayoutMode;
  margin: number;
  orientation: PdfOrientation;
  pageSize: PdfPageSize;
};

export const DEFAULT_PDF_SETTINGS: PdfSettings = {
  backgroundColor: "white",
  filename: "",
  layout: LAYOUT_MODES.CONTAIN,
  margin: 10,
  orientation: "portrait",
  pageSize: "A4",
};

export const PAGE_SIZE_OPTIONS: Array<{
  value: PdfPageSize;
  label: string;
  description: string;
}> = [
  {
    value: "A4",
    label: "A4",
    description: "210 x 297 mm standard document format.",
  },
  {
    value: "LETTER",
    label: "Letter",
    description: "215.9 x 279.4 mm common US paper size.",
  },
];

export const ORIENTATION_OPTIONS: PdfSegmentOption<PdfOrientation>[] = [
  {
    value: "portrait",
    label: "Portrait",
  },
  {
    value: "landscape",
    label: "Landscape",
  },
];

export const BACKGROUND_OPTIONS: PdfSegmentOption<PdfBackgroundColor>[] = [
  {
    value: "white",
    label: "White",
  },
  {
    value: "black",
    label: "Black",
  },
];

export const LAYOUT_OPTIONS: Array<{
  value: PdfLayoutMode;
  label: string;
  description: string;
}> = [
  {
    value: LAYOUT_MODES.CONTAIN,
    label: "Contain",
    description:
      "Fit each image within the page while preserving its full content.",
  },
  {
    value: LAYOUT_MODES.COVER,
    label: "Cover",
    description: "Fill the page more aggressively, even if some edges crop.",
  },
  {
    value: LAYOUT_MODES.ACTUAL,
    label: "Actual Size",
    description:
      "Keep each image near its original print size based on 96 DPI.",
  },
];
