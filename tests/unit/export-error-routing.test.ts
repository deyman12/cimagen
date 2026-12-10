import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * C3 — every async export handler in this repo reports its failures through
 * `onError` (the pixel/upscaler/line-art shape: clear the banner when a new
 * attempt is claimed, `console.error` + `onError(message || default)` on
 * rejection). Three handlers were the exception, because B13 froze them
 * mid-flight: html-to-image's `useHtmlExport`, ansi's `downloadPreviewImage`
 * and ascii's `downloadImage` awaited their encode with a `finally` but no
 * `catch`, so a failed encode rejected into the click handler invisibly.
 * C3 lifted the freeze; this spec is the census that keeps the family whole.
 *
 * Source census rather than render test, like the B12 spec: the repo has no
 * React renderer in devDependencies (the behaviour is gated by the browser
 * arms in `tests/tools/export-failure-banner.spec.ts`), but ownership and
 * placement are exactly what a mechanical edit could get wrong — a catch in
 * the wrong hook, a default message that drifts, an `onError` wired to
 * nothing, or a future `tryBegin` handler born without a catch.
 */

const ROOT = join(__dirname, "..", "..");

const HOOKS = {
  "html-to-image": {
    file: "src/features/html-to-image/hooks/useHtmlExport.ts",
    awaited: "await downloadCanvas(",
    clear: /exportInFlightRef\.current = true;\s*onError\(null\);/,
    defaultMessage: "Failed to export HTML capture.",
  },
  "image-to-ansi-art": {
    file: "src/features/image-to-ansi-art/hooks/useAnsiExport.ts",
    awaited: "await downloadAnsiPreviewImage(",
    clear: /if \(!flight\.tryBegin\(\)\) return;\s*onError\(null\);/,
    defaultMessage: "Failed to export ANSI art.",
  },
  "image-to-ascii": {
    file: "src/features/image-to-ascii/hooks/useAsciiExport.ts",
    awaited: "await downloadAsciiImage(",
    clear: /beginExport\(format\);\s*onError\(null\);/,
    defaultMessage: "Failed to export ASCII image.",
  },
} as const;

const CALL_SITES = [
  {
    file: "src/features/html-to-image/hooks/useHtmlToImage.ts",
    call: /useHtmlExport\(\{\s*onError: renderer\.setError\s*\}\)/,
  },
  {
    file: "src/features/image-to-ansi-art/hooks/useImageToAnsiArt.ts",
    call: /useAnsiExport\(\{[^}]*onError: renderer\.setError,[^}]*\}\)/,
  },
  {
    file: "src/features/image-to-ascii/hooks/useImageToAscii.ts",
    call: /useAsciiExport\(\{[^}]*onError: renderer\.setError,[^}]*\}\)/,
  },
] as const;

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
const byRel = new Map(ALL.map((entry) => [entry.rel, entry.text]));
const textOf = (rel: string): string => {
  const text = byRel.get(rel);
  if (text === undefined) throw new Error(`missing source file ${rel}`);
  return text;
};

function countAll(text: string, re: RegExp): number {
  return [...text.matchAll(re)].length;
}

