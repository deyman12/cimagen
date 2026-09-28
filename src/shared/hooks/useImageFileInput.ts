import { useRef } from "react";
import type { ChangeEvent, RefObject } from "react";
import { isValidImage, isValidSize } from "../lib/fileValidation.js";
import { openFilePicker } from "../lib/filePicker.js";
import { readFileAsDataUrl } from "../lib/readFileAsDataUrl.js";

/**
 * Shared mechanics for the single-file image chooser pattern duplicated
 * across feature hooks (CQ-111): hidden input ref, picker opening,
 * FileList normalization, validation, data-URL reading, input value reset.
 * Feature state (filename, src, extra resets) stays with the consumer via
 * callbacks; no state is owned beyond the input ref.
 */

const DEFAULT_INVALID_MESSAGE =
  "Please select a valid image file (PNG, JPG, or WEBP).";
const DEFAULT_READ_MESSAGE = "Failed to read the file. Please try again.";

export type UseImageFileInputOptions = {
  /** Surface a validation/read error, or clear it with null on success. */
  onError: (message: string | null) => void;
  /** Called after a successful read with the data URL (null if non-string). */
  onImage: (file: File, src: string | null) => void;
  /** Called synchronously once the file passes validation, before reading. */
  onFileAccepted?: (file: File) => void;
  /** Size limit in MB; default 20. */
  maxSizeMB?: number;
  /** Type predicate; default isValidImage. */
  validate?: (file: File) => boolean;
  /** Error message when validation fails. */
  invalidMessage?: string;
};

export type ImageFileInput = {
  /** Attach to the hidden `<input type="file">`. */
  inputRef: RefObject<HTMLInputElement | null>;
  /** Open the native chooser (showPicker with click fallback). */
  open: () => void;
  /** Change handler for the hidden input (selects first file, resets value). */
  onInputChange: (event: ChangeEvent<HTMLInputElement>) => void;
  /** Direct entry point for drag-and-drop bridges. */
  selectFile: (file: File | null | undefined) => void;
  /** Clear the input value (used by feature-side removeImage). */
  clearInput: () => void;
};

export default function useImageFileInput(
  options: UseImageFileInputOptions,
): ImageFileInput {
  const inputRef = useRef<HTMLInputElement | null>(null);

  const selectFile = (file: File | null | undefined): void => {
    if (!file) return;
    const maxSizeMB = options.maxSizeMB ?? 20;
    const validate = options.validate ?? isValidImage;

    if (!validate(file)) {
      options.onError(options.invalidMessage ?? DEFAULT_INVALID_MESSAGE);
      return;
    }
    if (!isValidSize(file, maxSizeMB)) {
      options.onError(
        `Image is too large. Please use an image under ${maxSizeMB}MB.`,
      );
      return;
    }

    options.onError(null);
    options.onFileAccepted?.(file);
    readFileAsDataUrl(file)
      .then((src) => options.onImage(file, src))
      .catch((error) =>
        options.onError(
          error instanceof Error ? error.message : DEFAULT_READ_MESSAGE,
        ),
      );
  };

  return {
    inputRef,
    open: () => openFilePicker(inputRef.current),
    onInputChange: (event) => {
      selectFile(event.target.files?.[0] || null);
      event.target.value = "";
    },
    selectFile,
    clearInput: () => {
      if (inputRef.current) {
        inputRef.current.value = "";
      }
    },
  };
}
