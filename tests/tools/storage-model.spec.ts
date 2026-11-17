import { expect, test, type Page } from "@playwright/test";
import { appUrl, realErrors, trackErrors } from "../helpers/app";

/**
 * QL-4 (DEC-Q4-2) — `/storage-model` driven against the built app.
 *
 * `tests/unit/model-inventory.test.ts` proves the report module folds the
 * manifest and the vault correctly in Node. This file proves the page does it
 * with a real Cache Storage, a real network and a real click, which is the only
 * way to see the three things the unit layer cannot:
 *
 * 1. **The report is a reader, not a downloader.** DEC-Q4-1 forbids a fetch
 *    because a page was opened, and a storage report is exactly the kind of page
 *    that tempts one — "let me just check the size" is a request. Every request
 *    whose URL is model traffic is captured here, and opening the page must
 *    produce none.
 * 2. **A Download button quotes the bytes it moves.** The row's own size and the
 *    cost of the click are different numbers for a capability that `requires` a
 *    runtime: face-blur's weights are 229,746 B sitting on an 11,510,753 B
 *    MediaPipe WASM file. The label is checked against the wire, not against the
 *    manifest, so a fold that reintroduces the smaller number fails here.
 * 3. **Delete means the delete it says it means.** Removing one tool's model
 *    must not pull a runtime the other tool still uses, and an orphan from an
 *    older build must be counted in the headline it is listed under — the
 *    summary used to report 0 B one section above 11.5 MB of the same vault.
 *
 * The URLs are never hard-coded: the production build renames every `public/`
 * asset to a content-hashed name (`scripts/hashPublicAssets.js` rewrites the
 * string inside `src/`, and this file is not `src/`), so the spec learns names
 * from the app's own buttons and from Cache Storage after the fact.
 */

const VAULT_NAME = "cimagen-models-v1";
const LEDGER_KEY = "cimagen-model-vault-v1";

/** Model traffic — the only kind this page may not cause by being opened. */
const isModelUrl = (url: string): boolean =>
  /\/models\//.test(url) || /cdn\.jsdelivr\.net/.test(url);

interface Wire {
  urls: () => string[];
  bytes: () => Promise<number>;
}

/** Every successful model response, with the bytes it actually carried. */
function watchModelWire(page: Page): Wire {
  const seen: string[] = [];
  const counted: Promise<void>[] = [];
  let total = 0;

  page.on("response", (response) => {
    const url = response.url();
    if (!isModelUrl(url) || response.status() >= 400) return;
    seen.push(url);
    counted.push(
      (async () => {
        const header = await response.headerValue("content-length");
        if (header) {
          total += Number(header);
          return;
        }
        // Not every served asset carries a `content-length` (the preview server
        // streams some of them), and a byte claim that quietly counted one as
        // zero would be worse than no measurement at all. The body is the size.
        total += await response.body().then(
          (body) => body.length,
          () => 0,
        );
      })(),
    );
  });

  return {
    urls: () => seen,
    bytes: async () => {
      await Promise.all(counted);
      return total;
    },
  };
}

/**
 * The `<li>` whose own heading is this capability — file rows nest inside it.
 * The owner redesign put the model name at h4 (h2 "Models and Runtimes" -> h3 column
 * heading -> h4 card), so the level is the layout's, not the row's contract.
 */
const rowOf = (page: Page, heading: RegExp) =>
  page.locator("li").filter({
    has: page.getByRole("heading", { level: 4, name: heading }),
  });

/** `bytesLabel` inverted, so a button's text can be compared with the wire. */
function parseLabel(text: string): number {
  const match = text.match(/([\d.]+)\s*(B|KB|MB)/);
  if (!match) throw new Error(`not a byte label: "${text}"`);
  const value = Number(match[1]);
  return match[2] === "B"
    ? value
    : match[2] === "KB"
      ? value * 1024
      : value * 1024 * 1024;
}

