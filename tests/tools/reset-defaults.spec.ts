import { expect, test, type Page, type Locator } from "@playwright/test";
import { appUrl, realErrors, trackErrors } from "../helpers/app";

/**
 * PG-05: reset-to-defaults, observed on the panel it was built for.
 *
 * `tests/unit/reset-single-source.test.ts` guards ownership — which features may
 * word their own reset, which ones bypass the primitive. It cannot see the thing
 * the item was actually opened for: whether pressing the control puts *this*
 * panel back. So every arm here drives a real route, changes a real control and
 * reads the panel again.
 *
 * The eleven routes are walked inside single tests rather than one test each.
 * That is deliberate: PG-25 measured the suite's page boot as load-sensitive, and
 * eleven browser boots for one contract would be a test of the runner.
 *
 * Two arms exist because the measurement found two distinct ways this could be
 * half-true (`reports/94` §3–§4):
 *
 * - a reset that restores sliders but leaves a checkbox, or
 * - a reset that restores the settings object but leaves panel state that lives
 *   *beside* it — line-art's quick-mode chip, which is not a setting and would
 *   otherwise keep glowing over default values.
 */

type Panel = {
  route: string;
  /** The heading the card is found by — background-remover says otherwise. */
  heading: RegExp;
};

const PANELS: Panel[] = [
  { route: "image-to-line-art", heading: /^Settings$/ },
  { route: "image-to-ascii", heading: /^Settings$/ },
  { route: "image-to-pixel", heading: /^Settings$/ },
  { route: "image-to-ansi-art", heading: /^Settings$/ },
  { route: "image-to-emoji-mosaic", heading: /^Settings$/ },
  { route: "color-palette-extractor", heading: /^Settings$/ },
  { route: "image-upscaler", heading: /^Settings$/ },
  { route: "background-remover", heading: /^Removal Settings$/ },
  { route: "face-blur", heading: /^Settings$/ },
  { route: "pdf-converter", heading: /^Settings$/ },
  { route: "lowres-generator", heading: /^Settings$/ },
];

const settingsCard = (page: Page, heading: RegExp): Locator =>
  page
    .getByRole("heading", { name: heading })
    .first()
    .locator("xpath=ancestor::div[contains(concat(' ', normalize-space(@class), ' '), ' rounded-xl ')][1]");

const resetButton = (card: Locator): Locator =>
  card.getByRole("button", { name: "Reset", exact: true });

/** Every value a resettable control can hold, in DOM order. */
const panelState = async (card: Locator): Promise<string> =>
  card.evaluate((el) =>
    [...el.querySelectorAll('input[type="range"], input[type="checkbox"]')]
      .map((node) => {
        const input = node as HTMLInputElement;
        return input.type === "checkbox"
          ? `c${input.checked ? 1 : 0}`
          : `r${input.value}`;
      })
      .join(","),
  );

/**
 * One step in whichever direction the control can still go. A panel that opens
 * with a slider on its maximum would otherwise fail an arm that assumes
 * ArrowRight, and the failure would be about the test, not the reset.
 */
const nudgeSlider = async (slider: Locator): Promise<void> => {
  const atTop = await slider.evaluate((node) => {
    const input = node as HTMLInputElement;
    return Number(input.value) >= Number(input.max);
  });
  await slider.focus();
  await slider.press(atTop ? "ArrowLeft" : "ArrowRight");
};

/**
 * A checkbox in these cards is a row: the `<label>` wraps the input and takes
 * the click, so the input itself is not the click target. Driving the row is
 * both what a user does and the only thing that works on every card.
 */
const checkboxRow = (card: Locator): Locator =>
  card.locator('label:has(input[type="checkbox"]:not([disabled]))').first();

