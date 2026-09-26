import { expect, test } from "@playwright/test";
import { appUrl, realErrors, trackErrors } from "../helpers/app";
import { expectDownload } from "../helpers/downloads";

// SEC-004 regression: pasted FULL DOCUMENTS (doctype + <html>) run through
// the sanitizer before being mounted in the hidden capture iframe. Fragment
// pastes are shell-wrapped UNsanitized — frozen pre-existing behavior
// documented in audits/maintenance/03 — so this test intentionally uses a
// full document and must NOT be broadened without a product change.
//
// The capture iframe is removed right after html2canvas reads it, so the
// sanitized markup cannot be inspected from the live DOM. Instead we hook
// Node.prototype.appendChild before any script runs and snapshot the iframe
// document as soon as it has content (the Phase 23 drive-25 technique).

const MALICIOUS_MARKUP = `<!doctype html>
<html>
  <head><title>sec004 fixture</title></head>
  <body>
    <h1>Sec004 Marker Heading</h1>
    <a href="javascript:window.__pwned=1">js-url</a>
    <a href="file:///c:/windows/win.ini">file-url</a>
    <a href="https://example.com/kept-link">kept</a>
    <img src="data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==">
    <script>window.__pwned = 1;</script>
  </body>
</html>`;

test.describe("SEC-004 html-to-image sanitization", () => {
  test("full-document paste is sanitized before capture; export still works", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const errors = trackErrors(page);

    await page.addInitScript(() => {
      const w = window as unknown as {
        __capturedDocs?: string[];
        __sec004Appends?: number;
      };
      w.__capturedDocs = [];
      w.__sec004Appends = 0;
      const captured = new WeakSet<HTMLIFrameElement>();
      const snapshot = (frame: HTMLIFrameElement) => {
        if (captured.has(frame)) return;
        try {
          const doc = frame.contentDocument;
          if (doc && doc.body && doc.body.children.length > 0) {
            captured.add(frame);
            w.__capturedDocs?.push(doc.documentElement.outerHTML);
          }
        } catch {
          captured.add(frame); // cross-origin/unreadable: stop retrying
        }
      };

      const origAppend = Node.prototype.appendChild;
      Node.prototype.appendChild = function <T extends Node>(
        this: Node,
        node: T,
      ): T {
        const result = origAppend.call(this, node) as T;
        try {
          if (node instanceof HTMLIFrameElement) {
            const frame = node;
            w.__sec004Appends = (w.__sec004Appends || 0) + 1;
            let tries = 0;
            const timer = window.setInterval(() => {
              tries += 1;
              snapshot(frame);
              if (captured.has(frame) || tries > 2_000) {
                window.clearInterval(timer);
              }
            }, 10);
            // Safety net for CPU-throttled intervals: the last moment the
            // contentDocument is guaranteed readable is right before
            // detachment, so also snapshot on remove().
            const origRemove = frame.remove.bind(frame);
            frame.remove = () => {
              snapshot(frame);
              origRemove();
            };
          }
        } catch {
          /* observation hook must never break the app */
        }
        return result;
      } as typeof Node.prototype.appendChild;

      const origRemoveChild = Node.prototype.removeChild;
      Node.prototype.removeChild = function <T extends Node>(
        this: Node,
        child: T,
      ): T {
        if (child instanceof HTMLIFrameElement) snapshot(child);
        return origRemoveChild.call(this, child) as T;
      } as typeof Node.prototype.removeChild;
    });

    await page.goto(appUrl("/html-to-image"));
    const markupBox = page.locator("textarea");
    await expect(markupBox).toBeVisible();
    await markupBox.fill(MALICIOUS_MARKUP);

    // Wait for our render's sanitized document snapshot.
    try {
      await expect
        .poll(
          () =>
            page.evaluate(
              () =>
                ((window as unknown as { __capturedDocs?: string[] })
                  .__capturedDocs || []).some((doc) =>
                  doc.includes("Sec004 Marker Heading"),
                ),
            ),
          { message: "capture iframe document was observed", timeout: 60_000 },
        )
        .toBe(true);
    } catch (error) {
      const diag = await page.evaluate(
        () =>
          JSON.stringify({
            appends: (
              window as unknown as { __sec004Appends?: number }
            ).__sec004Appends,
            docs: (
              window as unknown as { __capturedDocs?: string[] }
            ).__capturedDocs?.length,
            textarea: (
              document.querySelector("textarea") as HTMLTextAreaElement | null
            )?.value.slice(0, 40),
          }),
      );
      throw new Error(
        `capture iframe document was observed [diag: ${diag}]`,
        { cause: error },
      );
    }

    const sanitized = await page.evaluate(
      (marker: string) => {
        const docs =
          (window as unknown as { __capturedDocs?: string[] })
            .__capturedDocs || [];
        return docs.filter((doc) => doc.includes(marker)).at(-1) || "";
      },
      "Sec004 Marker Heading",
    );

    expect(sanitized).not.toContain("javascript:");
    expect(sanitized).not.toContain("file:");
    expect(sanitized.toLowerCase()).not.toContain("<script");
    // Legitimate references survive sanitization:
    expect(sanitized).toContain("https://example.com/kept-link");
    expect(sanitized).toContain("data:image/gif");

    // The pipeline still produces a real image export.
    await expectDownload(
      page,
      () =>
        page
          .getByRole("button", { name: "PNG", exact: true })
          .first()
          .click(),
      { extension: "png" },
    );

    // Chrome logs a console ERROR for the sandboxed frame refusing the
    // embedded <script> — that message is the defense working, not an app
    // failure, so it is excluded from the error gate here only.
    const appErrors = realErrors(errors).filter(
      (e) => !/Blocked script execution/.test(e),
    );
    expect(appErrors).toEqual([]);
  });
});
