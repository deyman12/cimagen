/**
 * File-input contracts — evidence: src/shared/lib/fileValidation.ts. These types encode
 * the CURRENT API shape (`{ valid, errors: string[] }`), not an aspirational one;
 * a structured rejection-reason result is a documented refactor (see
 * audits/code-quality), not a contract consumers may freeze against yet.
 */

/** MIME types accepted by isValidImage (fileValidation.js validMimeTypes). */
export const VALID_IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/bmp",
  "image/svg+xml",
] as const;

export type ValidImageMimeType = (typeof VALID_IMAGE_MIME_TYPES)[number];

/** Extensions checked defensively alongside the MIME type. */
export const VALID_IMAGE_EXTENSIONS = [
  ".jpg",
  ".jpeg",
  ".png",
  ".webp",
  ".gif",
  ".bmp",
  ".svg",
] as const;

/** Actual return shape of validateImageFiles(). */
export type ImageFileValidationResult = {
  valid: boolean;
  errors: string[];
};

/** Current per-file size cap used across upload features (MB). */
export const DEFAULT_MAX_FILE_SIZE_MB = 20;