test.describe("reset to defaults", () => {
  test("every adopting panel starts clean, goes dirty on a slider and comes back", async ({
    page,
  }) => {
    const errors = trackErrors(page);

    for (const panel of PANELS) {
      await page.goto(appUrl(`/${panel.route}`));
      const card = settingsCard(page, panel.heading);
      await expect(card, `${panel.route}: the settings panel mounts`).toBeVisible();

      const reset = resetButton(card);
      await expect(
        reset,
        `${panel.route}: exactly one reset control in the card`,
      ).toHaveCount(1);
      await expect(
        reset,
        `${panel.route}: a panel nobody has touched is not dirty`,
      ).toBeDisabled();

      const start = await panelState(card);
      const sliders = card.locator('input[type="range"]:not([disabled])');
      await expect(
        sliders.first(),
        `${panel.route}: the panel has a live slider to move`,
      ).toBeVisible();
      await nudgeSlider(sliders.first());

      await expect(
        reset,
        `${panel.route}: moving a slider makes the panel dirty`,
      ).toBeEnabled({ timeout: 5_000 });

      await reset.click();

      await expect
        .poll(() => panelState(card), {
          message: `${panel.route}: the values come back to the mounted defaults`,
        })
        .toBe(start);
      await expect(
        reset,
        `${panel.route}: a panel that is back on defaults reads clean`,
      ).toBeDisabled();
    }

    expect(realErrors(errors), "no page errors while resetting").toEqual([]);
  });

  /**
   * The slider arm above would stay green if a checkbox were resettable in the
   * model but not in the view, because both live in one object. This drives the
   * other key type on the panels that have it.
   */
  test("a checkbox counts as dirty and goes back too", async ({ page }) => {
    const errors = trackErrors(page);

    for (const panel of PANELS) {
      await page.goto(appUrl(`/${panel.route}`));
      const card = settingsCard(page, panel.heading);
      const boxes = card.locator('input[type="checkbox"]:not([disabled])');
      if ((await boxes.count()) === 0) continue;

      const reset = resetButton(card);
      const start = await panelState(card);

      await checkboxRow(card).click();
      await expect(
        reset,
        `${panel.route}: a checkbox is a setting, so it makes the panel dirty`,
      ).toBeEnabled({ timeout: 5_000 });

      await reset.click();
      await expect
        .poll(() => panelState(card), {
          message: `${panel.route}: the checkbox comes back with the rest`,
        })
        .toBe(start);
      await expect(reset, `${panel.route}: clean again`).toBeDisabled();
    }

    expect(realErrors(errors)).toEqual([]);
  });

  /**
   * The half-reset this item was at risk of building. A quick mode writes ten
   * settings *and* lights a chip; the chip is not in the settings object, so a
   * reset that only reaches the object would leave the panel claiming "Sketch"
   * over default values. `onResetSettings` is line-art's wrapper, and this is the
   * arm that says the wrapper still works.
   */
  test("resetting line art also steps off the quick mode", async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto(appUrl("/image-to-line-art"));
    const card = settingsCard(page, /^Settings$/);
    const reset = resetButton(card);
    // The badge is rendered between the mode's name and its description, so the
    // chip's accessible name is "SketchActiveSofter hand-drawn…" — a substring
    // match, not a suffix.
    const activeChip = page.getByRole("button", { name: /Active/ });

    const start = await panelState(card);
    expect(
      await activeChip.count(),
      "no quick mode is active on a fresh panel",
    ).toBe(0);

    await page.getByRole("button", { name: /^Sketch/ }).click();
    await expect(
      activeChip,
      "applying a quick mode marks it active",
    ).toHaveCount(1);
    await expect(reset, "and the panel is dirty").toBeEnabled({ timeout: 5_000 });

    await reset.click();

    await expect
      .poll(() => panelState(card))
      .toBe(start);
    await expect(
      activeChip,
      "the reset leaves no quick mode claimed",
    ).toHaveCount(0);
    await expect(reset).toBeDisabled();

    expect(realErrors(errors)).toEqual([]);
  });

  /**
   * PG-27: the cropper's transform control used to be a six-of-fifteen-key reset
   * labelled with the bare panel word `Reset`, so a user who moved a checkbox in
   * the card and pressed it saw nothing happen and the word lied (`reports/94` §4
   / `reports/99`). It is now honestly named `Reset view`. This arm proves the
   * rename is real (the bare word is gone from the card) and that the scoped
   * control still leaves a setting it never claimed — which is fine, because its
   * label now says as much. If the control ever starts restoring
   * `DEFAULT_CROP_SETTINGS` the whole exemption is stale and it owes the shared
   * `ResetSettingsButton`; the enabled-state arms above would then apply.
   */
  test("the cropper's reset says what it covers and leaves the rest", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await page.goto(appUrl("/advanced-cropper"));
    const card = settingsCard(page, /^Settings$/);
    await expect(card, "the cropper has a settings card").toBeVisible();

    await expect(
      card.getByRole("button", { name: "Reset", exact: true }),
      "PG-27: no bare whole-panel `Reset` lives in the cropper card anymore",
    ).toHaveCount(0);

    const boxes = card.locator('input[type="checkbox"]:not([disabled])');
    await expect(
      boxes.first(),
      "the card holds real settings",
    ).toBeVisible();

    const start = await panelState(card);
    await checkboxRow(card).click();
    const changed = await panelState(card);
    expect(
      changed,
      "a checkbox in the card is a setting that can be moved",
    ).not.toBe(start);

    await card.getByRole("button", { name: "Reset view", exact: true }).click();
    expect(
      await panelState(card),
      "and `Reset view` leaves it where it is — a transform reset, honestly named",
    ).toBe(changed);

    expect(realErrors(errors)).toEqual([]);
  });

  /**
   * The enabled state is the button's only claim about the panel, so a preset
   * whose values happen to *be* the defaults must not light it. Otherwise
   * "there is something to undo" stops being true, which is the failure mode
   * `reports/94` §3 found on the other side: a panel that never reads dirty.
   */
  test("a quick mode's dirty claim matches the values on the panel", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await page.goto(appUrl("/image-to-line-art"));
    const card = settingsCard(page, /^Settings$/);
    const reset = resetButton(card);
    const start = await panelState(card);

    await page.getByRole("button", { name: /^Stencil/ }).click();
    const afterPreset = await panelState(card);

    if (afterPreset === start) {
      await expect(
        reset,
        "a preset that lands on the defaults is not a change",
      ).toBeDisabled();
    } else {
      await expect(
        reset,
        "a preset that moves a value is a change",
      ).toBeEnabled({ timeout: 5_000 });

      await reset.click();
      await expect
        .poll(() => panelState(card), {
          message: "and resetting a preset goes back to the mounted defaults",
        })
        .toBe(start);
    }

    expect(realErrors(errors)).toEqual([]);
  });

  /**
   * PG-26's scoped reset, driven where a whole-panel arm could not reach it.
   * `bluearchive-logo` holds both the user's words and its tunables in one card,
   * so its `Reset` covers only the parameters. This is the split the old unit
   * exemption only asserted in source — here it is the observable behaviour:
   * typing text must *not* light the button, toggling a parameter must, and the
   * reset must put the parameter back while leaving the typed words on screen.
   * A whole-panel reset here would fail the last assertion, which is the point.
   */
  test("bluearchive-logo resets its layout but never the user's text", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await page.goto(appUrl("/bluearchive-logo"));
    const card = settingsCard(page, /^Settings$/);
    await expect(card, "the settings card mounts").toBeVisible();

    const reset = resetButton(card);
    await expect(reset, "exactly one reset control in the card").toHaveCount(1);
    await expect(reset, "a panel nobody has touched is not dirty").toBeDisabled();

    // PG-36 attached the card's captions, so the word field is reached by name.
    const leftText = card.getByLabel("Left Text", { exact: true });
    await leftText.fill("Typed by me");
    await expect(
      reset,
      "authored text is not a parameter, so typing does not make the panel dirty",
    ).toBeDisabled();

    await checkboxRow(card).click();
    await expect(
      reset,
      "toggling transparent mode is a parameter, so it does",
    ).toBeEnabled({ timeout: 5_000 });

    await reset.click();
    await expect(
      card.locator('input[type="checkbox"]').first(),
      "the parameter comes back",
    ).not.toBeChecked();
    await expect(reset, "clean again").toBeDisabled();
    await expect(
      leftText,
      "and the user's words survive the reset — a whole-panel reset would not",
    ).toHaveValue("Typed by me");

    expect(realErrors(errors)).toEqual([]);
  });
});
