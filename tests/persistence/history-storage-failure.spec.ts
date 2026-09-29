import { expect, test } from "@playwright/test";
import { appUrl, realErrors, trackErrors } from "../helpers/app";
import { expectDownload } from "../helpers/downloads";

// Storage quota is the realistic failure mode for edit history. The original
// hook swallowed a rejected write behind a nested `// give up` catch, so the
// caller kept believing the entry was saved. B8-1 replaced that with an
// honest surface: the entry stays usable in memory and the panel says the
// entry will not survive a reload.

const ENTRY_TEXT = "Storage failure thumbnail";

test.describe("edit history storage failure (thumbnail creator)", () => {
  test("a rejected localStorage write warns instead of pretending to save", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const errors = trackErrors(page);

    await page.addInitScript(() => {
      const original = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key: string, value: string) {
        if (String(key).startsWith("imggen_history_")) {
          throw new DOMException("quota exhausted", "QuotaExceededError");
        }
        return original.call(this, key, value);
      };
    });

    await page.goto(appUrl("/thumbnail-creator"));
    await page.getByPlaceholder("Enter your title text...").fill(ENTRY_TEXT);

    await expectDownload(
      page,
      () => page.getByRole("button", { name: "PNG", exact: true }).click(),
      { extension: "png" },
    );

    const historyButton = page.getByRole("button", { name: /History/ });
    await expect(
      historyButton,
      "the entry stays usable in memory, so the panel is not disabled",
    ).toBeEnabled();
    await historyButton.click();

    await expect(
      page.locator("div.z-50").getByText(/could not be saved/),
    ).toBeVisible();
    await expect(page.locator("div.z-50").getByText(ENTRY_TEXT)).toBeVisible();

    const stored = await page.evaluate(
      () => localStorage.getItem("imggen_history_thumbnail"),
    );
    expect(stored, "nothing was persisted").toBeNull();

    expect(realErrors(errors)).toEqual([]);
  });
});
