/**
 * Export pipeline contracts — evidence: src/shared/lib/exportImage.ts (actual format keys
 * are "png" | "jpg" | "webp"; unknown formats fall back to PNG) and the fifteen
 * byte-identical EXPORT_FORMATS constants measured on this tree (audit CQ-106 / B3).
 * Single source of truth.
 */

export const IMAGE_FORMATS = ["png", "jpg", "webp"] as const;
export type ImageFormat = (typeof IMAGE_FORMATS)[number];

/** Mirrors exportImage.js mimeType map: format key -> canvas MIME type. */
export const IMAGE_FORMAT_MIME: Record<ImageFormat, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  webp: "image/webp",
};

/** File-extension spelling used in download names (downloadCanvas strips and re-appends). */
export const IMAGE_FORMAT_LABELS: Record<ImageFormat, string> = {
  png: "PNG",
  jpg: "JPG",
  webp: "WebP",
};

/**
 * The export buttons' `[format, label]` list — fifteen features used to keep their own
 * byte-identical copy of it (audit CQ-106 / B3). Deliberately NOT derived from
 * `IMAGE_FORMAT_LABELS`: that is filename spelling and says "WebP", while every one of
 * those buttons has always read "WEBP". Consolidation must not change visible text.
 */
export const IMAGE_EXPORT_FORMATS: Array<[ImageFormat, string]> = [
  ["png", "PNG"],
  ["jpg", "JPG"],
  ["webp", "WEBP"],
];

/**
 * The shared pairs in the order one tool's buttons actually show them.
 *
 * Order is the tool's own decision — `image-compressor` and `lowres-generator`
 * both lead with JPG while this owner leads with PNG — and copying the list to
 * express that order is how a second source of truth arrives: the copy keeps
 * rendering after the owner's labels change, and nothing at the surface
 * notices. So the caller authors only the *order*; every entry it hands back is
 * one of these tuples, by reference.
 *
 * Totality is a pinned fact rather than a runtime check: `IMAGE_EXPORT_FORMATS`
 * covering every `ImageFormat` key is asserted by
 * `tests/unit/export-formats.test.ts`, which is what makes the lookup below
 * unconditionally defined.
 */
export function imageExportFormatsInOrder(
  order: readonly ImageFormat[],
): Array<[ImageFormat, string]> {
  return order.map(
    (format) => IMAGE_EXPORT_FORMATS.find(([key]) => key === format)!,
  );
}

export type ExportFormatOption = {
  value: ImageFormat;
  label: string;
};

export type CanvasExportOptions = {
  /** Defaults to "png" (current exportCanvasToBlob default parameter). */
  format?: ImageFormat;
  /** 0..1 encoder quality for lossy formats; ignored for PNG. Default 0.92. */
  quality?: number;
};

export type BlobExportOptions = CanvasExportOptions & {
  filename: string;
};
