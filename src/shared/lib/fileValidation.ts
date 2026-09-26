/**
 * File validation utilities (formerly src/utils/fileValidation.js — behavior
 * unchanged; see audits/code-quality for any planned API refactor).
 */
import {
  VALID_IMAGE_EXTENSIONS,
  VALID_IMAGE_MIME_TYPES,
  type ImageFileValidationResult,
} from "./fileTypes.js";

/** True if the file passes both the MIME allow-list and the extension check. */
export function isValidImage(file: File | null | undefined): boolean {
  if (!file) return false;

  if (
    !(VALID_IMAGE_MIME_TYPES as readonly string[]).includes(file.type)
  ) {
    return false;
  }

  const fileName = file.name.toLowerCase();
  return (VALID_IMAGE_EXTENSIONS as readonly string[]).some((ext) =>
    fileName.endsWith(ext),
  );
}

/** True if the file is within the size limit (default 20 MB). */
export function isValidSize(file: File | null | undefined, maxSizeMB = 20): boolean {
  if (!file) return false;
  return file.size <= maxSizeMB * 1024 * 1024;
}

/** Validates a batch of image files; collects human-readable error strings. */
export function validateImageFiles(
  files: FileList | File[] | null | undefined,
  maxSizeMB = 20,
): ImageFileValidationResult {
  const errors: string[] = [];

  if (!files || files.length === 0) {
    errors.push("No files selected");
    return { valid: false, errors };
  }

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    if (!file) continue;

    if (!isValidImage(file)) {
      errors.push(
        `${file.name}: Invalid image format. Only JPEG, PNG, WebP, GIF, BMP, and SVG are allowed.`,
      );
    }

    if (!isValidSize(file, maxSizeMB)) {
      errors.push(
        `${file.name}: File too large. Maximum size is ${maxSizeMB}MB.`,
      );
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

/** accept attribute value for image file inputs. */
export function getImageAcceptAttribute(): string {
  return "image/jpeg,image/jpg,image/png,image/webp,image/gif,image/bmp,image/svg+xml";
}
