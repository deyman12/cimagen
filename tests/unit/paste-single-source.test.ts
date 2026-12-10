import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";

import { describe, expect, it } from "vitest";

import { imageFromPaste, isEditableTarget } from "../../src/shared/lib/pasteImage.js";

/**
 * PG-06 — the paste door. Before this phase the product wrote to the clipboard
 * from seven features and read from it nowhere: `onPaste` and `clipboardData`
 * were 0 hits in `src`, so a person holding a screenshot had to save it to disk
 * first, on every one of the 23 image intake routes.
 *
 * This spec is the census that keeps the door from closing again: the clipboard
 * payload is read in one file, the `paste` listener is attached in one file, and
 * every feature that owns an image intake has exactly one paste-enabled
 * instance. The three secondary pickers (`background-remover`'s replacement
 * background, `meme-generator`'s extra layer, `image-diff-checker`'s after
 * image) stay picker-only on purpose — two window listeners in one feature
 * would read one paste twice.
 *
 * What the file does with a pasted File — validation, size cap, rejection
 * sentence, data-URL read — is the same path a drop or a pick already takes, so
 * it is not re-asserted here. The rendered half (a real `paste` event reaching a
 * mounted feature, and a text field keeping its own Ctrl+V) is
 * `tests/tools/paste-image.spec.ts`; this repo has no React renderer.
 */

const ROOT = join(__dirname, "..", "..");
const READER = "src/shared/lib/pasteImage.ts";
const HOOK = "src/shared/hooks/useImageFileInput.ts";

/** Features with a paste-enabled primary intake, measured not assumed. */
const EXPECTED_PASTE_FEATURES = 37;
/** Intake instances in the product, of which three stay picker-only. */
const EXPECTED_INTAKE_INSTANCES = 41;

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

const OWNER_FILES = new Set([READER, HOOK]);

const filesWhose = (needle: RegExp): string[] =>
  ALL.filter(
    ({ rel, text }) => !OWNER_FILES.has(rel) && needle.test(text),
  ).map(({ rel }) => rel);

