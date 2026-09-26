import { expect, type Page } from "@playwright/test";

/**
 * Upload a file through the tool's own UI path.
 *
 * Preferred: click a visible user-facing trigger ("Upload", "Choose",
 * "Browse", "Drop", "Replace", …) and answer the resulting file chooser —
 * this exercises the same code path a user does and never guesses the input
 * by DOM index (the Phase 23 lesson: background-remover gains a second
 * file input after the background-mode selection).
 *
 * Fallback: setInputFiles on the first `input[type=file]` (hidden inputs
 * accept this) for surfaces whose trigger is a dropzone without button role.
 */
export async function uploadImage(
  page: Page,
  filePath: string,
  options: { triggerName?: string } = {},
): Promise<void> {
  const triggerPattern = options.triggerName
    ? new RegExp(options.triggerName, "i")
    : /^(upload|choose|browse|select|drop|replace|open|add)/i;

  const buttons = page.getByRole("button", { name: triggerPattern });
  const trigger = buttons.first();
  if ((await buttons.count()) > 0 && (await trigger.isVisible())) {
    try {
      const [chooser] = await Promise.all([
        page.waitForEvent("filechooser", { timeout: 5_000 }),
        trigger.click(),
      ]);
      await chooser.setFiles(filePath);
      return;
    } catch {
      // Chrome can silently reject input.showPicker() (its promise is not
      // covered by the app's sync try/catch), leaving no chooser open.
      // Fall through to the direct-input path instead of hanging.
    }
  }

  const input = page.locator('input[type="file"]').first();
  await expect(input).toBeAttached();
  await input.setInputFiles(filePath);
}
