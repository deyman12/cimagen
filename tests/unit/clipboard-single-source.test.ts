import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

import {
  CLIPBOARD_COPY_FAILED_MESSAGE,
  CLIPBOARD_UNAVAILABLE_MESSAGE,
  copyImageToClipboard,
  copyTextToClipboard,
} from "../../src/shared/lib/clipboard.js";

/**
 * PG-22 — clipboard-out had eight implementations and no owner. Seven features
 * each wrote their own `navigator.clipboard` call and their own failure
 * sentence; two of them wrote none at all, so a refused write surfaced as an
 * uncaught `NotAllowedError` behind a button that never moved. This spec is the
 * census that keeps the fold from drifting back: the API call is legal in one
 * file, the two sentences are legal in one file, and no feature may re-grow a
 * private copy timer.
 *
 * The lib is browser-free logic at a platform boundary, so its outcome mapping
 * is tested directly (a stubbed `navigator`), not only by census. The React
 * half (`useClipboardCopy`) is gated by the browser arms in
 * `tests/tools/clipboard-copy.spec.ts` — this repo has no React renderer.
 */

const ROOT = join(__dirname, "..", "..");
const OWNER = "src/shared/lib/clipboard.ts";
const HOOK = "src/shared/hooks/useClipboardCopy.ts";

/** The ten measured call sites, in nine features (two palette hooks). */
const ADOPTERS = [
  "src/features/bluearchive-logo/hooks/useBlueArchiveLogo.ts",
  "src/features/color-palette-extractor/hooks/useColorPaletteExtractor.ts",
  "src/features/color-palette-extractor/hooks/usePaletteExport.ts",
  "src/features/color-picker/hooks/useColorPicker.ts",
  "src/features/image-to-ansi-art/hooks/useAnsiExport.ts",
  "src/features/image-to-ascii/hooks/useAsciiExport.ts",
  "src/features/image-to-emoji-mosaic/hooks/useEmojiMosaicExport.ts",
  "src/features/metadata-viewer/hooks/useMetadataViewer.ts",
  "src/features/ocr-reader/hooks/useOcrReader.ts",
  "src/features/qr-code-studio/hooks/useQrCodeStudio.ts",
];

/** The two owner files — the API call and the React wrapper. */
const OWNER_FILES = new Set([OWNER, HOOK]);

const ADOPTER_FEATURES = new Set(ADOPTERS.map((rel) => rel.split("/")[2]));

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...sourceFiles(full));
    else if (/\.tsx?$/.test(entry.name)) out.push(full);
  }
  return out;
}

const ALL = sourceFiles(join(ROOT, "src")).map((file) => ({
  rel: relative(ROOT, file).split(sep).join("/"),
  text: readFileSync(file, "utf8").replace(/\r\n/g, "\n"),
}));

/** Files that reach the clipboard through the React wrapper. */
const HOOK_FILES = ALL.filter(({ rel, text }) =>
  rel !== HOOK && /from "[^"]*shared\/hooks\/useClipboardCopy\.js"/.test(text),
).map(({ rel }) => rel);

const filesWhose = (needle: RegExp): string[] =>
  ALL.filter(
    ({ rel, text }) => !OWNER_FILES.has(rel) && needle.test(text),
  ).map(({ rel }) => rel);

describe("the clipboard API is reached from exactly one file", () => {
  it("no other src file names navigator.clipboard", () => {
    expect(
      filesWhose(/navigator\.clipboard/),
      "hand-written clipboard calls",
    ).toEqual([]);
  });

  it("no other src file constructs a ClipboardItem", () => {
    expect(
      filesWhose(/new ClipboardItem\(/),
      "hand-written image clipboard writes",
    ).toEqual([]);
  });

  it("the owner is the only file that names the API at all", () => {
    expect(
      ALL.filter(({ text }) => /navigator\.clipboard/.test(text)).map(
        ({ rel }) => rel,
      ),
      "files touching the clipboard API",
    ).toEqual([OWNER]);
  });

  it("the owner returns its outcome instead of throwing it", () => {
    const owner = ALL.find((entry) => entry.rel === OWNER);
    if (!owner) throw new Error(`missing owner ${OWNER}`);
    // PG-22's `/bluearchive-logo` defect: the caller preferred
    // `copyError.message`, so the browser's own `denied` reached the user.
    expect(owner.text, "no throw escapes the owner").not.toMatch(/throw /);
  });

  it("the React wrapper is the only importer of the owner", () => {
    expect(
      ALL.filter(
        ({ rel, text }) =>
          rel !== OWNER && /from "[^"]*lib\/clipboard\.js"/.test(text),
      ).map(({ rel }) => rel),
      "files importing the clipboard owner",
    ).toEqual([HOOK]);
  });

  it("every call site goes through the wrapper, and the list is the census", () => {
    expect([...HOOK_FILES].sort(), "files calling useClipboardCopy").toEqual(
      [...ADOPTERS].sort(),
    );
    expect(ADOPTER_FEATURES.size, "nine features").toBe(9);
    expect(ADOPTERS.length, "ten sites").toBe(10);
  });
});

