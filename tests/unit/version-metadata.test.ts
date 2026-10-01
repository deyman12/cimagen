// §13 versioning pass. The number lives in exactly two machine-read places
// (package.json and the package-lock root) and is quoted by two human-facing
// ones (README and CHANGELOG). Nothing enforced that they agreed, so the guard
// here is drift: bump one and the others go red rather than quietly describing a
// release that has not happened.
//
// It is deliberately NOT a "cut a release" check — there is no tag in this
// repository, and §19 keeps tagging, pushing and publishing with the human owner.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = join(__dirname, "..", "..");
const read = (rel: string) => readFileSync(join(ROOT, rel), "utf8");

const pkg = JSON.parse(read("package.json")) as { version?: string };
const lock = JSON.parse(read("package-lock.json")) as {
  version?: string;
  packages?: Record<string, { version?: string }>;
};
const changelog = read("CHANGELOG.md");
const readme = read("README.md");

describe("version metadata agrees across its four homes", () => {
  it("package.json declares a semver version", () => {
    expect(pkg.version).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it("package-lock carries the same version in both of its slots", () => {
    const version = pkg.version;
    expect(version, "package.json version").toMatch(/^\d+\.\d+\.\d+$/);
    expect(lock.version, "lockfile root version").toBe(version);
    // lockfileVersion 3 repeats the root package under packages[""].
    expect(lock.packages?.[""]?.version, 'lockfile packages[""] version').toBe(
      version,
    );
  });

  it("CHANGELOG documents exactly one section for that version", () => {
    const version = pkg.version;
    const headings = [...changelog.matchAll(/^## \[(\d+\.\d+\.\d+)\]/gm)].map(
      (match) => match[1],
    );
    expect(headings.filter((seen) => seen === version)).toHaveLength(1);
  });

  it("README quotes the same version", () => {
    expect(readme).toContain("`" + pkg.version + "`");
  });

  it("the current version is not claimed as released", () => {
    // The section heading is the claim a reader trusts; a date or "Released"
    // wording there would state a release that never happened.
    const heading = changelog
      .split("\n")
      .find((line) => line.startsWith(`## [${pkg.version}]`));
    expect(heading, "the version has a changelog section").toBeDefined();
    expect(heading).toMatch(/[Uu]nreleased/);
    expect(heading).not.toMatch(/\d{4}-\d{2}-\d{2}/);
  });
});
