/**
 * Opens the native file chooser for a hidden `<input type="file">`.
 *
 * `showPicker()` is tried first; browsers reject it when the call is not
 * trusted (Chrome rejects async/deferred invocations), so fall back to a
 * plain `click()`. Single implementation of the former CQ-111 clone that was
 * copy-pasted across 22 feature hooks.
 */
export function openFilePicker(input: HTMLInputElement | null): void {
  if (!input) return;

  if (typeof input.showPicker === "function") {
    try {
      input.showPicker();
      return;
    } catch {
      // Fall through to click.
    }
  }

  input.click();
}
