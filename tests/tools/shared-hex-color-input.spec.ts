import { expect, test } from "@playwright/test";
import { appUrl, realErrors, trackErrors } from "../helpers/app";

// PG-28: the companion hex box beside a colour swatch is one shared control
// (`src/shared/ui/HexColorInput.tsx`) that owns the commit rule. Only the browser
// can show what the census actually broke, because every case is about what
// happens *while a person types*: the two app-icon boxes wrote the raw keystroke
// straight into state (`#f`, `#12`, `#gggggg` were all storable until the renderer
// disagreed, and state is what export reads), and thumbnail-creator guarded the
// shape but committed nothing on blur and let an incomplete `#12` sit in state.
//
// thumbnail-creator is the driven route: its settings card renders on load, and
// its one `input[type="color"]` swatch is a committed-state oracle — the swatch
// can only ever hold a complete hex, so reading it back tells us exactly what
// reached state without any upload or export. `#020617` is PRESET_COLORS[0], the
// card's default.

const hexBox = (page: import("@playwright/test").Page) =>
  page.getByLabel("Background colour hex", { exact: true });

// The swatch that mirrors whatever committed; Playwright reads colour inputs as
// lowercase 6-digit hex, which is exactly the shape the normaliser emits.
const swatch = (page: import("@playwright/test").Page) =>
  page.locator('input[type="color"]');

test.describe("shared hex colour input", () => {
  test("the box names itself and reflects the committed colour", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await page.goto(appUrl("/thumbnail-creator"));

    await expect(hexBox(page), "one hex box, named (it had no accessible name)").toHaveCount(
      1,
    );
    await expect(hexBox(page)).toHaveValue("#020617");
    expect(
      await swatch(page).inputValue(),
      "the swatch holds the same committed colour",
    ).toBe("#020617");

    expect(realErrors(errors), "no page errors on load").toEqual([]);
  });

  test("a complete hex commits live, so the swatch moves before any blur", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await page.goto(appUrl("/thumbnail-creator"));

    await hexBox(page).fill("#00ff00");
    await expect(
      swatch(page),
      "the draft commits on change, so the preview tracks typing",
    ).toHaveValue("#00ff00");
    await expect(hexBox(page), "and the box still shows what was typed").toHaveValue(
      "#00ff00",
    );

    expect(realErrors(errors), "no page errors while typing a valid hex").toEqual([]);
  });

  test("an incomplete draft commits nothing and is discarded on blur", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await page.goto(appUrl("/thumbnail-creator"));

    // `#12` matched the old thumbnail shape-guard and reached state; here it is a
    // draft the box shows but the swatch — the committed value — never adopts.
    await hexBox(page).fill("#12");
    await expect(hexBox(page), "the box keeps the in-progress draft").toHaveValue("#12");
    expect(
      await swatch(page).inputValue(),
      "but an incomplete draft never commits",
    ).toBe("#020617");

    await hexBox(page).blur();
    await expect(
      hexBox(page),
      "blur without a real hex restores the committed colour",
    ).toHaveValue("#020617");
    expect(await swatch(page).inputValue(), "and the swatch never moved").toBe(
      "#020617",
    );

    expect(realErrors(errors), "no page errors around the discarded draft").toEqual(
      [],
    );
  });

  test("garbage commits nothing and is discarded on blur", async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto(appUrl("/thumbnail-creator"));

    // Commit a known marker first, then type something no colour can be.
    await hexBox(page).fill("#ff0000");
    await hexBox(page).blur();
    expect(await swatch(page).inputValue(), "the marker commits").toBe("#ff0000");

    await hexBox(page).fill("#gggggg");
    expect(
      await swatch(page).inputValue(),
      "invalid text never reaches the swatch",
    ).toBe("#ff0000");
    await hexBox(page).blur();
    await expect(
      hexBox(page),
      "blur drops the invalid draft back to the marker",
    ).toHaveValue("#ff0000");
    expect(await swatch(page).inputValue(), "state is untouched").toBe("#ff0000");

    expect(realErrors(errors), "no page errors around invalid input").toEqual([]);
  });

  test("#rgb shorthand and uppercase normalise on blur, never landing incomplete", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await page.goto(appUrl("/thumbnail-creator"));

    // `#abc` is not a full hex, so it is a draft — it must not commit live as a
    // broken value, but blur expands it to `#aabbcc` so the user is not reverted.
    await hexBox(page).fill("#abc");
    expect(
      await swatch(page).inputValue(),
      "the shorthand is held as a draft, not committed broken",
    ).toBe("#020617");
    await hexBox(page).blur();
    await expect(
      hexBox(page),
      "blur normalises #abc to #aabbcc",
    ).toHaveValue("#aabbcc");
    expect(await swatch(page).inputValue(), "and the swatch agrees").toBe("#aabbcc");

    // Uppercase commits live: the value written to state is normalised lowercase
    // (and the swatch reads it), while the focused box keeps the casing the person
    // typed until blur — the same "never snap over a mid-word draft" rule the
    // numeric owner follows.
    await hexBox(page).fill("#FF8800");
    await expect(hexBox(page), "the box keeps the typed draft until blur").toHaveValue(
      "#FF8800",
    );
    expect(
      await swatch(page).inputValue(),
      "but the value that committed is normalised lowercase",
    ).toBe("#ff8800");
    await hexBox(page).blur();
    await expect(
      hexBox(page),
      "blur settles the box onto the normalised value",
    ).toHaveValue("#ff8800");

    expect(realErrors(errors), "no page errors around normalisation").toEqual([]);
  });
});
