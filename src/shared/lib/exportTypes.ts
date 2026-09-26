/**
 * Export pipeline contracts — evidence: src/shared/lib/exportImage.ts (actual format keys
 * are "png" | "jpg" | "webp"; unknown formats fall back to PNG) and the ~8 duplicated
 * EXPORT_FORMATS constants (audit CQ-106). Single source of truth.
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
