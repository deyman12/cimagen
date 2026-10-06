import { expect, test, type Page } from "@playwright/test";
import { appUrl, FIXTURES, realErrors, trackErrors } from "../helpers/app";
import { uploadFile } from "../helpers/upload";

// PG-21 + PG-24. `tests/unit/color-field-single-source.test.ts` folds the 18
// migrated sites against `src/shared/ui/ColorField.tsx` and proves the wiring and
// the markup agree. Only the browser can prove the part the fold cannot see: that
// the caption the owner now attaches with `htmlFor` actually becomes the
// swatch's accessible name. The rendered census before this batch (`.scratch/
// s2p21`) found 19 colour inputs, 0 of them programmatically associated, and
// every one of them named by Chromium from its own hex value — `- textbox:
// "#ffffff"` — so assistive tech read 19 colour controls as numbers.
//
// Four routes are driven because they are the four shapes the census measured:
// cropper (a plain site behind a gate), meme (two swatches in one row, which is
// where a duplicated id would show up), background-remover (three swatches that
// had NO caption at all), watermark (four swatches disabled by an ancestor
// fieldset until an upload).

const swatches = (page: Page) => page.locator('input[type="color"]');

/**
 * The browser's own name computation for every swatch on the page, through
 * Playwright's aria snapshot of each element: `- textbox "Background"` once the
 * caption is attached, `- textbox: "#ffffff"` when the control has no name and
 * Chromium falls back to the value.
 */
async function names(page: Page): Promise<Array<string | null>> {
  const out: Array<string | null> = [];
  const total = await swatches(page).count();
  for (let i = 0; i < total; i += 1) {
    const line = ((await swatches(page).nth(i).ariaSnapshot()).trim().split(/\r?\n/)[0] ?? "");
    const quoted = /"([^"]*)"/.exec(line);
    out.push(quoted ? quoted[1]! : null);
  }
  return out;
}

/**
 * `CreatorSelect` keeps its panel mounted (opacity + pointer-events), so the
 * selected option's text exists twice: on the trigger and in the listbox. The
 * pair is scoped to the field's own select instead of matched by text alone.
 * PG-36 folded the caption into the trigger's accessible name and made the
 * caption a `<span>`, so the button is reached by label rather than by a
 * `<label>`'s following sibling.
 */
async function chooseBackgroundMode(page: Page, option: string): Promise<void> {
  const trigger = page.getByLabel("Background Output");
  await expect(trigger, "the background select is mounted").toBeVisible();
  await trigger.click();
  const opt = trigger
    .locator("xpath=..")
    .locator('[role="listbox"]')
    .getByRole("button", { name: option, exact: true });
  await expect(opt, `option "${option}"`).toBeVisible();
  await opt.click();
  await expect
    .poll(() => trigger.textContent(), { message: `"${option}" is selected` })
    .toContain(option);
}

test.describe("shared colour control", () => {
  test("the swatch is named by its caption, and the gate that hides it survives", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await page.goto(appUrl("/advanced-cropper"));

    // The card renders lazily; counting before the chunk lands measures an empty
    // column rather than a page with no swatches.
    await expect(swatches(page), "one swatch at rest").toHaveCount(1);
    await expect(swatches(page).first()).toHaveAccessibleName("Background");
    expect(await names(page), "no nameless swatch left on the route").toEqual([
      "Background",
    ]);

    // The gate is the `{!settings.transparentBackground && …}` block the fold
    // kept: checking "Transparent background" retires the whole field.
    await page.getByText("Transparent background", { exact: true }).click();
    await expect(swatches(page)).toHaveCount(0);

    expect(realErrors(errors), "no page errors while folding the field away").toEqual(
      [],
    );
  });

  test("two swatches in one row each answer to their own caption", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await page.goto(appUrl("/meme-generator"));
    await page.locator("main button:has(img)").first().click();
    await page.getByRole("button", { name: /Add Text Layer/ }).click();

    await expect(swatches(page), "Text Color and Stroke Color").toHaveCount(2);
    await expect(swatches(page).nth(0)).toHaveAccessibleName("Text Color");
    await expect(swatches(page).nth(1)).toHaveAccessibleName("Stroke Color");

    // The claim the unit fold cannot make: the name is in the accessibility tree,
    // so the control is addressable as itself rather than as a hex string.
    await expect(
      page.getByRole("textbox", { name: "Stroke Color", exact: true }),
      "the stroke swatch resolves by name",
    ).toHaveCount(1);

    // Value still reaches state: the swatch is the only writer here, and a
    // controlled `type="color"` cannot hold anything but a full hex.
    await swatches(page).nth(0).fill("#ff0000");
    await expect(swatches(page).nth(0)).toHaveValue("#ff0000");
    await expect(page.locator("canvas").first()).toBeVisible();

    expect(realErrors(errors), "no page errors while recolouring").toEqual([]);
  });

  test("the three swatches that had no caption are captioned", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await page.goto(appUrl("/background-remover"));
    await expect(
      page.getByText("Background Output", { exact: true }),
      "the settings card mounted",
    ).toBeVisible();

    // The mode select is the gate: at rest (Transparent PNG) the route shows no
    // swatch at all, which is the measurement PG-24 had wrong.
    await expect(swatches(page)).toHaveCount(0);

    await chooseBackgroundMode(page, "Solid color");
    await expect(swatches(page), "one swatch per solid mode").toHaveCount(1);
    await expect(swatches(page).first()).toHaveAccessibleName("Solid color");

    await chooseBackgroundMode(page, "Gradient");
    await expect(swatches(page), "two swatches per gradient mode").toHaveCount(2);
    expect(await names(page), "gradient stops are named apart").toEqual([
      "Gradient start",
      "Gradient end",
    ]);

    expect(realErrors(errors), "no page errors while switching background modes").toEqual(
      [],
    );
  });

  test("the four disabled swatches keep their names, and the upload enables them", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const errors = trackErrors(page);
    await page.goto(appUrl("/watermark-tool"));

    // Measured before the fold: these four exist at rest inside
    // `<fieldset disabled={!imageSrc}>` and are named by their hex value. The
    // upload does not create them, it only un-disables them.
    await expect(swatches(page), "four swatches at rest").toHaveCount(4);
    expect(await names(page)).toEqual([
      "Text Color",
      "Stroke Color",
      "Background Color",
      "Accent / Border",
    ]);
    for (let i = 0; i < 4; i += 1) {
      await expect(
        swatches(page).nth(i),
        `swatch ${i} is disabled by the fieldset`,
      ).toBeDisabled();
    }

    await uploadFile(page, FIXTURES.smallImage, { inputName: "base-images" });
    await expect(page.getByText("Upload a base image to enable")).toBeHidden();
    await expect(swatches(page)).toHaveCount(4);
    for (let i = 0; i < 4; i += 1) {
      await expect(swatches(page).nth(i), `swatch ${i} is live`).toBeEnabled();
    }

    // The fallback the owner now owns: "Accent / Border" showed #5c7cfa before
    // the fold because the call site passed it to a hand-rolled helper; it still
    // does, through `fallback`.
    await expect(swatches(page).nth(3)).toHaveValue("#5c7cfa");
    await expect(swatches(page).nth(0)).toHaveValue("#ffffff");

    expect(realErrors(errors), "no page errors around the upload").toEqual([]);
  });
});