describe("the two failure sentences have one owner each", () => {
  it("are byte-pinned to what the tools used to disagree about", () => {
    expect(CLIPBOARD_UNAVAILABLE_MESSAGE).toBe(
      "Clipboard access is not available in this browser.",
    );
    expect(CLIPBOARD_COPY_FAILED_MESSAGE).toBe(
      "Clipboard access failed. Please try again.",
    );
  });

  it("are declared in the owner and typed by hand nowhere else", () => {
    const sentenceOwners = ALL.filter(({ text }) =>
      /"(Clipboard access (is not available|failed)[^"]*)"/.test(text),
    ).map(({ rel }) => rel);
    expect(sentenceOwners, "files declaring a clipboard sentence").toEqual([
      OWNER,
    ]);

    // …and no feature re-typed its own variant (PG-22 measured six authored
    // sentences across seven implementations, plus two silent sites).
    const offenders = filesWhose(
      /"(Clipboard access (is not available|failed)[^"]*)"|"(Failed to copy[^"]*)"|"(.*not available in this browser.*)"/i,
    );
    expect(offenders, "hand-typed clipboard sentences").toEqual([]);
  });

  it("the metadata-viewer's private sentence owner is gone", () => {
    expect(ALL.map(({ rel }) => rel)).not.toContain(
      "src/features/metadata-viewer/hooks/useMetadataCopy.ts",
    );
  });
});

describe("the eight measured call sites adopt the owner", () => {
  it("none of them keeps a private copy timer or copy state", () => {
    for (const rel of ADOPTERS) {
      const entry = ALL.find((item) => item.rel === rel);
      if (!entry) throw new Error(`missing adopter ${rel}`);
      expect(entry.text, `${rel}: setCopyState`).not.toMatch(/setCopyState/);
      expect(entry.text, `${rel}: copyTimeoutRef`).not.toMatch(
        /copyTimeoutRef/,
      );
    }
  });

  it("every adopter routes the failure to its own error channel", () => {
    for (const rel of ADOPTERS) {
      const entry = ALL.find((item) => item.rel === rel);
      if (!entry) throw new Error(`missing adopter ${rel}`);
      expect(entry.text, `${rel}: onError wiring`).toMatch(
        /useClipboardCopy[^;]*\{[^}]*onError/,
      );
    }
  });
});

describe("the owner's outcome mapping (stubbed platform boundary)", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const silenceConsole = (): void => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  };

  it("returns copied when the writer accepts the text", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    await expect(copyTextToClipboard("abc")).resolves.toBe("copied");
    expect(writeText).toHaveBeenCalledWith("abc");
  });

  it("returns failed instead of throwing when the write is refused", async () => {
    silenceConsole();
    vi.stubGlobal("navigator", {
      clipboard: {
        writeText: vi.fn().mockRejectedValue(new Error("denied")),
      },
    });
    // The refusal reason must not escape: `/bluearchive-logo` used to show the
    // user the literal string `denied`.
    await expect(copyTextToClipboard("abc")).resolves.toBe("failed");
  });

  it("returns unavailable when the browser exposes no writer", async () => {
    vi.stubGlobal("navigator", {});
    await expect(copyTextToClipboard("abc")).resolves.toBe("unavailable");
  });

  it("writes an image when the engine provides both write and ClipboardItem", async () => {
    const write = vi.fn().mockResolvedValue(undefined);
    class FakeClipboardItem {
      constructor(public readonly data: Record<string, Blob>) {}
    }
    vi.stubGlobal("navigator", { clipboard: { write } });
    vi.stubGlobal("ClipboardItem", FakeClipboardItem);
    const blob = new Blob(["x"], { type: "image/png" });
    await expect(copyImageToClipboard(blob)).resolves.toBe("copied");
    expect(write).toHaveBeenCalledTimes(1);
    expect(write.mock.calls[0]![0]![0]).toBeInstanceOf(FakeClipboardItem);
  });

  it("returns unavailable for images when ClipboardItem is missing", async () => {
    vi.stubGlobal("navigator", {
      clipboard: { write: vi.fn().mockResolvedValue(undefined) },
    });
    vi.stubGlobal("ClipboardItem", undefined);
    await expect(copyImageToClipboard(new Blob(["x"]))).resolves.toBe(
      "unavailable",
    );
  });
});
