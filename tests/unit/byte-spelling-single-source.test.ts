import { readFileSync, readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";

import { describe, expect, it } from "vitest";

import { bytesLabel } from "../../src/shared/lib/fileValidation.js";

/**
 * PG-41 — the byte-size label has one owner for the spelling two features
 * already agreed on, and two named divergences that this file refuses to let
 * anyone equalise by accident.
 *
 * `reports/104` §4 counted **4** independent spellings of "how big is this
 * file" and declined to fold them *inside a tool build*, promising a row. The
 * row never arrived, and the promise outlived it: `resizeBatch.ts` and
 * `resize-batch.test.ts` both carried the argument that a shared formatter
 * "would silently rewrite three existing screens". Measured on the built app
 * (`reports/124` §1) that argument was true of two screens and false of a
 * third: `/image-compressor` and `/image-resizer` print the *same* file's size
 * as the *same* string because their bodies were byte-identical, while
 * `/metadata-viewer` and `/watermark-tool` really do round differently. So the
 * fold is exactly as wide as the agreement: those two went onto
 * `shared/lib/fileValidation.ts`'s `bytesLabel` with **0** visible text change,
 * and the two divergences stay where they are, pinned, because choosing between
 * `1.41 MB` and `1.4 MB` is copy (HD-07) and not a cleanup.
 *
 * House rules inherited from `filename-single-source.test.ts`: the census walks
 * `src` by **code shape** so a fifth copy under any name is seen without editing
 * this file; counts are pinned so a partial fold cannot read as done; every
 * exemption is named with its structural reason; identity claims are *executed*
 * rather than asserted; and the detector is shown working on the pre-fold
 * spellings it exists to refuse.
 */

const ROOT = join(__dirname, "..", "..");

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...sourceFiles(full));
    else if (/\.tsx?$/.test(entry.name)) out.push(full);
  }
  return out;
}

const SRC = sourceFiles(join(ROOT, "src"));
const read = (abs: string): string => readFileSync(abs, "utf8");
const rel = (abs: string): string => relative(ROOT, abs).split(sep).join("/");

/** Body of `name` starting at its first `{`, matched by brace count. */
function bodyOf(text: string, name: string): string | null {
  const head = new RegExp(`function\\s+${name}\\s*\\([^)]*\\)\\s*(?::\\s*\\w+\\s*)?\\{`);
  const match = head.exec(text);
  if (!match) return null;
  let depth = 0;
  for (let i = match.index + match[0].length - 1; i < text.length; i++) {
    const ch = text[i];
    if (ch === "{") depth += 1;
    else if (ch === "}") {
      depth -= 1;
      if (depth === 0) return text.slice(match.index + match[0].length - 1, i + 1);
    }
  }
  return null;
}

/**
 * The family, by shape: a `: string` function whose body compares against 1024
 * *and* emits a unit suffix. This sees `formatBytes`, `bytesLabel`,
 * `formatFileSize` and any future rename, and it refuses to be a name list —
 * which is the exact mistake `reports/104` recorded and `reports/108` corrected.
 * A whole-KB label with no band switch (`kilobytes`) does not match: it never
 * picks a unit, so it is a different job (arm 6 says so with its body) — and
 * folding it into the owner would print `0.20 KB` for a 200 KB target.
 */
