import { readFileSync, readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * PG-15 / PD-2: the App Icon Generator's App Name field reached nothing in the
 * exported bundle, so the name now flows hook -> `generateAppIcons` ->
 * `android/values/strings.xml`.
 *
 * The behaviour is observable at the artifact layer and is pinned there
 * (`tests/tools/app-icon.spec.ts` reads the entry out of the downloaded ZIP).
 * What that layer cannot see is the *shape of the boundary*: that one file is
 * the label's only home, that a blank name is a decision rather than an
 * accident, and that the placeholder string is no longer anywhere in `src` —
 * it was a value before this batch, and a value is exactly what leaks back into
 * an artifact. Text is the right layer for those, for the same reason
 * `per-format-export-flag.test.ts` gives: this repo has no React renderer.
 */

const ROOT = join(__dirname, "..", "..");
const read = (rel: string): string =>
  readFileSync(join(ROOT, rel), "utf8").replace(/\r\n/g, "\n");

const HOOK = "src/features/app-icon-generator/hooks/useAppIconGenerator.ts";
const LIB = "src/features/app-icon-generator/lib/appIconGenerator.ts";
const CARD = "src/features/app-icon-generator/components/AppIconSettingsCard.tsx";

const srcFiles = (dir: string, out: string[] = []): string[] => {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) srcFiles(p, out);
    else if (/\.tsx?$/.test(entry.name)) out.push(relative(ROOT, p).split(sep).join("/"));
  }
  return out;
};

const ALL_SRC = srcFiles(join(ROOT, "src"));

describe("app-icon app name: the boundary the artifact cannot show", () => {
  it("sees the whole of src, so a census that finds nothing is not a pass", () => {
    expect(ALL_SRC.length).toBeGreaterThan(200);
  });

  it("carries the name across the hook/lib boundary", () => {
    // The pre-state: the options literal was `zoom, backgroundColor,
    // androidName, badge` and the name was simply absent from it.
    expect(read(HOOK)).toContain("        appName,\n");
    expect(read(LIB)).toMatch(/appName\?: string;/);
  });

  it("treats a blank name as no name in both places that decide", () => {
    // The lib owns the export rule; the summary row must agree with it, or the
    // card promises a label the artifact will not contain.
    expect(read(LIB)).toContain("  const trimmedAppName = appName.trim();");
    expect(read(LIB)).toContain("  if (trimmedAppName) {");
    expect(read(HOOK)).toContain('["App", appName.trim() || "-"]');
  });

  it("gives the label exactly one home in the bundle", () => {
    // The path is assembled by JSZip (`folder("values")` + `file("strings.xml")`),
    // so the census pins both halves of it rather than a literal that never
    // appears in source.
    expect(ALL_SRC.filter((f) => read(f).includes('folder("values")'))).toEqual([
      LIB,
    ]);
    expect(ALL_SRC.filter((f) => read(f).includes('"strings.xml"'))).toEqual([
      LIB,
    ]);
    expect(ALL_SRC.filter((f) => read(f).includes("app_name"))).toEqual([LIB]);
    // One write site, reached through the one emitter.
    expect(ALL_SRC.filter((f) => read(f).includes("generateAndroidStringsXML")))
      .toEqual([LIB]);
  });

  it("interpolates the label only through the escaper", () => {
    const emitter = read(LIB).slice(
      read(LIB).indexOf("export function generateAndroidStringsXML"),
    );
    const body = emitter.slice(0, emitter.indexOf("\n}"));
    expect(body).toContain("${escapeAndroidResourceString(appName)}");
    // A bare `${appName}` in the same template is a valid-looking file for an
    // ordinary name and a corrupt one for the rest.
    expect(body).not.toMatch(/\$\{appName\}/);
  });

  it("keeps the placeholder out of the value, where it used to live", () => {
    // `[App Name]` was the field's initial *value*, which is how a placeholder
    // ends up printed on a phone mockup and — once the name reaches the
    // artifact — compiled into a real app's launcher label.
    const holders = ALL_SRC.filter((f) => read(f).includes("[App Name]"));
    expect(holders).toEqual([]);
    // The hint moved to the attribute the rest of the product uses for it.
    expect(read(CARD)).toContain('placeholder="My App"');
  });

  it("leaves the sibling field that already worked alone", () => {
    // `androidName` reached the bundle before this batch; renaming or escaping
    // it here would silently change every icon's filename.
    expect(read(HOOK)).toContain("        androidName,\n");
    expect(read(LIB)).toContain("androidName = \"ic_launcher\"");
  });
});