/** Every `const name = useImageFileInput({` in the product, with its options block. */
const INTAKES = ALL.flatMap(({ rel, text }) =>
  [...text.matchAll(/const ([A-Za-z]+) = useImageFileInput\(\{/g)].map(
    (match) => {
      const start = match.index ?? 0;
      // The call's own closing brace at hook-body indent; a feature's inner
      // callbacks are deeper, so this ends the block and not a nested object.
      const end = text.indexOf("\n  });", start);
      return {
        rel,
        name: match[1] as string,
        block: text.slice(start, end === -1 ? text.length : end),
      };
    },
  ),
);

const INTAKE_FEATURES = new Set(INTAKES.map(({ rel }) => rel.split("/")[2]));

const pasteEnabled = INTAKES.filter(({ block }) =>
  /acceptPaste: true,/.test(block),
);

describe("the paste payload is read from exactly one file", () => {
  it("no other src file names clipboardData", () => {
    expect(filesWhose(/clipboardData/), "hand-written paste readers").toEqual(
      [],
    );
  });

  it("no other src file attaches a paste listener", () => {
    expect(
      filesWhose(/addEventListener\(\s*["']paste["']/),
      "hand-written paste listeners",
    ).toEqual([]);
  });

  it("the reader is the only file that reads the payload", () => {
    expect(
      ALL.filter(({ text }) => /clipboardData/.test(text)).map(
        ({ rel }) => rel,
      ),
      "files naming clipboardData, owners included",
    ).toEqual([READER]);
  });

  it("the hook is the only file that listens", () => {
    expect(
      ALL.filter(({ text }) => /addEventListener\(\s*"paste"/.test(text)).map(
        ({ rel }) => rel,
      ),
      "files attaching a paste listener, owners included",
    ).toEqual([HOOK]);
  });

  it("the door adds no sentence of its own", () => {
    const reader = ALL.find((entry) => entry.rel === READER);
    if (!reader) throw new Error(`missing ${READER}`);
    expect(
      reader.text,
      "a message constant here would make paste a second owner of the rejection wording",
    ).not.toMatch(/export const [A-Z_]+ = "/);
    expect(
      reader.text,
      "and the shared rejection sentence must stay in fileValidation",
    ).not.toMatch(/Please select a valid image/);
  });
});

describe("every image intake opens the door once", () => {
  it("the census sees the measured intake shape", () => {
    expect(
      INTAKES.length,
      "`useImageFileInput` instances in src",
    ).toBe(EXPECTED_INTAKE_INSTANCES);
    expect(
      INTAKE_FEATURES.size,
      "features that own an image intake",
    ).toBe(EXPECTED_PASTE_FEATURES);
  });

  it("each of them enables exactly one instance", () => {
    expect(
      new Set(pasteEnabled.map(({ rel }) => rel)).size,
      "files with a paste-enabled intake",
    ).toBe(EXPECTED_PASTE_FEATURES);
    for (const rel of new Set(INTAKES.map(({ rel }) => rel))) {
      const inFile = pasteEnabled.filter((entry) => entry.rel === rel);
      expect(
        inFile.length,
        `${rel}: paste-enabled instances (two would read one paste twice)`,
      ).toBe(1);
    }
  });

  it("the two secondary pickers stay picker-only", () => {
    for (const { rel, name } of INTAKES) {
      const second = /backgroundFileInput|layerInput/.test(name);
      const enabled = pasteEnabled.some(
        (entry) => entry.rel === rel && entry.name === name,
      );
      if (second) expect(enabled, `${rel}: ${name}`).toBe(false);
    }
  });

  it("no feature reaches the reader around the hook", () => {
    expect(
      filesWhose(/shared\/lib\/pasteImage\.js/),
      "importers of the reader outside the owner pair",
    ).toEqual([]);
  });

  it("the browser census names exactly these routes", () => {
    // The census is one arm per route, so a door opened at a 24th feature with no
    // arm for it — or a route rename — would otherwise be caught by nothing. The
    // spec's own list is compared with the adoption measured above.
    const spec = readFileSync(
      join(ROOT, "tests/tools/paste-image.spec.ts"),
      "utf8",
    ).replace(/\r\n/g, "\n");
    const listed = [
      ...spec.matchAll(/^\s*"\/([a-z0-9-]+)",$/gm),
    ].map((match) => match[1] as string);
    expect(listed.length, "routes named in the census").toBe(
      EXPECTED_PASTE_FEATURES,
    );
    expect(
      [...listed].sort(),
      "the census must cover exactly the paste-enabled features",
    ).toEqual(
      [
        ...new Set(pasteEnabled.map(({ rel }) => rel.split("/")[2] as string)),
      ].sort(),
    );
  });
});

describe("the hook's paste handler keeps the two guards that make it safe", () => {
  const hookText = ALL.find((entry) => entry.rel === HOOK)?.text;
  if (!hookText) throw new Error(`missing ${HOOK}`);

  it("it asks the editable guard before touching the payload", () => {
    expect(
      hookText,
      "the handler must consult isEditableTarget(event.target)",
    ).toMatch(/isEditableTarget\(event\.target\)/);
  });

  it("it routes the file through selectFile, not around it", () => {
    expect(
      hookText,
      "the paste path must reach the validated entry point",
    ).toMatch(/latestSelectFile\.current\(file\)/);
    expect(
      hookText,
      "and must not re-implement the read",
    ).not.toMatch(/onPaste[\s\S]{0,400}readFileAsDataUrl/);
  });

  it("it consumes a paste it acted on", () => {
    expect(hookText, "preventDefault").toMatch(/event\.preventDefault\(\)/);
  });

  it("the door is opt-in and off by default", () => {
    expect(hookText).toMatch(
      /const acceptPaste = options\.acceptPaste \?\? false;/,
    );
  });
});

describe("reading the payload (pure, no DOM needed)", () => {
  const paste = (files: File[]): ClipboardEvent =>
    ({ clipboardData: { files } }) as unknown as ClipboardEvent;

  it("takes the file the clipboard carries", () => {
    const shot = new File([""], "image.png", { type: "image/png" });
    expect(imageFromPaste(paste([shot]))).toBe(shot);
  });

  it("hands the first file to the shared validator even when it is not an image", () => {
    // A pasted PDF must read as the product's own rejection, not as silence —
    // which is the difference between "paste does nothing here" and "paste
    // works, that is not an image".
    const notes = new File([""], "notes.txt", { type: "text/plain" });
    expect(imageFromPaste(paste([notes]))).toBe(notes);
  });

  it("says null when the clipboard held nothing", () => {
    expect(imageFromPaste(paste([]))).toBeNull();
    expect(
      imageFromPaste({ clipboardData: null } as unknown as ClipboardEvent),
    ).toBeNull();
    expect(imageFromPaste({} as unknown as ClipboardEvent)).toBeNull();
  });

  it("names the field types that must keep their own Ctrl+V", () => {
    for (const tag of ["input", "INPUT", "textarea", "select"]) {
      expect(
        isEditableTarget({ tagName: tag } as unknown as EventTarget),
        tag,
      ).toBe(true);
    }
  });

  it("follows contenteditable to its flag, not its tag name", () => {
    expect(
      isEditableTarget({
        tagName: "DIV",
        isContentEditable: true,
      } as unknown as EventTarget),
    ).toBe(true);
    expect(
      isEditableTarget({ tagName: "DIV" } as unknown as EventTarget),
    ).toBe(false);
  });

  it("treats a missing or non-element target as the page itself", () => {
    expect(isEditableTarget(null)).toBe(false);
    expect(
      isEditableTarget({ nodeName: "body" } as unknown as EventTarget),
    ).toBe(false);
  });
});