const openReport = async (page: Page): Promise<void> => {
  await page.goto(appUrl("/storage-model"), { waitUntil: "domcontentloaded" });
  await expect(
    page.getByRole("heading", { level: 1, name: "Model storage" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { level: 2, name: "Models and runtimes" }),
  ).toBeVisible();
};

const vaultKeys = (page: Page): Promise<string[]> =>
  page.evaluate(async (name) => {
    const cache = await caches.open(name);
    return (await cache.keys()).map((request) => request.url);
  }, VAULT_NAME);

test.describe("/storage-model", () => {
  test("opening the report moves no model byte and asks for no consent", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    const wire = watchModelWire(page);

    await openReport(page);

    // The report renders a real answer for an empty device rather than a spinner
    // or an implied "everything is here".
    await expect(rowOf(page, /Face detection model/)).toContainText(
      "Not downloaded",
    );
    await expect(rowOf(page, /Face detection model/)).toContainText(
      /Download \d/,
    );

    // DEC-Q4-1: no dialog here either — a page that reports storage has nothing
    // to consent to, and prompting for it would be the silent fetch wearing a hat.
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.waitForTimeout(1_000);
    expect(wire.urls(), `model requests caused by opening the page`).toEqual(
      [],
    );

    const stored = await page.evaluate(async (name) => {
      const cache = await caches.open(name);
      return (await cache.keys()).length;
    }, VAULT_NAME);
    expect(stored, "the report must not write to the vault it reads").toBe(0);

    await expect(page.getByText(/in CimaGen's storage/)).toHaveText(
      /^0 B in CimaGen's storage/,
    );
    expect(realErrors(errors)).toEqual([]);
  });

  test("a Download click moves the bytes its button named, and stores only what it owns", async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const errors = trackErrors(page);
    const wire = watchModelWire(page);

    await openReport(page);
    const face = rowOf(page, /Face detection model/);
    const button = face.getByRole("button", { name: /^Download / });
    const promised = parseLabel((await button.textContent()) ?? "");

    // The row's own measure is 229,746 B. Anything the button quotes below the
    // runtime's size is the disclosure defect, not a rounding difference.
    expect(
      promised,
      `the button (${(promised / 1024 / 1024).toFixed(2)} MB) must carry the required runtime, not just the row's weights`,
    ).toBeGreaterThan(11_000_000);
    await expect(face).toContainText(/also pulls/);

    await button.click();
    await expect(
      face,
      "the row flips once the vault holds the weights",
    ).toContainText("On this device", { timeout: 180_000 });

    const moved = await wire.bytes();
    expect(moved, "bytes that crossed the wire").toBeGreaterThan(0);
    expect(
      Math.abs(moved - promised) / promised,
      `button said ${(promised / 1024 / 1024).toFixed(2)} MB, wire carried ${(moved / 1024 / 1024).toFixed(2)} MB`,
    ).toBeLessThan(0.01);

    const keys = await vaultKeys(page);
    expect(
      keys.filter((url) => url.endsWith(".tflite")).length,
      "the weights landed in the vault",
    ).toBe(1);
    expect(
      keys.some((url) => url.endsWith("vision_wasm_internal.wasm")),
      "the runtime landed too, because the button paid for it",
    ).toBe(true);
    expect(
      keys.some((url) => url.endsWith("vision_wasm_internal.js")),
      "the loader is a `<script src>` this page neither stores nor claims to",
    ).toBe(false);
    expect(
      keys.every((url) => isModelUrl(url)),
      "the click fetched model bytes and nothing else into the vault",
    ).toBe(true);

    // The qualified sentence, at the surface: every file the app *can* see is
    // here, and one measured file is still the browser's to fetch.
    await expect(rowOf(page, /MediaPipe vision runtime/)).toContainText(
      "Everything CimaGen can see is on this device",
    );
    await expect(rowOf(page, /MediaPipe vision runtime/)).toContainText(
      "fetched outside CimaGen",
    );

    // A row whose every file landed has no download left to offer.
    await expect(face.getByRole("button", { name: /^Download / })).toHaveCount(
      0,
    );

    // And the shared runtime is now the *other* tool's cost that no longer rides
    // along — background-removal still needs its own 2.78 MB, nothing more.
    const segmenter = rowOf(page, /Background removal model/);
    await expect(segmenter).toContainText("Not downloaded");
    await expect(segmenter).not.toContainText(/also pulls/);
    const segmenterBytes = parseLabel(
      (await segmenter
        .getByRole("button", { name: /^Download / })
        .textContent()) ?? "",
    );
    expect(segmenterBytes).toBeLessThan(4_000_000);

    expect(realErrors(errors)).toEqual([]);
  });

  test("Remove deletes this row's model and leaves the runtime the other tool shares", async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const errors = trackErrors(page);
    const wire = watchModelWire(page);

    await openReport(page);
    const face = rowOf(page, /Face detection model/);
    await face.getByRole("button", { name: /^Download / }).click();
    await expect(face).toContainText("On this device", { timeout: 180_000 });

    const before = await vaultKeys(page);
    expect(before).toHaveLength(2);

    await face.getByRole("button", { name: /^Remove$/ }).click();
    await expect(face, "the row reports the gap it just made").toContainText(
      "Not downloaded",
    );

    const after = await vaultKeys(page);
    expect(
      after.filter((url) => url.endsWith(".tflite")),
      "the tool's own weights went away",
    ).toEqual([]);
    expect(
      after.some((url) => url.endsWith("vision_wasm_internal.wasm")),
      "the runtime background-remover is also using stayed",
    ).toBe(true);

    // The button that comes back quotes only what is missing now — the runtime is
    // still on the device, so the row's own 229,746 B is the whole cost again.
    const relabelled = parseLabel(
      (await face.getByRole("button", { name: /^Download / }).textContent()) ??
        "",
    );
    expect(relabelled).toBeLessThan(1_000_000);
    await expect(face).not.toContainText(/also pulls/);

    // Deleting is not downloading: the only model bytes on this wire were the
    // agreed ones, and the Remove path added none.
    expect(wire.urls().length, "requests: two downloads, zero deletions").toBe(
      2,
    );

    const ledger = await page.evaluate(
      (key) => JSON.parse(window.localStorage.getItem(key) ?? "{}"),
      LEDGER_KEY,
    );
    expect(
      Object.keys(ledger).length,
      "the size ledger drops what the vault dropped",
    ).toBe(after.length);

    expect(realErrors(errors)).toEqual([]);
  });

  test("the consent dialog shows an honest stored/ready beat before it closes", async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const errors = trackErrors(page);

    await openReport(page);

    // The `ready` beat is a short dwell, so it is observed rather than polled:
    // a locator assertion could start after the frame already passed. This also
    // proves the beat reaches the real surface (the /storage-model download uses
    // the same gate and dialog a tool triggers), not only the unit state machine.
    await page.evaluate(() => {
      const w = window as unknown as {
        __readySeen: boolean;
        __readyNote: string;
      };
      w.__readySeen = false;
      w.__readyNote = "";
      const observer = new MutationObserver(() => {
        const dialog = document.querySelector('[role="dialog"]');
        const note = document.getElementById("model-consent-note");
        const text = note?.textContent ?? "";
        // Keyed on the ready-only sentence: the `downloading` note also says
        // "...are stored on this device", so that phrase alone cannot name ready.
        if (
          dialog &&
          /^All of these files are stored on this device/.test(text)
        ) {
          w.__readySeen = true;
          w.__readyNote = text;
        }
      });
      observer.observe(document.body, {
        childList: true,
        subtree: true,
        characterData: true,
      });
    });

    const face = rowOf(page, /Face detection model/);
    await face.getByRole("button", { name: /^Download / }).click();
    await expect(
      face,
      "the row flips once the vault holds the weights",
    ).toContainText("On this device", { timeout: 180_000 });

    await expect
      .poll(
        () =>
          page.evaluate(
            () => (window as unknown as { __readySeen: boolean }).__readySeen,
          ),
        {
          message:
            "the dialog surfaced an honest stored/ready beat before closing",
          timeout: 30_000,
        },
      )
      .toBe(true);

    // The beat names a fact about the vault, never a transfer: the byte-count
    // honesty rule (Q5-3 finding 4) holds even when a cached re-download moved
    // none of the listed bytes.
    const readyNote = await page.evaluate(
      () => (window as unknown as { __readyNote: string }).__readyNote,
    );
    expect(readyNote, readyNote).toMatch(/stored on this device/i);
    expect(readyNote, readyNote).not.toMatch(/\d+(?:\.\d+)?\s*(?:B|KB|MB)\b/i);
    expect(readyNote, readyNote).not.toMatch(/downloaded|transferr/i);

    expect(realErrors(errors)).toEqual([]);
  });

  test("an older build's leftover bytes are listed, counted and deletable", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const errors = trackErrors(page);
    const wire = watchModelWire(page);

    await openReport(page);

    // The state QL-6 leaves on real devices: a variant the current manifest no
    // longer measures, still holding disk. Seeded the way the app itself writes
    // it — the vault plus its size ledger.
    const seeded = await page.evaluate(
      async ({ name, ledgerKey }) => {
        const url = `${location.origin}/cimagen/models/legacy/old_variant.wasm`;
        const bytes = 500_000;
        const cache = await caches.open(name);
        await cache.put(
          url,
          new Response(new Uint8Array(bytes), {
            headers: { "content-length": String(bytes) },
          }),
        );
        window.localStorage.setItem(
          ledgerKey,
          JSON.stringify({ [url]: { bytes, storedAt: Date.now() } }),
        );
        return url;
      },
      { name: VAULT_NAME, ledgerKey: LEDGER_KEY },
    );

    await page.reload({ waitUntil: "domcontentloaded" });
    const section = page.getByRole("region", {
      name: "Files from an older version",
    });
    await expect(section).toBeVisible();
    await expect(section).toContainText("old_variant.wasm");
    await expect(section).toContainText("488.3 KB");

    // The arithmetic that used to be false: the headline has to include the
    // orphan it lists below it, and say which part of the total it is.
    // Anchored to the start of the sentence because the sentence also names the
    // orphan size further along — an unanchored "488.3 KB" is satisfied by the
    // explanation while the headline still reads `0 B`, which is the exact bug.
    const summary = page.getByText(/in CimaGen's storage/);
    await expect(summary).toHaveText(/^488\.3 KB in CimaGen's storage/);
    await expect(summary).toContainText(/from an older version/);
    await expect(summary).toContainText(/1 file/);

    // A capability row is not allowed to absorb it — no model may be blamed for
    // bytes it never asked for, and no row may offer to re-download them.
    await expect(rowOf(page, /Face detection model/)).toContainText(
      "Not downloaded",
    );

    await section.getByRole("button", { name: /^Remove$/ }).click();
    await expect(section).toHaveCount(0);
    await expect(page.getByText(/in CimaGen's storage/)).toHaveText(
      /^0 B in CimaGen's storage/,
    );
    expect(await vaultKeys(page), seeded).toEqual([]);
    expect(
      wire.urls(),
      "reading and clearing the vault is not a download",
    ).toEqual([]);

    expect(realErrors(errors)).toEqual([]);
  });

  test("a row the app cannot see says so, offers no download and names its tool", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await openReport(page);

    const unseeable = page
      .locator("li")
      .filter({ hasText: "CimaGen cannot see these files" });
    const count = await unseeable.count();
    expect(count, "the OCR capabilities are all worker-scoped").toBeGreaterThan(
      0,
    );

    for (let index = 0; index < count; index += 1) {
      const r = unseeable.nth(index);
      await expect(
        r.getByRole("button", { name: /^Download / }),
        "this page cannot fetch what its gate cannot reach",
      ).toHaveCount(0);
      await expect(
        r.getByRole("button", { name: /^Remove$/ }),
        "and cannot delete what it cannot see",
      ).toHaveCount(0);
      await expect(
        r.getByRole("link", { name: /Fetch from the tool/ }),
      ).toBeVisible();
    }

    // The other half of the same honesty: a row that reports a size never claims
    // to have measured a file it could not check.
    await expect(
      page.getByText(/fetched outside CimaGen/).first(),
    ).toBeVisible();
    expect(realErrors(errors)).toEqual([]);
  });

  test("the overview reports browser storage and clears the cache on confirmation", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const errors = trackErrors(page);
    const wire = watchModelWire(page);

    await openReport(page);

    // The redesign's top-level status: a named landmark, a real meter and a
    // measured sentence beneath it. It is a meter, not a progressbar — storage
    // usage has no "done", and the shared JobProgress surface keeps ownership of
    // job progress (`tests/unit/job-progress-single-source.test.ts`). The bar's
    // denominator is the browser's estimate (`navigator.storage.estimate`), so it
    // is asserted as a shape — "used of ..." — not as a fixed number another
    // browser would break.
    const overview = page.getByRole("region", { name: "OS & Browser Storage" });
    await expect(overview).toBeVisible();
    await expect(overview.getByRole("meter")).toBeVisible();
    await expect(overview).toContainText(/used of/);
    await expect(
      overview.getByText(/in CimaGen's storage/),
      "the measured sentence stays inside the overview",
    ).toHaveText(/^0 B in CimaGen's storage/);

    // "Why is this here?" opens the notes panel it points at, rather than
    // jumping to a folded <details> whose content is not readable once there.
    await page.getByRole("link", { name: "Why is this here?" }).click();
    await expect(
      page.getByRole("heading", { level: 2, name: "What this page can and cannot tell you" }),
    ).toBeVisible();
    await expect(
      page.getByText(/Removing a model deletes CimaGen's copy/),
    ).toBeVisible();

    // Seed an older build's leftover file, the same way the app writes it, so
    // there are bytes for clear-cache to free.
    await page.evaluate(
      async ({ name, ledgerKey }) => {
        const url = `${location.origin}/cimagen/models/legacy/old_variant.wasm`;
        const bytes = 500_000;
        const cache = await caches.open(name);
        await cache.put(
          url,
          new Response(new Uint8Array(bytes), {
            headers: { "content-length": String(bytes) },
          }),
        );
        window.localStorage.setItem(
          ledgerKey,
          JSON.stringify({ [url]: { bytes, storedAt: Date.now() } }),
        );
      },
      { name: VAULT_NAME, ledgerKey: LEDGER_KEY },
    );
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(page.getByText(/in CimaGen's storage/)).toHaveText(
      /^488\.3 KB in CimaGen's storage/,
    );

    // One click states the cost, the second deletes: a whole-vault delete must
    // not share the single-click affordance a row's Remove has.
    await page
      .getByRole("button", { name: /^Clear cache to free space$/ })
      .click();
    const confirm = page.getByRole("button", { name: /^Confirm clear/ });
    await expect(confirm).toBeVisible();
    expect(await vaultKeys(page), "the first click frees nothing").toHaveLength(
      1,
    );

    await confirm.click();
    await expect(page.getByText(/in CimaGen's storage/)).toHaveText(
      /^0 B in CimaGen's storage/,
    );
    expect(await vaultKeys(page), "the confirmed click frees every file").toEqual(
      [],
    );
    await expect(
      page.getByRole("button", { name: /^Clear cache to free space$/ }),
      "with nothing stored there is nothing to clear",
    ).toBeDisabled();

    // Reading and clearing the vault is not a download.
    expect(wire.urls(), "no model request was caused by the page").toEqual([]);
    expect(realErrors(errors)).toEqual([]);
  });

  test("the surface is reachable and deliberately has no catalogue card", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await page.goto(appUrl("/"), { waitUntil: "domcontentloaded" });
    await expect(
      page.getByRole("heading", { level: 2, name: /^All tools/ }),
    ).toBeVisible();

    // `routes.spec.ts` and `home-explore.spec.ts` now exempt this path from the
    // catalogue census, so the footer is the only way in — and it is the arm here
    // that says a way in exists.
    await expect(
      page.locator('main a[href="/cimagen/storage-model"]'),
    ).toHaveCount(0);

    // Q5-1 (dogfooding finding 1): the report used to be reachable *only* from
    // the footer, so a visitor had to know the URL or scroll to the bottom. The
    // gear now lives in the sticky header — outside `<main>`, so the census arm
    // above still holds. A named header link is the thing that makes "reachable"
    // true without typing, so it is pinned here rather than trusted to `.first()`.
    const headerLink = page.locator('header a[href="/cimagen/storage-model"]');
    await expect(
      headerLink,
      "the header exposes the storage report",
    ).toHaveCount(1);
    await expect(headerLink).toHaveAccessibleName("Model storage");

    const link = page
      .locator('a[href="/cimagen/storage-model"]:visible')
      .first();
    await expect(link).toBeVisible();
    await link.click();
    await expect(page).toHaveURL(/\/cimagen\/storage-model/);
    await expect(
      page.getByRole("heading", { level: 1, name: "Model storage" }),
    ).toBeVisible();
    expect(realErrors(errors)).toEqual([]);
  });
});
