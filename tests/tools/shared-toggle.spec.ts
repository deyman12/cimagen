import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  appUrl,
  autoDownloadModels,
  realErrors,
  trackErrors,
  FIXTURES,
} from "../helpers/app";
import { uploadImage } from "../helpers/upload";

/**
 * IN-01 `shared/ui/Toggle` — the rendered contract of the canonical switch,
 * measured at both product surfaces that use it.
 *
 * The unit file (`tests/unit/toggle-single-source.test.ts`) proves the shared
 * control is byte-identical to the two clones it replaces. That is equivalence
 * with the *past*. What only this layer can prove is that the control behaves
 * as a switch in a real browser, at both routes:
 *
 * 1. it is reachable **by its own text** — a `<button role="switch">` takes its
 *    accessible name from its content, which is why this family never needed
 *    the `htmlFor` fix the slider family did (`reports/53`);
 * 2. it **reports its state** through `aria-checked`, in both directions;
 * 3. the **disabled limb** is real at both routes — `disabled={fullPage}` here,
 *    `disabled={!hasImage}` at the upscaler — and refuses the control through
 *    the native attribute, through React's own disabled-element rule, and
 *    through the handler guard (see `dispatchClick` for what that means);
 * 4. the state is **visible**, not only announced: the knob travels.
 *
 * Deliberately *not* re-asserted here: what each switch changes in the exported
 * raster. `html-to-image.spec.ts` already pins the device frame at 2x18 px per
 * axis, the shadow band and the zero-chrome viewport, all through real
 * downloads — that is the consumer's contract, not the control's.
 */

const switchOf = (page: Page, name: RegExp): Locator =>
  page.getByRole("switch", { name });

/** The knob: the track's own child span, i.e. the last span inside the button. */
const knobOf = (control: Locator): Locator => control.locator("span").last();

const TRANSFORM_ON = "matrix(1, 0, 0, 1, 22, 0)";
const TRANSFORM_OFF = "matrix(1, 0, 0, 1, 2, 0)";

async function openFragmentMode(page: Page, markup: string): Promise<void> {
  await page.goto(appUrl("/html-to-image"));
  const markupBox = page.getByLabel("HTML Markup");
  await expect(markupBox).toBeVisible();
  await markupBox.fill(markup);
}

const RED_BLOCK = '<div style="width:120px;height:120px;background:#ff0000"></div>';

/**
 * The strongest click the surface can produce that is *not* a user gesture.
 *
 * Measured, not assumed: a dispatched `MouseEvent("click")` on a disabled
 * switch does reach the document (2/2 arrivals) and the identical dispatch on
 * the same switch once it is enabled does flip it — so the browser is not
 * swallowing the event. What stops it is React's own rule that a disabled form
 * element fires no mouse event. Consequence, and the honest scope of this leg:
 * the control's internal `if (!disabled)` guard is **unreachable through any
 * click path** — TGL-d removed it and every test stayed green, which is a
 * property of the stack, not a weak test.
 *
 * Kept anyway, because it pins the *outcome* (a disabled switch does not move,
 * by whatever mechanism) and because that guard becomes the only enforcement
 * the moment a variant keeps `aria-disabled` but drops the native attribute.
 */
