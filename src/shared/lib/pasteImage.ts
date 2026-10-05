/**
 * The paste door for image intakes (PG-06).
 *
 * A drop carries its payload on `event.dataTransfer.files`; a paste carries the
 * same shape on `event.clipboardData.files`. This module reads that payload and
 * decides one more thing — whether the page was asking for text. Everything
 * else stays with `useImageFileInput`: a pasted file goes through the same
 * validator, size cap and rejection sentence as a dropped or picked one.
 *
 * It is deliberately not in `clipboard.ts`. That file owns the clipboard *write*
 * and answers "did the write land?"; this one reads an event and answers "which
 * file did the user hand me?" — the surface's other half, but not the same API.
 */

/** The file the user pasted, or null when the clipboard held no file. */
export function imageFromPaste(event: ClipboardEvent): File | null {
  return event.clipboardData?.files[0] ?? null;
}

/**
 * True when the paste landed in a field the user is typing into. Ctrl+V there
 * must insert text — or whatever that field's own paste does — and must never
 * be read as "add an image".
 */
export function isEditableTarget(target: EventTarget | null): boolean {
  // Duck-typed rather than `instanceof Element`: the unit layer runs without a
  // DOM and this predicate is pure enough to test there.
  const node = target as {
    tagName?: unknown;
    isContentEditable?: unknown;
  } | null;
  if (typeof node?.tagName !== "string") return false;
  if (node.isContentEditable === true) return true;
  return ["INPUT", "TEXTAREA", "SELECT"].includes(node.tagName.toUpperCase());
}
