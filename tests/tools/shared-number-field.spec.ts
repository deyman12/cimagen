import { expect, test } from "@playwright/test";
import { appUrl, FIXTURES, realErrors, trackErrors } from "../helpers/app";
import { uploadImage } from "../helpers/upload";

// IN-01 item 2 (Stage 1): the numeric field is one shared control.
// `tests/unit/number-field-contract.test.ts` folds the parse/clamp logic and the
// markup it must not change. Only the browser can show the three things the
// census said were actually broken, because all three are about what happens
// while a person types:
//
//   1. the field had no accessible name (the label was an unattached sibling),
//   2. `min`/`max` were advertised and never enforced on typed input,
//   3. `Number(v) || fallback` made an emptied field snap back to a magic number,
//      so it could not be corrected by hand.
//
// /bluearchive-logo is the migrated route (its per-feature clone was retired).

const xField = (page: import("@playwright/test").Page) =>
  page.getByLabel("X Offset", { exact: true });

test.describe("shared number field", () => {
  test("the field answers to its label, and each one is its own control", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await page.goto(appUrl("/bluearchive-logo"));

    await expect(
      xField(page),
      "one spinbutton is named by the visible label text",
    ).toHaveCount(1);
    await expect(
      page.getByLabel("Y Offset", { exact: true }),
      "the sibling field keeps its own name, not the first one's",
    ).toHaveCount(1);

    expect(await xField(page).inputValue(), "renders the committed value").not.toBe(
      "",
    );
    expect(realErrors(errors), "no page errors on load").toEqual([]);
  });

  test("a typed value out of range is refused on commit, not smuggled through", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await page.goto(appUrl("/bluearchive-logo"));

    // 500 is outside the declared -120..120; before this control the value went
    // straight into state, because a controlled input never clamps typing.
    await xField(page).fill("500");
    await xField(page).blur();
    await expect(
      xField(page),
      "blur brings the value back inside the advertised range",
    ).toHaveValue("120");

    await xField(page).fill("-400");
    await xField(page).blur();
    await expect(xField(page), "the floor is enforced too").toHaveValue("-120");

    expect(realErrors(errors), "no page errors while clamping").toEqual([]);
  });

  test("an intermediate keystroke stays typeable instead of jumping", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await page.goto(appUrl("/bluearchive-logo"));

    const field = xField(page);
    await field.click({ clickCount: 3 });
    // "-30" cannot be typed in a -120..120 box if "-" or "3" is clamped away on
    // every change event, which is what a clamp-on-change control would do.
    await field.pressSequentially("-3", { delay: 25 });
    await expect(field, "the draft is what the user typed").toHaveValue("-3");
    await field.pressSequentially("0", { delay: 25 });
    await expect(field, "and it completes to the intended value").toHaveValue(
      "-30",
    );

    await field.blur();
    await expect(field, "a valid value survives blur untouched").toHaveValue(
      "-30",
    );
    expect(realErrors(errors), "no page errors while typing").toEqual([]);
  });

  test("the field can be emptied, and emptying it does not invent a value", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await page.goto(appUrl("/bluearchive-logo"));

    const field = xField(page);
    await field.fill("40");
    await field.blur();
    await expect(field).toHaveValue("40");

    await field.click({ clickCount: 3 });
    await field.press("Delete");
    await expect(
      field,
      "clearing leaves an empty field, not the old `|| fallback` magic number",
    ).toHaveValue("");

    await field.blur();
    await expect(
      field,
      "blur without a parseable draft restores the committed value",
    ).toHaveValue("40");

    expect(realErrors(errors), "no page errors around the empty state").toEqual([]);
  });
});

// Batch 1 of the numeric family (`reports/54` §13): the four inline inputs in
// `image-to-ascii`'s render card, migrated onto the shared control with their
// bounds unchanged and their `Number(v) || fallback` guards removed. This route
// closes the gap report 54 named: the draft model was proven against the
// input's own value, never against a live preview the value drives. Here width
// is the renderer's own column count (`useAsciiRenderer.ts:26`), so a typed
// width is measurable in the output.

const numberFieldByLabel = (page: import("@playwright/test").Page, name: string) =>
  page.getByLabel(name, { exact: true });

/** `fixScaling` doubles the width: the viewport renders 2 * width columns. */
async function longestPreviewLine(
  page: import("@playwright/test").Page,
): Promise<number> {
  const text = await page.locator("pre").first().textContent();
  return (text ?? "")
    .split("\n")
    .reduce((longest, line) => Math.max(longest, line.length), 0);
}

test.describe("numeric batch — image-to-ascii", () => {
  test("the card's four numeric fields are four separate named controls", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await page.goto(appUrl("/image-to-ascii"));

    for (const [name, value] of [
      ["Size Width", "72"],
      ["Size Height", "48"],
      ["Scale X", "1"],
      ["Scale Y", "1"],
    ] as const) {
      await expect(
        numberFieldByLabel(page, name),
        `${name} is named by its own label`,
      ).toHaveCount(1);
      await expect(numberFieldByLabel(page, name)).toHaveValue(value);
    }

    expect(realErrors(errors), "no page errors on the migrated card").toEqual([]);
  });

  test("the bounds the card declares are the bounds the field enforces", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await page.goto(appUrl("/image-to-ascii"));

    const width = numberFieldByLabel(page, "Size Width");
    await width.fill("500");
    await width.blur();
    await expect(width, "max 240, enforced on commit").toHaveValue("240");

    await width.fill("2");
    await width.blur();
    await expect(width, "min 8, enforced on commit").toHaveValue("8");

    const scaleX = numberFieldByLabel(page, "Scale X");
    await scaleX.fill("9");
    await scaleX.blur();
    await expect(
      scaleX,
      "the scale pair keeps its own 0.1..3 range",
    ).toHaveValue("3");

    expect(realErrors(errors), "no page errors while clamping").toEqual([]);
  });

  test("the preview follows the draft, and an empty field commits nothing", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const errors = trackErrors(page);
    await page.goto(appUrl("/image-to-ascii"));
    await uploadImage(page, FIXTURES.smallImage);

    const width = numberFieldByLabel(page, "Size Width");
    const columns = () => longestPreviewLine(page);

    await expect
      .poll(columns, {
        message: "the default width 72 renders its own column count",
        timeout: 90_000,
      })
      .toBe(144);

    // No blur: the draft commits on change, so the preview moves while the
    // person is still typing — the behaviour the census said the tools rely on.
    await width.fill("100");
    await expect
      .poll(columns, {
        message: "the preview follows the typed width before any blur",
        timeout: 90_000,
      })
      .toBe(200);
    await expect(width, "the field still shows what was typed").toHaveValue("100");

    await width.click({ clickCount: 3 });
    await width.press("Delete");
    await expect(width, "clearing does not invent a value").toHaveValue("");
    expect(
      await columns(),
      "an unparseable draft never reaches the renderer",
    ).toBe(200);

    await width.blur();
    await expect(width, "blur restores the last committed value").toHaveValue(
      "100",
    );
    expect(await columns(), "and the preview is unchanged by that").toBe(200);

    expect(
      realErrors(errors),
      "no page errors while the preview follows typing",
    ).toEqual([]);
  });
});