function byteSpellings(text: string): string[] {
  const names: string[] = [];
  for (const match of text.matchAll(/function\s+(\w+)\s*\([^)]*\)\s*:\s*string\s*\{/g)) {
    const name = match[1];
    if (!name) continue;
    const body = bodyOf(text, name) ?? "";
    if (!/\b1024\b/.test(body)) continue;
    const units = new Set<string>();
    for (const unit of body.matchAll(/\s(B|KB|MB|GB)`/g)) {
      // `matchAll` types the capture group as possibly absent, so the unit that
      // got the Set into existence is named, not assumed.
      const spelled = unit[1];
      if (spelled) units.add(spelled);
    }
    if (/units\s*=\s*\[\s*"B",\s*"KB",\s*"MB",\s*"GB"\s*\]/.test(body)) {
      for (const u of ["B", "KB", "MB", "GB"]) units.add(u);
    }
    if (units.size >= 2 && !names.includes(name)) names.push(name);
  }
  return names;
}

const OWNER_FILE = "src/shared/lib/fileValidation.ts";
const EXEMPTIONS: Record<string, string> = {
  "src/features/metadata-viewer/lib/metadataFormatting.ts": "formatFileSize",
  "src/features/watermark-tool/lib/editorLayerUtils.ts": "formatFileSize",
};

/** Stripped of comments and whitespace, so "identical" means the statements. */
function canonical(body: string): string {
  return body
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\/\/[^\n]*/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

const PRE_FOLD = {
  compressor: `function formatBytes(bytes: number | null): string {
  if (bytes === null) return "-";
  if (bytes < 1024) return \`\${bytes} B\`;
  if (bytes < 1024 * 1024) return \`\${(bytes / 1024).toFixed(1)} KB\`;
  return \`\${(bytes / (1024 * 1024)).toFixed(2)} MB\`;
}`,
  resizer: `export function bytesLabel(bytes: number): string {
  if (bytes < 1024) return \`\${bytes} B\`;
  if (bytes < 1024 * 1024) return \`\${(bytes / 1024).toFixed(1)} KB\`;
  return \`\${(bytes / (1024 * 1024)).toFixed(2)} MB\`;
}`,
};

/** The statements only: signature and braces off, comments and space normalised. */
function statements(body: string): string {
  const open = body.indexOf("{");
  const close = body.lastIndexOf("}");
  return canonical(body.slice(open + 1, close)).trim();
}

describe("the byte-spelling family has one owner and two named divergences", () => {
  it("counts every B/KB/MB spelling in src by shape, and pins the population", () => {
    const found: Array<{ file: string; names: string[] }> = [];
    for (const file of SRC) {
      const names = byteSpellings(read(file));
      if (names.length) found.push({ file: rel(file), names });
    }

    // 1 owner + 2 exemptions. A third agreeing feature would land here as a
    // fourth entry and be read as an un-owned copy, not as a fold to celebrate.
    expect(found).toHaveLength(3);
    expect(found.map((f) => f.file).sort()).toEqual(
      [OWNER_FILE, ...Object.keys(EXEMPTIONS)].sort(),
    );
    expect(found.find((f) => f.file === OWNER_FILE)?.names).toEqual(["bytesLabel"]);
  });

  it("owns a body that is the folded pair's body, statement for statement", () => {
    const owner = bodyOf(read(join(ROOT, OWNER_FILE)), "bytesLabel");
    expect(owner).not.toBeNull();
    const ownerStatements = statements(owner ?? "");

    // Executed, not argued: the two deleted bodies differ from the owner only in
    // their signature line and in the compressor's null branch, which stayed at
    // the call site. If either had drifted, this fold would be a text change.
    const compressorStatements = statements(PRE_FOLD.compressor).replace(
      /^if \(bytes === null\) return "-";\s*/,
      "",
    );

    expect(ownerStatements).toBe(statements(PRE_FOLD.resizer));
    expect(ownerStatements).toBe(compressorStatements);
  });

  it("prints the table the two folded features printed before it", () => {
    expect(bytesLabel(0)).toBe("0 B");
    expect(bytesLabel(1023)).toBe("1023 B");
    expect(bytesLabel(1024)).toBe("1.0 KB");
    expect(bytesLabel(1536)).toBe("1.5 KB");
    expect(bytesLabel(1024 * 1024 - 1)).toBe("1024.0 KB");
    expect(bytesLabel(1024 * 1024)).toBe("1.00 MB");
    expect(bytesLabel(5_011_973)).toBe("4.78 MB");
    // The three fixtures this phase measured at the surface.
    expect(bytesLabel(1_481_495)).toBe("1.41 MB");
    expect(bytesLabel(39_540)).toBe("38.6 KB");
    expect(bytesLabel(19_195)).toBe("18.7 KB");
  });

  it("keeps the null convention on the card that invented it, not in the owner", () => {
    const ownerText = read(join(ROOT, OWNER_FILE));
    expect(bodyOf(ownerText, "bytesLabel") ?? "").not.toContain("null");

    const card = read(
      join(ROOT, "src/features/image-compressor/components/CompressorPreviewCard.tsx"),
    );
    expect(card).toMatch(/originalBytes === null \? "-" : bytesLabel\(originalBytes\)/);
  });

  it("pins the two divergences so equalising them is a decision, not a tidy-up", () => {
    const metadata = read(join(ROOT, Object.keys(EXEMPTIONS)[0] ?? ""));
    const watermark = read(join(ROOT, Object.keys(EXEMPTIONS)[1] ?? ""));

    // metadata-viewer: adaptive decimals and a GB band the owner does not have.
    expect(metadata).toMatch(/value\.toFixed\(value >= 10 \|\| power === 0 \? 0 : 1\)/);
    expect(metadata).toMatch(/const units = \["B", "KB", "MB", "GB"\]/);
    // watermark-tool: one decimal in the MB band where the owner keeps two.
    expect(watermark).toMatch(
      /return `\$\{\(bytes \/ \(1024 \* 1024\)\)\.toFixed\(1\)} MB`/,
    );
    // Neither one adopts the owner silently.
    expect(metadata).not.toContain("bytesLabel");
    expect(watermark).not.toContain("bytesLabel");
  });

  it("names the whole-KB label as a different job, by its body", () => {
    const hook = read(
      join(ROOT, "src/features/image-compressor/hooks/useImageCompressor.ts"),
    );
    const body = bodyOf(hook, "kilobytes") ?? "";
    expect(body).toContain("Math.round(bytes / 1024)");
    // No band switch, so it is not in the family — executed on the detector
    // rather than argued in a comment, because this is the one shape the census
    // deliberately does not see.
    expect(/1024 \* 1024/.test(body)).toBe(false);
    expect(byteSpellings(`function kilobytes(bytes: number): string {${body.slice(
      body.indexOf("{") + 1,
      body.lastIndexOf("}"),
    )}}`)).toEqual([]);
  });

  it("counts the owner's consumers, so a partial fold cannot read as done", () => {
    let callSites = 0;
    const importers = new Set<string>();
    for (const file of SRC) {
      const text = read(file);
      if (rel(file) === OWNER_FILE) continue;
      if (/import\s*\{[^}]*\bbytesLabel\b[^}]*\}\s*from/.test(text)) importers.add(rel(file));
      callSites += (text.match(/\bbytesLabel\(/g) ?? []).length;
    }
    // 26 measured after the storage-page redesign: that page is still
    // the same one importer, it just spells more byte labels now (the overview,
    // the estimate line, status text, download buttons and the file list).
    expect(callSites).toBe(26);
    expect(importers.size).toBe(5);
    expect([...importers].sort()).toEqual([
      "src/app/StorageModelPage.tsx",
      "src/features/image-compressor/components/CompressorPreviewCard.tsx",
      "src/features/image-resizer/components/ResizerQueueCard.tsx",
      "src/features/image-resizer/hooks/useImageResizer.ts",
      "src/shared/ui/ModelConsentDialog.tsx",
    ]);
  });

  it("refuses the pre-fold spellings it exists to catch", () => {
    // Non-vacuity: the detector must see both deleted bodies as family members,
    // and must see them in the files it now reads as owner-only consumers.
    expect(byteSpellings(PRE_FOLD.compressor)).toEqual(["formatBytes"]);
    expect(byteSpellings(PRE_FOLD.resizer)).toEqual(["bytesLabel"]);

    for (const feature of ["image-compressor", "image-resizer"]) {
      const files = SRC.filter((f) => rel(f).startsWith(`src/features/${feature}/`));
      const privateCopies = files
        .filter((f) => rel(f) !== OWNER_FILE)
        .flatMap((f) => byteSpellings(read(f)));
      expect(privateCopies).toEqual([]);
    }
  });
});