async function dispatchClick(control: Locator): Promise<void> {
  await control.evaluate((node) => {
    node.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
}

test.describe("shared Toggle at the html-to-image surface", () => {
  test("all three switches are named by their own text and report their state", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const errors = trackErrors(page);
    await openFragmentMode(page, RED_BLOCK);

    // One control per label, reached by accessible name only.
    const fullPage = switchOf(page, /Full Page/);
    const deviceFrame = switchOf(page, /Device Frame/);
    const shadow = switchOf(page, /Shadow/);

    await expect(fullPage).toHaveCount(1);
    await expect(deviceFrame).toHaveCount(1);
    await expect(shadow).toHaveCount(1);

    // The family's shipped defaults, read at the surface rather than assumed:
    // `DEFAULT_HTML_TO_IMAGE_SETTINGS` is `deviceFrame: false, shadow: true,
    // fullPage: false` (`htmlConstants.ts:137`), and the first two of those are
    // not the same answer, which is what makes this arm worth having — a
    // control that always reported `true` would pass a one-value test.
    await expect(fullPage).toHaveAttribute("aria-checked", "false");
    await expect(deviceFrame).toHaveAttribute("aria-checked", "false");
    await expect(shadow).toHaveAttribute("aria-checked", "true");

    // Both directions of the report, through a real click.
    await deviceFrame.click();
    await expect(deviceFrame).toHaveAttribute("aria-checked", "true");
    await deviceFrame.click();
    await expect(deviceFrame).toHaveAttribute("aria-checked", "false");

    // The state is visible as well as announced.
    await deviceFrame.click();
    await expect(knobOf(deviceFrame)).toHaveCSS("transform", TRANSFORM_ON);
    await deviceFrame.click();
    await expect(knobOf(deviceFrame)).toHaveCSS("transform", TRANSFORM_OFF);
    expect(realErrors(errors)).toEqual([]);
  });

  test("the accessible name carries the description too, so an exact-name lookup misses", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    trackErrors(page);
    await openFragmentMode(page, RED_BLOCK);

    // Recorded, not asserted as a goal: the description span lives inside the
    // button, so it is part of the computed name ("Device Frame Wrap the
    // capture inside a browser-style presentation frame."). Every existing
    // locator in this route reaches the control with a pattern for that reason.
    // A strict name match therefore fails — measured here so the fact is a
    // test result and not a comment nobody ran.
    await expect(
      page.getByRole("switch", { name: "Device Frame", exact: true }),
    ).toHaveCount(0);
    await expect(
      page.getByRole("switch", { name: "Device Frame" }),
    ).toHaveCount(1);

    // …and the full computed name, so the shape of the string is pinned rather
    // than inferred from the pattern that happens to match it.
    const name = await switchOf(page, /Device Frame/).evaluate((node) =>
      // aria-name computation is not exposed; the button's own text content is
      // the input to it, and it is exactly these two spans.
      (node.textContent ?? "").trim(),
    );
    expect(name).toBe(
      "Device FrameWrap the capture inside a browser-style presentation frame.",
    );
  });

  test("Full Page disables the two chrome switches — by attribute, and the state refuses to move", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const errors = trackErrors(page);
    await openFragmentMode(page, RED_BLOCK);

    const deviceFrame = switchOf(page, /Device Frame/);
    const shadow = switchOf(page, /Shadow/);
    const fullPage = switchOf(page, /Full Page/);

    // Enabled limb first: aria-disabled="false" is rendered, not absent.
    await expect(deviceFrame).toHaveAttribute("aria-disabled", "false");
    await expect(deviceFrame).toBeEnabled();

    await fullPage.click();

    await expect(deviceFrame).toBeDisabled();
    await expect(shadow).toBeDisabled();
    await expect(deviceFrame).toHaveAttribute("aria-disabled", "true");
    await expect(shadow).toHaveAttribute("aria-disabled", "true");

    // The state a disabled control reports is its own, unchanged: Shadow was on
    // and stays on behind the gate, Device Frame was off and stays off. That
    // asymmetry is the point of `disabled` on a switch rather than a hidden or
    // reset control — the setting survives the gate, it just cannot be edited.
    await expect(shadow).toHaveAttribute("aria-checked", "true");
    await expect(deviceFrame).toHaveAttribute("aria-checked", "false");

    // And the outcome holds under the strongest input available: a dispatched
    // click, which is not suppressed by the browser's activation rules.
    await dispatchClick(shadow);
    await dispatchClick(deviceFrame);
    await expect(shadow).toHaveAttribute("aria-checked", "true");
    await expect(deviceFrame).toHaveAttribute("aria-checked", "false");

    await fullPage.click();
    await expect(deviceFrame).toBeEnabled();
    await expect(deviceFrame).toHaveAttribute("aria-disabled", "false");
    expect(realErrors(errors)).toEqual([]);
  });
});

test.describe("shared Toggle at the image-upscaler surface", () => {
  test("before an image, both switches are disabled and still report on; after one, they take a click", async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const errors = trackErrors(page);
    await page.goto(appUrl("/image-upscaler"));
    // The preview job this upload starts now waits on the model-download dialog,
    // and the dialog is modal — it would intercept the switch clicks below.
    const consent = autoDownloadModels(page);

    const preserveEdges = switchOf(page, /Preserve Edges/);
    const adaptiveSharpen = switchOf(page, /Adaptive Sharpen/);
    await expect(preserveEdges).toHaveCount(1);
    await expect(adaptiveSharpen).toHaveCount(1);

    // `disabled={!hasImage}` at both call sites — the empty-state limb, which
    // html-to-image never exercises. Both switches ship **on**
    // (`DEFAULT_UPSCALER_SETTINGS`, `imageUpscalerConstants.ts:39`), so this
    // also pins that a disabled switch still reports its real state instead of
    // reading as off.
    await expect(preserveEdges).toBeDisabled();
    await expect(adaptiveSharpen).toBeDisabled();
    await expect(preserveEdges).toHaveAttribute("aria-checked", "true");
    await expect(adaptiveSharpen).toHaveAttribute("aria-checked", "true");

    await uploadImage(page, FIXTURES.smallImage);

    await expect(preserveEdges, "upload opens the same two switches").toBeEnabled();
    await expect(adaptiveSharpen).toBeEnabled();

    await adaptiveSharpen.click();
    await expect(adaptiveSharpen).toHaveAttribute("aria-checked", "false");
    await expect(knobOf(adaptiveSharpen)).toHaveCSS("transform", TRANSFORM_OFF);

    await adaptiveSharpen.click();
    await expect(adaptiveSharpen).toHaveAttribute("aria-checked", "true");
    await expect(knobOf(adaptiveSharpen)).toHaveCSS("transform", TRANSFORM_ON);

    // The other switch is independent state, not one shared boolean.
    await preserveEdges.click();
    await expect(preserveEdges).toHaveAttribute("aria-checked", "false");
    await expect(adaptiveSharpen).toHaveAttribute("aria-checked", "true");

    console.log(`consent dialogs on this route: ${await consent.drain()}`);
    expect(realErrors(errors)).toEqual([]);
  });
});