describe("the three frozen export handlers now report through onError", () => {
  it("declares the message channel in each hook", () => {
    for (const [name, spec] of Object.entries(HOOKS)) {
      expect(textOf(spec.file), name).toMatch(
        /onError:\s*\(message: string \| null\) => void/,
      );
    }
  });

  it("has exactly one catch per hook: console.error + onError(message || default)", () => {
    for (const [name, spec] of Object.entries(HOOKS)) {
      const text = textOf(spec.file);
      expect(countAll(text, /\}\s*catch\s*\(/g), `${name}: catch count`).toBe(1);
      expect(text, `${name}: console.error`).toContain(
        "console.error(exportError);",
      );
      // The house shape, byte-pinned: the tool's own default fires only for
      // non-Error throws, exactly like the pixel/upscaler siblings.
      const shape =
        /onError\(\s*\(exportError instanceof Error\s*\?\s*exportError\.message\s*:\s*undefined\)\s*\|\|\s*"([^"]+)"\s*,?\s*\)/;
      const match = shape.exec(text);
      expect(match, `${name}: onError(instanceof … || default)`).not.toBeNull();
      expect(match![1], `${name}: default message`).toBe(spec.defaultMessage);
      // …and the catch wraps the awaited encode, not some earlier statement.
      expect(
        text.indexOf(spec.awaited),
        `${name}: awaited export before catch`,
      ).toBeGreaterThan(0);
      expect(
        text.indexOf(spec.awaited),
        `${name}: awaited export before catch`,
      ).toBeLessThan(text.indexOf("} catch (exportError)"));
      expect(
        text.indexOf("} catch (exportError)"),
        `${name}: catch before finally`,
      ).toBeLessThan(text.indexOf("} finally {"));
    }
  });

  it("clears the banner when a new attempt is claimed", () => {
    for (const [name, spec] of Object.entries(HOOKS)) {
      expect(textOf(spec.file), `${name}: onError(null) after the claim`).toMatch(
        spec.clear,
      );
    }
  });

  it("wires renderer.setError at all three call sites", () => {
    for (const site of CALL_SITES) {
      expect(textOf(site.file), site.file).toMatch(site.call);
    }
  });
});

/**
 * The systemic half: no `flight.tryBegin` export handler may skip its catch.
 * Brace-matched over comment/string-stripped source, because the line-based
 * first reading of this census produced three false "no catch" verdicts (a
 * nested `}` inside the tested region ended the scan early). 23 of the 24
 * sites are try/finally shapes; the 24th is lowres-generator, which emits
 * from a `canvas.toBlob` callback and discharges the same duty there
 * (`setFileError` when the browser hands back a null blob) — pinned below so
 * the carve-out cannot silently become an excuse.
 */
function strip(text: string): string {
  const out = text.split("");
  const n = text.length;
  const blank = (from: number, to: number): void => {
    for (let k = from; k < to; k++) if (out[k] !== "\n") out[k] = " ";
  };
  let i = 0;
  while (i < n) {
    const c = text[i];
    if (c === "/" && text[i + 1] === "/") {
      let j = i;
      while (j < n && text[j] !== "\n") j++;
      blank(i, j);
      i = j;
    } else if (c === "/" && text[i + 1] === "*") {
      let j = i + 2;
      while (j < n && !(text[j] === "*" && text[j + 1] === "/")) j++;
      blank(i, Math.min(j + 2, n));
      i = j + 2;
    } else if (c === '"' || c === "'" || c === "`") {
      let j = i + 1;
      while (j < n) {
        if (text[j] === "\\") j += 2;
        else if (text[j] === c) break;
        else j++;
      }
      blank(i, Math.min(j + 1, n));
      i = j + 1;
    } else {
      i++;
    }
  }
  return out.join("");
}

