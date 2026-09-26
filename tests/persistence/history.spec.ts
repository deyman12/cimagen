import { expect, test } from "@playwright/test";
import { appUrl, realErrors, trackErrors } from "../helpers/app";
import { expectDownload } from "../helpers/downloads";

// History persistence: exports call saveEntry(...) which writes
// localStorage key `imggen_history_thumbnail` (useEditHistory). Entries must
// survive a full page reload and restore state into the editor.

const ENTRY_TEXT = "Browser test thumbnail";

test.describe("history persistence (thumbnail creator)", () => {
  test("export persists an entry that survives reload and restores", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const errors = trackErrors(page);
    await page.goto(appUrl("/thumbnail-creator"));

    // Start from a clean slate: other tools' history is untouched, but
    // re-runs must not be confused by a previous run of THIS test.
    await page.evaluate(() => localStorage.removeItem("imggen_history_thumbnail"));
    await page.reload();

    await page.getByPlaceholder("Enter your title text...").fill(ENTRY_TEXT);

    await expectDownload(
      page,
      () => page.getByRole("button", { name: "PNG", exact: true }).click(),
      { extension: "png" },
    );

    // The disabled "History" shell becomes an openable panel with a count.
    // Scope entry assertions to the floating panel (div.z-50) — the same
    // text also lives in the editor textarea.
    const historyButton = page.getByRole("button", { name: /History/ });
    await expect(historyButton).toBeEnabled();
    await historyButton.click();
    const historyPanel = page.locator("div.z-50");
    await expect(historyPanel.getByText("Edit History")).toBeVisible();
    await expect(historyPanel.getByText(ENTRY_TEXT)).toBeVisible();

    // Full reload — panel state is gone, storage is not.
    await page.reload();
    await expect(historyButton).toBeEnabled();
    await historyButton.click();
    await expect(page.locator("div.z-50").getByText(ENTRY_TEXT)).toBeVisible();

    const stored = await page.evaluate(
      () => localStorage.getItem("imggen_history_thumbnail"),
    );
    expect(stored).toContain(ENTRY_TEXT);

    // Restore puts the saved text back into the editor.
    const entryRow = page
      .locator("div.z-50")
      .getByText(ENTRY_TEXT)
      .locator("xpath=ancestor::div[contains(@class,'rounded-lg')][1]");
    await entryRow.getByTitle("Restore").click({ force: true });
    await expect(
      page.getByPlaceholder("Enter your title text..."),
    ).toHaveValue(ENTRY_TEXT);

    expect(realErrors(errors)).toEqual([]);
  });
});
