import { expect, type Page } from "@playwright/test";

/**
 * Controls whose accessible name is real but whose click target is the *label*,
 * not the form element.
 *
 * `src/shared/ui/CreatorCheckbox.tsx` renders
 * `<label class="flex … cursor-pointer"><input type="checkbox" class="sr-only">…</label>`.
 * The input is what carries the accessible name, so `getByRole("checkbox")` finds
 * it — and then cannot click it: the label is painted over the 1×1 clipped input
 * and Playwright reports `<label …> intercepts pointer events` until the test
 * timeout (measured in the PG-31 run: `advanced-cropper` and `bluearchive-logo`
 * both burned 150 s on exactly this, and the same markup hides the option clicks
 * PG-25 records for `CreatorSelect`).
 *
 * A user clicks the labelled card. So that is what this does, and it then reads
 * the input's own `checked` state to prove the click landed on something that
 * toggles — a label click that hit a nested wrapper would otherwise be silent.
 */
export async function clickCheckboxLabel(
  page: Page,
  name: string | RegExp,
): Promise<void> {
  const label = page
    .locator('label:has(input[type="checkbox"])')
    .filter({ hasText: name });
  await expect(
    label,
    `exactly one checkbox card is labelled ${name}`,
  ).toHaveCount(1);
  const input = label.locator('input[type="checkbox"]');
  const was = await input.isChecked();

  await label.click();

  await expect(
    input,
    `clicking the ${name} card toggled its own checkbox (${was} → ${!was})`,
  ).toBeChecked({ checked: !was });
}