function matchBrace(text: string, openIdx: number): number {
  let depth = 0;
  for (let i = openIdx; i < text.length; i++) {
    if (text[i] === "{") depth++;
    else if (text[i] === "}") {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

type TryBeginSite = {
  file: string;
  line: number;
  kind: "OK" | "NO-TRY" | "NO-CATCH-AFTER-TRY" | "CATCH-NO-SIGNAL" | "UNMATCHED";
};

function scanTryBeginSites(): TryBeginSite[] {
  // Mirrors the C3 survey signal list: a catch that names the failure in any
  // of the app's error channels (state setter, onError, console, throw, …).
  const SIGNAL =
    /set[A-Z]|throw |throw\(|onError\s*[(,:]|announce\(|notify\(|alert\(|toast\(|logError|postMessage\(|buildErrorResult\(|reject\(|console\.(error|warn)\(|\.message|setFileError/;
  const sites: TryBeginSite[] = [];
  for (const { rel, text: raw } of ALL) {
    const text = strip(raw);
    let idx = -1;
    while ((idx = text.indexOf("flight.tryBegin(", idx + 1)) !== -1) {
      const line = raw.slice(0, idx).split("\n").length;
      const window = text.slice(idx, idx + 3000);
      const tryMatch = /try\s*\{/.exec(window);
      if (!tryMatch) {
        sites.push({ file: rel, line, kind: "NO-TRY" });
        continue;
      }
      const tryOpen = idx + tryMatch.index + tryMatch[0].length - 1;
      const tryClose = matchBrace(text, tryOpen);
      if (tryClose === -1) {
        sites.push({ file: rel, line, kind: "UNMATCHED" });
        continue;
      }
      const after = text.slice(tryClose + 1, tryClose + 60);
      const m = /^\s*catch/.exec(after);
      if (!m) {
        sites.push({ file: rel, line, kind: "NO-CATCH-AFTER-TRY" });
        continue;
      }
      const braceIdx = text.indexOf("{", tryClose + 1 + m.index + m[0].length - 1);
      const catchClose = matchBrace(text, braceIdx);
      const catchBody = text.slice(
        braceIdx,
        catchClose === -1 ? undefined : catchClose,
      );
      sites.push({
        file: rel,
        line,
        kind: SIGNAL.test(catchBody) ? "OK" : "CATCH-NO-SIGNAL",
      });
    }
  }
  return sites;
}

describe("no tryBegin export handler may skip its catch (C3 census)", () => {
  const sites = scanTryBeginSites();

  it("finds exactly the 51 measured sites, none without a catch", () => {
    const bad = sites.filter((site) => site.kind !== "OK" && site.kind !== "NO-TRY");
    expect(
      bad.map((site) => `${site.file}:${site.line} ${site.kind}`),
      "sites whose try/catch shape regressed",
    ).toEqual([]);
    // `reports/88` grew this family by two: `ico-converter` and
    // `pdf-converter` had each hand-rolled the synchronous re-entry ref this
    // hook exists to provide, and folding them onto `tryBegin` also bought them
    // the `Exporting...` sentence their exports had never spoken. EX-01's
    // compressor is the 27th member: its catch sits in the async body the
    // search runs in, which is where its rejections actually land. EX-02's
    // resizer batch is the 28th and EX-03's adjust the 29th; both take the same
    // shape for the same reason — an export that fails part-way has to report
    // it, not spin the button. The four-tool batch added five more (30th-34th):
    // the splitter's ZIP and per-tile handlers, the redact, collage and QR
    // exports — each takes the same shape for the same reason. The converter
    // wave added five more (35th-39th): the PDF-to-image page and ZIP
    // handlers, the HEIC export, the GIF encode and the frame ZIP — each
    // takes the same shape for the same reason. The read wave added three
    // more (40th-42nd): the diff visualization, the palette strip and the
    // histogram chart exports — each takes the same shape for the same
    // reason. The create wave added four more (43rd-46th): the beautifier
    // and combiner exports, and the passport maker's single-photo and
    // print-sheet handlers — each takes the same shape for the same reason.
    // The final wave added five more (47th-51st): the background blur, splash
    // and filters exports, and the barcode generator's PNG and SVG handlers
    // — each takes the same shape for the same reason.
    expect(sites.length, "the family changed — review the new member").toBe(51);
    expect(sites.filter((site) => site.kind === "OK").length).toBe(50);
  });

  it("keeps the single carve-out honest: lowres discharges it in the callback", () => {
    const noTry = sites.filter((site) => site.kind === "NO-TRY");
    expect(noTry.map((site) => site.file)).toEqual([
      "src/features/lowres-generator/hooks/useLowResGenerator.ts",
    ]);
    // The callback-style handler's failure path: a null blob from the browser
    // is reported where the blob would have been delivered.
    expect(
      textOf("src/features/lowres-generator/hooks/useLowResGenerator.ts"),
    ).toContain('setFileError("Failed to export image. Please try again.")');
  });
});
