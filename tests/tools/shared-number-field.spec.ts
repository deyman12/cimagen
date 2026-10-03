import { expect, test } from "@playwright/test";
import { appUrl, realErrors, trackErrors } from "../helpers/app";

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
      "blur without a parseable draft restores the committed value"
    ).toHaveValue("40");

    expect(realErrors(errors), "no page errors around the empty state").toEqual([]);
  });
});
