import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import {
  ACCEPTED_IMAGE_FORMATS,
  BASIC_IMAGE_FORMATS,
  DROPZONE_CLICK_HINT,
  DROPZONE_TITLE,
  fileTooLargeMessage,
  getImageAcceptAttribute,
  INVALID_IMAGE_MESSAGE,
  joinFormatChoice,
  uploadFormatsHint,
} from "../../src/shared/lib/fileValidation.js";
import { VALID_IMAGE_MIME_TYPES } from "../../src/shared/lib/fileTypes.js";

/**
 * Stage 1 item 9 (IN-11, HD-07): the canonical-terminology ledger.
 *
 * `reports/81` is the census — 545 `src` files walked with the TypeScript
 * compiler API, 1,653 user-visible nodes, 159 of them on the control surface.
 * `docs/terminology.md` is the vocabulary and the list of deliberate
 * differences. This file is what keeps them true.
 *
 * Every arm reads **rendered strings**, never comments: the same AST walk the
 * census used, so a `// no U+2026 anywhere` comment satisfies nothing, and a
 * CSS `width: "44px"` is not vocabulary. Each arm also states the measurement
 * that makes it non-vacuous, and the mutation battery in `reports/82` plants a
 * violation of each family to show the arm can actually go red.
 */

const ROOT = join(__dirname, "..", "..");

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...sourceFiles(p));
    else if (/\.tsx?$/.test(entry.name)) out.push(p);
  }
  return out;
}

type Visible = { file: string; text: string; inButton: boolean };

const LABEL_ATTRS = new Set(["aria-label", "placeholder", "title", "alt", "label"]);
const PROSE = /^[A-Z]/;

