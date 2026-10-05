/**
 * One owner for putting a value on the clipboard (PG-22).
 *
 * Before this, eight sites in seven features each wrote their own failure
 * sentence, and two of them wrote none: a denied write surfaced as an uncaught
 * `NotAllowedError` and a button that stayed exactly where it was, so a failed
 * copy was indistinguishable from an ignored click. The outcome is returned as
 * a state rather than thrown so the caller cannot accidentally print a raw
 * browser exception (`/bluearchive-logo` did: `copyError.message` was checked
 * before the authored fallback, so the user was shown `denied`).
 */

/** The browser exposes no clipboard writer at all (insecure origin, old engine). */
export const CLIPBOARD_UNAVAILABLE_MESSAGE =
  "Clipboard access is not available in this browser.";

/** A writer exists and this attempt was refused. */
export const CLIPBOARD_COPY_FAILED_MESSAGE =
  "Clipboard access failed. Please try again.";

export type ClipboardOutcome = "copied" | "failed" | "unavailable";

export async function copyTextToClipboard(text: string): Promise<ClipboardOutcome> {
  if (typeof navigator.clipboard?.writeText !== "function") {
    return "unavailable";
  }

  try {
    await navigator.clipboard.writeText(text);
    return "copied";
  } catch (error) {
    console.error(error);
    return "failed";
  }
}

export async function copyImageToClipboard(
  blob: Blob,
): Promise<ClipboardOutcome> {
  if (
    typeof navigator.clipboard?.write !== "function" ||
    typeof ClipboardItem === "undefined"
  ) {
    return "unavailable";
  }

  try {
    await navigator.clipboard.write([
      new ClipboardItem({ "image/png": blob }),
    ]);
    return "copied";
  } catch (error) {
    console.error(error);
    return "failed";
  }
}
