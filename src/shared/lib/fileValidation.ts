/**
 * File validation utilities (formerly src/utils/fileValidation.js — behavior
 * unchanged; see audits/code-quality for any planned API refactor).
 */
import {
  DEFAULT_MAX_FILE_SIZE_MB,
  VALID_IMAGE_EXTENSIONS,
  VALID_IMAGE_MIME_TYPES,
  type ImageFileValidationResult,
} from "./fileTypes.js";

/**
 * How each accepted MIME type is named to a user. Derived from the allow-list
 * itself, so the rejection sentence cannot drift from what `isValidImage()`
 * actually lets through; a MIME type with no entry here shows up in the
 * message as its raw type, which `terminology-single-source.test.ts` refuses.
 */
const FORMAT_DISPLAY_BY_MIME: Record<string, string> = {
  "image/jpeg": "JPEG",
  "image/jpg": "JPEG",
  "image/png": "PNG",
  "image/webp": "WebP",
  "image/gif": "GIF",
  "image/bmp": "BMP",
  "image/svg+xml": "SVG",
};

/** The formats the shared image validator accepts, in allow-list order. */
export const ACCEPTED_IMAGE_FORMATS: readonly string[] = Array.from(
  new Set(
    VALID_IMAGE_MIME_TYPES.map(
      (mime) => FORMAT_DISPLAY_BY_MIME[mime] ?? mime,
    ),
  ),
);

/** True if the file passes both the MIME allow-list and the extension check. */
export function isValidImage(file: File | null | undefined): boolean {  if (!file) return false;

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
        `${file.name}: Invalid image format. Only ${joinFormatChoice(ACCEPTED_IMAGE_FORMATS)} are allowed.`,
      );
    }

    if (!isValidSize(file, maxSizeMB)) {
      errors.push(
        `${file.name}: File too large. Maximum size is ${maxSizeMB} MB.`,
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

/* -------------------------------------------------------------------------
 * Canonical wording for the file-input contract (IN-11 / HD-07).
 *
 * Three sentences describe one fact — "your pick was rejected", "what this
 * dropzone accepts", "how large a file may be" — and they were hand-typed at
 * 20 sites in 5 spellings before this module owned them. See docs/terminology.md
 * for the vocabulary table and for the differences that are deliberate.
 * ---------------------------------------------------------------------- */

/** The rejection sentence. It names no format list: the dropzone copy does. */
export const INVALID_IMAGE_MESSAGE = "Please select a valid image file.";

/** Formats the dropzone copy promises, in the order the input element offers them. */
export const BASIC_IMAGE_FORMATS = ["PNG", "JPG", "WebP"] as const;

/** Oxford-joined choice list: `["PNG","JPG","WebP"]` → `"PNG, JPG, or WebP"`. */
export function joinFormatChoice(formats: readonly string[]): string {
  if (formats.length === 0) return "";
  if (formats.length === 1) return formats[0] ?? "";
  const head = formats.slice(0, -1).join(", ");
  return `${head}, or ${formats[formats.length - 1]}`;
}

/** The rejection sentence for a file over the cap this call site enforces. */
export function fileTooLargeMessage(maxSizeMB: number = DEFAULT_MAX_FILE_SIZE_MB): string {
  return `Image is too large. Please use an image under ${maxSizeMB} MB.`;
}

/** The invitation line on every image dropzone. */
export const DROPZONE_TITLE = "Click to upload or drag and drop";

/** The dropzone line for features that write the sentence themselves. */
export const DROPZONE_CLICK_HINT = `${DROPZONE_TITLE} a ${joinFormatChoice(BASIC_IMAGE_FORMATS)} image.`;

/** The accepted-formats line under a dropzone, with the cap that rejects the file. */
export function uploadFormatsHint(
  formats: readonly string[] = BASIC_IMAGE_FORMATS,
  maxSizeMB: number = DEFAULT_MAX_FILE_SIZE_MB,
): string {
  // A comma list, not `joinFormatChoice`: this line states what is supported,
  // while the rejection sentence asks the user to pick one. All 8 pre-fold
  // sites wrote it this way ("PNG, JPG, WEBP supported (max 20MB)").
  return `${formats.join(", ")} supported (max ${maxSizeMB} MB)`;
}

/**
 * The size of a file, spelled for a user: `1023 B`, `38.6 KB`, `1.41 MB`.
 *
 * Two features already printed this string identically (`image-compressor`'s
 * `formatBytes`, `image-resizer`'s `bytesLabel`) and this is that spelling,
 * unchanged. Two more print a *different* one and are deliberately left alone:
 * `metadata-viewer` drops the decimal above 10 KB and adds a GB band, and
 * `watermark-tool` prints `1.4 MB` where these two print `1.41 MB` — measured
 * on the built app over the same file. Folding those would rewrite text a user
 * reads, which is HD-07's copy decision rather than a cleanup, so
 * `tests/unit/byte-spelling-single-source.test.ts` pins their current output
 * instead of pretending they agree.
 */
export function bytesLabel(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