function visibleNodes(file: string): Visible[] {
  const text = readFileSync(file, "utf8");
  const sf = ts.createSourceFile(
    file,
    text,
    ts.ScriptTarget.ESNext,
    true,
    file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const rel = file.slice(ROOT.length + 1).split("\\").join("/");
  const found: Visible[] = [];
  const inButton = (node: ts.Node): boolean => {
    let n: ts.Node | undefined = node.parent;
    while (n) {
      const tag = ts.isJsxElement(n)
        ? n.openingElement.tagName.getText(sf)
        : ts.isJsxSelfClosingElement(n)
          ? n.tagName.getText(sf)
          : null;
      if (tag && /^(button|ExportActionButton)$/i.test(tag.trim())) return true;
      n = n.parent;
    }
    return false;
  };
  // A string literal is vocabulary when it is a label attribute, prose-shaped,
  // or actually rendered as element text — `{busy ? "Downloading..." : "Download"}`.
  // "Rendered" is decided by walking out of the expression to the first enclosing
  // position: a JSX child counts, an object property does not, so a style value
  // inside a button (`left: "2px"`) is not a label.
  const PASSTHROUGH = new Set([
    ts.SyntaxKind.ParenthesizedExpression,
    ts.SyntaxKind.ConditionalExpression,
    ts.SyntaxKind.BinaryExpression,
    ts.SyntaxKind.AsExpression,
    ts.SyntaxKind.TemplateSpan,
  ]);
  const renderedAsText = (node: ts.Node): boolean => {
    let n: ts.Node = node;
    for (;;) {
      const p = n.parent;
      if (!p) return false;
      if (ts.isJsxExpression(p)) {
        const gp = p.parent;
        return !!gp && (ts.isJsxElement(gp) || ts.isJsxFragment(gp));
      }
      if (!PASSTHROUGH.has(p.kind)) return false;
      n = p;
    }
  };
  const visit = (node: ts.Node): void => {
    if (ts.isJsxText(node)) {
      const t = node.text.replace(/\s+/g, " ").trim();
      if (t) found.push({ file: rel, text: t, inButton: inButton(node) });
    } else if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
      const parent = node.parent;
      const attrValueOf = (n: ts.Node | undefined): ts.JsxAttribute | undefined => {
        if (!n) return undefined;
        if (ts.isJsxAttribute(n)) return n;
        if (ts.isJsxExpression(n) && n.parent && ts.isJsxAttribute(n.parent)) {
          return n.parent;
        }
        return undefined;
      };
      const attr = attrValueOf(parent);
      const isLabelAttr = !!attr && LABEL_ATTRS.has(attr.name.getText(sf));
      const isProse =
        PROSE.test(node.text) &&
        node.text.length <= 60 &&
        /^[\w\s.,:;'()%/*+-]+$/.test(node.text);
      if (isLabelAttr || isProse || renderedAsText(node)) {
        found.push({ file: rel, text: node.text, inButton: inButton(node) });
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return found;
}

const ALL = sourceFiles(join(ROOT, "src")).flatMap(visibleNodes);
const FILES = sourceFiles(join(ROOT, "src"));
const where = (predicate: (v: Visible) => boolean): string[] =>
  ALL.filter(predicate).map((v) => `${v.file}: ${v.text}`);
const read = (rel: string): string => readFileSync(join(ROOT, rel), "utf8");

describe("IN-11 canonical terminology ledger", () => {
  it("the census walked real files, so an empty walk cannot pass silently", () => {
    expect(FILES.length, "src file count").toBeGreaterThan(500);
    expect(ALL.length, "visible nodes").toBeGreaterThan(1000);
    expect(
      ALL.filter((v) => v.inButton).length,
      "button-surface nodes",
    ).toBeGreaterThan(80);
  });

  // ---- the rejection sentence -------------------------------------------------
  it("one sentence rejects a non-image, and it names no format list", () => {
    expect(INVALID_IMAGE_MESSAGE).toBe("Please select a valid image file.");
    // The sentence is typed once, in the module that owns the file contract.
    expect(where((v) => /^Please select a valid image file\.$/.test(v.text))).toEqual([
      "src/shared/lib/fileValidation.ts: Please select a valid image file.",
    ]);
    // A qualified sentence is allowed (`... for the layer.`); an *enumerated*
    // one is not, because the list was hand-typed at 6 sites in 2 contents and
    // both contents contradicted `getImageAcceptAttribute()`.
    expect(
      where((v) => /valid image file \(/i.test(v.text)),
      "no visible string enumerates accepted formats inside the rejection",
    ).toEqual([]);
    expect(
      where((v) => /valid (replacement|template|layer) (background )?image/i.test(v.text)),
      "a qualifier follows the canonical sentence, it does not replace it",
    ).toEqual([]);
    expect(
      where((v) => /^Please select a valid image file for [\w ]+\.$/.test(v.text)),
      "the in-vocabulary qualifiers still read as extensions of the stem",
    ).toHaveLength(2);
    // Third qualifier, pinned by reading its file: at 64 characters it exceeds
    // the prose cap, so the walk cannot see it (docs/terminology.md, "Filter
    // limits"). Asserted at source level rather than by widening the cap, which
    // would pull the SEO generators' hand-written copy into the same set.
    //
    // Item 2b moved it out of a `setError(...)` call and into the shared hook's
    // `invalidMessage` prop, which is the shape the other two qualifiers already
    // had: the sentence stays this feature's, the enforcement is not.
    expect(
      read("src/features/background-remover/hooks/useBackgroundRemover.ts"),
    ).toMatch(
      /invalidMessage:\s*"Please select a valid image file for the replacement background\.",/
    );
  });

  it("the too-large sentence is interpolated from the cap that enforces it", () => {
    expect(fileTooLargeMessage(20)).toBe(
      "Image is too large. Please use an image under 20 MB.",
    );
    expect(fileTooLargeMessage(15)).toBe(
      "Image is too large. Please use an image under 15 MB.",
    );
    expect(
      where((v) => /under \d+\s?MB/i.test(v.text)),
      "no call site hard-codes a limit into a visible sentence",
    ).toEqual([]);
  });

  it("the advertised format list cannot drift from the allow-list", () => {
    // Derived: every accepted MIME has a display name, in allow-list order.
    expect(ACCEPTED_IMAGE_FORMATS).toEqual([
      "JPEG",
      "PNG",
      "WebP",
      "GIF",
      "BMP",
      "SVG",
    ]);
    expect(ACCEPTED_IMAGE_FORMATS.length).toBe(VALID_IMAGE_MIME_TYPES.length - 1);
    for (const name of ACCEPTED_IMAGE_FORMATS) {
      expect(
        name.startsWith("image/"),
        `a MIME type reached the user as a raw type: ${name}`,
      ).toBe(false);
    }
    // The batch rejection quotes the same derived list, so it cannot say
    // "and" one set while the picker accepts another.
    expect(read("src/shared/lib/fileValidation.ts")).toContain(
      "Invalid image format. Only ${joinFormatChoice(ACCEPTED_IMAGE_FORMATS)} are allowed.",
    );
  });

  it("a format list is joined one way, with the Oxford comma", () => {
    expect(joinFormatChoice(["PNG"])).toBe("PNG");
    expect(joinFormatChoice(["PNG", "JPG"])).toBe("PNG, or JPG");
    expect(joinFormatChoice(["PNG", "JPG", "WebP"])).toBe("PNG, JPG, or WebP");
    expect(joinFormatChoice([])).toBe("");
  });

  // ---- the dropzone copy ------------------------------------------------------
  it("the dropzone invitation and the size hint each have one owner", () => {
    expect(DROPZONE_TITLE).toBe("Click to upload or drag and drop");
    expect(DROPZONE_CLICK_HINT).toBe(
      "Click to upload or drag and drop a PNG, JPG, or WebP image.",
    );
    expect(uploadFormatsHint()).toBe("PNG, JPG, WebP supported (max 20 MB)");
    expect(
      where((v) => / supported \(max/i.test(v.text)),
      "no string outside the hint function types the accepted-formats line",
    ).toEqual([]);
    expect(
      where((v) => /^Click to upload or drag and drop(?! a)/.test(v.text)),
      "the invitation is typed once, by its owner",
    ).toEqual([
      "src/shared/lib/fileValidation.ts: Click to upload or drag and drop",
    ]);
    expect(
      where((v) => /WEBP|JPG, or WEBP/i.test(v.text) && /supported|upload/i.test(v.text)),
      "the uppercase WEBP spelling is gone from visible copy",
    ).toEqual([]);
  });

  // ---- the output verbs -------------------------------------------------------
  it("a button that writes a file says Download, never Export", () => {
    expect(
      where((v) => v.inButton && /^Export( Image| ZIP)?$/.test(v.text)),
      "no file-writing button kept the Export verb",
    ).toEqual([]);
    const downloads = ALL.filter((v) => v.inButton && /^Download\b/.test(v.text));
    expect(downloads.length, "measured Download buttons").toBeGreaterThanOrEqual(12);
    expect(
      new Set(downloads.map((v) => v.text)).size,
      "each Download label names its artifact",
    ).toBeGreaterThanOrEqual(10);
  });

  it("the export AREA is named once, without a slash list", () => {
    expect(read("src/shared/ui/CreatorExportCardShell.tsx")).toContain(
      'title = "Export",',
    );
    expect(
      where((v) => /Export \/ Download|Copy \/ Export \/ Download/.test(v.text)),
      "the slash form is gone from visible headings",
    ).toEqual([]);
    expect(
      where((v) => v.text === "Batch / Export"),
      "the batch panel names its area, not two verbs",
    ).toEqual([]);
  });

  it("Exporting... stays owned by the single-flight announcer", () => {
    // Deliberate difference (docs/terminology.md): the announcement names the
    // operation, the button names the action. Pinning the owner is what stops a
    // later pass from renaming it to match the buttons.
    const owners = new Set(where((v) => v.text === "Exporting...").map((w) => w.split(": ")[0]));
    expect([...owners]).toEqual(["src/shared/hooks/useExportSingleFlight.ts"]);
    expect(read("src/shared/lib/exportImage.ts")).toContain(
      "announce(`Download started: ${filename}`)",
    );
  });

  // ---- typography and case ----------------------------------------------------
  it("an in-progress label trails three ASCII dots, not U+2026", () => {
    expect(where((v) => v.text.includes("…")), "43 nodes already wrote `...`; 4 wrote `…`").toEqual(
      [],
    );
    expect(where((v) => /Converting|\.\.\.$/.test(v.text) && v.inButton).length).toBeGreaterThan(0);
  });

  it("one action, one casing: Add images", () => {
    expect(where((v) => v.text === "Add Images")).toEqual([]);
    expect(where((v) => v.text === "Add images").length).toBeGreaterThanOrEqual(2);
    // Refused, and recorded as refused: the 19/18/16 title/sentence/format-token
    // split across the other labels is not a defect, so nothing here forbids it.
    expect(where((v) => v.inButton && /^Download [A-Z]+$/.test(v.text)).length).toBeGreaterThan(4);
  });

  it("a unit belongs to the pair it measures, and takes a space", () => {
    expect(
      where((v) => /\d+px$|\}px$/i.test(v.text)),
      "no visible size string hangs px off the second number",
    ).toEqual([]);
    expect(read("src/features/thumbnail-creator/components/ThumbnailPreviewCard.tsx")).toContain(
      "Output: {WIDTH} x {HEIGHT} px",
    );
    expect(where((v) => /×/.test(v.text)).length, "ICO keeps its compact chips").toBeGreaterThan(0);
  });

  it("the picker filter is still the wider contract the prose has not caught up to", () => {
    // Open item, recorded not resolved: 7 MIME types reach the OS dialog while
    // the visible lists promise 3 or 6. Proving the wider claim needs per-format
    // fixtures driven through a tool, so the wording change did not smuggle one in.
    expect(getImageAcceptAttribute().split(",")).toHaveLength(7);
    expect(BASIC_IMAGE_FORMATS).toHaveLength(3);
    expect(ACCEPTED_IMAGE_FORMATS).toHaveLength(6);
  });
});
