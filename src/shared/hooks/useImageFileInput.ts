import { useEffect, useRef } from "react";
import type { ChangeEvent, RefObject } from "react";
import {
  fileTooLargeMessage,
  INVALID_IMAGE_MESSAGE,
  isValidImage,
  isValidSize,
} from "../lib/fileValidation.js";
import { openFilePicker } from "../lib/filePicker.js";
import { imageFromPaste, isEditableTarget } from "../lib/pasteImage.js";
import { readFileAsDataUrl } from "../lib/readFileAsDataUrl.js";

/**
 * Shared mechanics for the single-file image chooser pattern duplicated
 * across feature hooks (CQ-111): hidden input ref, picker opening,
 * FileList normalization, validation, data-URL reading, input value reset.
 * An opt-in `paste` listener (PG-06) feeds the same `selectFile` path a drop
 * uses. Feature state (filename, src, extra resets) stays with the consumer via
 * callbacks; no state is owned beyond the input ref.
 */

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
  /**
   * Take a pasted image too (PG-06). One window-level `paste` listener per
   * enabled instance, so a feature must enable this on its primary intake only.
   * Pastes that land in a text field are left to that field.
   */
  acceptPaste?: boolean;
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
  const acceptPaste = options.acceptPaste ?? false;

  const selectFile = (file: File | null | undefined): void => {
    if (!file) return;
    const maxSizeMB = options.maxSizeMB ?? 20;
    const validate = options.validate ?? isValidImage;

    if (!validate(file)) {
      options.onError(options.invalidMessage ?? INVALID_IMAGE_MESSAGE);
      return;
    }
    if (!isValidSize(file, maxSizeMB)) {
      options.onError(fileTooLargeMessage(maxSizeMB));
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

  // The listener is attached once but calls the newest `selectFile`, whose
  // feature callbacks are rebuilt every render and capture current state.
  const latestSelectFile = useRef(selectFile);
  useEffect(() => {
    latestSelectFile.current = selectFile;
  });

  useEffect(() => {
    if (!acceptPaste) return undefined;
    const onPaste = (event: ClipboardEvent) => {
      if (isEditableTarget(event.target)) return;
      const file = imageFromPaste(event);
      if (!file) return;
      event.preventDefault();
      latestSelectFile.current(file);
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [acceptPaste]);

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
