import { useEffect, useState } from "react";
import {
  CLIPBOARD_COPY_FAILED_MESSAGE,
  CLIPBOARD_UNAVAILABLE_MESSAGE,
  copyImageToClipboard,
  copyTextToClipboard,
} from "../lib/clipboard.js";
import type { ClipboardOutcome } from "../lib/clipboard.js";

/**
 * Copy-out with one failure sentence and one reset timer (PG-22).
 *
 * The caller names the control that was copied so a list of copy buttons each
 * confirms itself; a boolean surface reads `copiedKey !== null`. Failures go to
 * the feature's own error channel rather than a new live-region sentence — the
 * announcer has exactly four sentences and a fifth was refused (PG-23), while
 * `role="alert"` already reports this one.
 */

const DEFAULT_RESET_MS = 1500;

export type UseClipboardCopyOptions = {
  /** The feature's error surface; receives exactly the owner's two sentences. */
  onError: (message: string) => void;
  /** How long a control stays confirmed. */
  resetMs?: number;
};

export type ClipboardCopy<K extends string> = {
  copiedKey: K | null;
  copyText: (key: K, text: string) => Promise<boolean>;
  copyImage: (key: K, blob: Blob) => Promise<boolean>;
};

function failureMessage(outcome: ClipboardOutcome): string {
  return outcome === "unavailable"
    ? CLIPBOARD_UNAVAILABLE_MESSAGE
    : CLIPBOARD_COPY_FAILED_MESSAGE;
}

/** `K` is the surface's own control identity — a mode, a row id, a color id. */
export default function useClipboardCopy<K extends string = string>({
  onError,
  resetMs = DEFAULT_RESET_MS,
}: UseClipboardCopyOptions): ClipboardCopy<K> {
  const [copiedKey, setCopiedKey] = useState<K | null>(null);

  useEffect(() => {
    if (copiedKey === null) {
      return undefined;
    }

    const timeout = setTimeout(() => setCopiedKey(null), resetMs);
    return () => clearTimeout(timeout);
  }, [copiedKey, resetMs]);

  const settle = (outcome: ClipboardOutcome, key: K): boolean => {
    if (outcome !== "copied") {
      onError(failureMessage(outcome));
      return false;
    }

    setCopiedKey(key);
    return true;
  };

  return {
    copiedKey,
    copyText: async (key, text) =>
      text ? settle(await copyTextToClipboard(text), key) : false,
    copyImage: async (key, blob) => settle(await copyImageToClipboard(blob), key),
  };
}
