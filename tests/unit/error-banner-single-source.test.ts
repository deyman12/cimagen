import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * D5 — the error box is one component now. Before this phase the same
 * `rgba(239,68,68,*)` banner was rendered by 17 feature-local
 * `*ErrorBanner.tsx` clones and 12 hand-written page blocks; three sites used
 * `mb-4`, eleven had no icon, one named its prop `message`. The migration
 * deleted every clone in favour of `shared/ui/ErrorBanner.tsx` (icon,
 * `mb-6`, prop `error`, `role="alert"`). This census keeps the family whole:
 * a re-cloned banner, a drifting margin, a lost role, or a tool that stops
 * importing the shared component all fail here. Source census rather than
 * render test, like the C3/B12 specs — the repo has no React renderer in
 * devDependencies, so the render itself is gated by the browser arms in
 * `tests/tools/export-failure-banner.spec.ts`.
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

const SHARED = "src/shared/ui/ErrorBanner.tsx";
const MARKER = "flex items-start gap-3 px-4 py-3 rounded-xl";

describe("the error box is one component (D5 single-source census)", () => {
  it("renders from exactly one file in src", () => {
    const withMarker = ALL.filter((entry) => entry.text.includes(MARKER));
    expect(withMarker.map((entry) => entry.rel)).toEqual([SHARED]);
  });

  it("has no feature-local ErrorBanner components left", () => {
    const clones = ALL.filter(
      (entry) => /\/[A-Za-z]*ErrorBanner\.tsx$/.test(entry.rel) && entry.rel !== SHARED,
    );
    expect(clones.map((entry) => entry.rel)).toEqual([]);
    const badImports = ALL.filter((entry) =>
      /from "[^"]*features[^"]*ErrorBanner\.tsx"/.test(entry.text),
    );
    expect(badImports.map((entry) => entry.rel)).toEqual([]);
  });

  it("carries the normalized convention", () => {
    const text = textOf(SHARED);
    expect(text).toContain('role="alert"');
    expect(text).toContain(
      `className="mb-6 ${MARKER} text-sm animate-fade-in"`,
    );
    expect(text).toContain(
      '<AlertCircle size={18} className="flex-shrink-0 mt-0.5" />',
    );
    expect(text).toContain("<span>{error}</span>");
    expect(text).toContain("error: string | null | undefined;");
    expect(text).toContain("if (!error) {");
  });

  it("is imported by every tool that renders an error (29 sites)", () => {
    const importers = ALL.filter((entry) =>
      /from "[^"]*shared\/ui\/ErrorBanner\.tsx";/.test(entry.text),
    );
    expect(importers.length).toBe(29);
    for (const entry of importers) {
      expect(entry.text, entry.rel).toContain("<ErrorBanner ");
    }
  });
});
