import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { pathToFileURL } from "node:url";

import { describe, expect, it } from "vitest";

/**
 * E3 (roadmap STAT-R2): the build-only plugin that content-hashes every
 * public/ asset. Its refusals (unreferenced units, dist not mirroring
 * public/, overlapping keys) run inside `vite build`; this suite pins the pure
 * core those decisions are made from — the directory-unit policy, the
 * naming/hash rules, the prefix guard, the accounting that makes a silent
 * unversioned public/ file impossible, and the two rewrite behaviours (CSS
 * urls keep the /cimagen/ base folded in, JS fragments stay bare).
 */

interface HashPublicAssetsCore {
  HASH_LEN: number;
  DIR_UNITS: string[];
  EXCLUDED: string[];
  sha256Hex: (buffer: Buffer) => string;
  hashFileUnitName: (rel: string, hex: string) => string;
  hashDirUnitName: (dir: string, hex: string) => string;
  dirUnitHash: (members: Array<{ rel: string; hex: string }>) => string;
  assertPrefixDisjoint: (keys: string[]) => void;
  buildUnits: (relPaths: string[]) => {
    dirUnits: Array<{ dir: string; members: string[] }>;
    files: string[];
    excluded: string[];
  };
  hashPublicAssetsPlugin: () => {
    name: string;
    apply: string;
    enforce: string;
    configResolved: (config: {
      root: string;
      base: string;
      build: { outDir: string };
    }) => void;
    buildStart: () => void;
    transform: (code: string, id: string) => { code: string; map: null } | null;
  };
}

const ROOT = join(__dirname, "..", "..");
const SCRIPT_PATH = join(ROOT, "scripts", "hashPublicAssets.js");

// tsc -p tests runs without allowJs, so the script is loaded at runtime by URL
// instead of a type-checked static import.
const core = (await import(
  /* @vite-ignore */ pathToFileURL(SCRIPT_PATH).href
)) as HashPublicAssetsCore;

function walk(dir: string, base = dir): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full, base));
    else out.push(relative(base, full).split(sep).join("/"));
  }
  return out.sort();
}

function sha256Hex(text: Buffer | string): string {
  return createHash("sha256").update(text).digest("hex");
}

function freshPlugin() {
  const plugin = core.hashPublicAssetsPlugin();
  plugin.configResolved({
    root: ROOT,
    base: "/cimagen/",
    build: { outDir: "dist" },
  });
  plugin.buildStart();
  return plugin;
}

const publicFiles = walk(join(ROOT, "public"));

describe("hashPublicAssets unit policy", () => {
  it("pins the eight directory-unit families", () => {
    expect(core.DIR_UNITS).toEqual([
      "fonts/bluearchive/RoGSans",
      "fonts/bluearchive/GlowSans",
      "fonts/pocard",
      "images/bluearchive-logo",
      "images/memes_template",
      "images/pocard",
      "models/mediapipe/wasm",
      "models/tesseract/lang",
    ]);
  });

  it("pins the exclusion list and the hash length", () => {
    expect(core.EXCLUDED).toEqual(["generate-og-image.html"]);
    expect(core.HASH_LEN).toBe(8);
  });

  it("accounts for every public/ file exactly once (dir / file / excluded)", () => {
    const { dirUnits, files, excluded } = core.buildUnits(publicFiles);
    const memberTotal = dirUnits.reduce(
      (sum, unit) => sum + unit.members.length,
      0,
    );
    expect(memberTotal + files.length + excluded.length).toBe(publicFiles.length);
    expect(excluded).toEqual(["generate-og-image.html"]);
    expect(files).toContain("samples/dummy-raw-html.html");
    for (const unit of dirUnits) {
      for (const member of unit.members) {
        expect(member.startsWith(`${unit.dir}/`)).toBe(true);
      }
    }
  });

  it("refuses a tree in which a directory family is missing", () => {
    expect(() => core.buildUnits(["images/sample-imagetopdf.webp"])).toThrow(
      /directory unit has no files: fonts\/bluearchive\/RoGSans/,
    );
  });

  it("passes the real key set through the prefix guard and refuses overlaps", () => {
    const { files } = core.buildUnits(publicFiles);
    expect(() =>
      core.assertPrefixDisjoint([...core.DIR_UNITS, ...files]),
    ).not.toThrow();
    expect(() =>
      core.assertPrefixDisjoint(["images/pocard", "images/pocards"]),
    ).toThrow(/overlap/);
    expect(() =>
      core.assertPrefixDisjoint(["images/pocard/1.png", "images/pocard"]),
    ).toThrow(/overlap/);
  });
});

describe("hashPublicAssets naming", () => {
  it("inserts the hash before the final extension", () => {
    expect(core.hashFileUnitName("fonts/Inter_18pt-Regular.ttf", "0123abcd")).toBe(
      "fonts/Inter_18pt-Regular.0123abcd.ttf",
    );
    expect(core.hashFileUnitName("images/multi.dot.name.png", "deadbeef")).toBe(
      "images/multi.dot.name.deadbeef.png",
    );
    expect(core.hashFileUnitName("samples/no-extension", "deadbeef")).toBe(
      "samples/no-extension.deadbeef",
    );
  });

  it("suffixes directory units without touching member names", () => {
    expect(core.hashDirUnitName("images/pocard", "cafe0000")).toBe(
      "images/pocard.cafe0000",
    );
  });

  it("hashes a directory unit over sorted member lines, order-independent", () => {
    const members = [
      { rel: "b.ttf", hex: "bb".repeat(32) },
      { rel: "a.png", hex: "aa".repeat(32) },
    ];
    // Independent re-derivation of the documented byte spec: sorted
    // `relpath\0member-sha256\n` lines.
    const expected = createHash("sha256")
      .update(`a.png\0${"aa".repeat(32)}\nb.ttf\0${"bb".repeat(32)}\n`)
      .digest("hex");
    expect(core.dirUnitHash(members)).toBe(expected);
    expect(core.dirUnitHash([...members].reverse())).toBe(expected);
    const changed = [
      { rel: "b.ttf", hex: "cc".repeat(32) },
      { rel: "a.png", hex: "aa".repeat(32) },
    ];
    expect(core.dirUnitHash(changed)).not.toBe(expected);
  });
});

describe("hashPublicAssets rewrite rules (E3)", () => {
  it("folds base into root-absolute CSS urls, leaves JS fragments bare", () => {
    const plugin = freshPlugin();
    const hex = sha256Hex(
      readFileSync(join(ROOT, "public", "fonts", "Inter_18pt-Regular.ttf")),
    ).slice(0, core.HASH_LEN);

    const css = `@font-face { src: url(/fonts/Inter_18pt-Regular.ttf) format("truetype"); }`;
    const cssResult = plugin.transform(css, join(ROOT, "src", "index.css"));
    expect(cssResult?.code).toBe(
      `@font-face { src: url(/cimagen/fonts/Inter_18pt-Regular.${hex}.ttf) format("truetype"); }`,
    );

    const js = `const fontUrl = import.meta.env.BASE_URL + "fonts/Inter_18pt-Regular.ttf";`;
    const jsResult = plugin.transform(
      js,
      join(ROOT, "src", "shared", "lib", "fontLoader.ts"),
    );
    expect(jsResult?.code).toBe(
      `const fontUrl = import.meta.env.BASE_URL + "fonts/Inter_18pt-Regular.${hex}.ttf";`,
    );
  });

  it("rewrites a directory-unit member to the unit's hashed dir, member name kept", () => {
    const plugin = freshPlugin();
    const memeDir = join(ROOT, "public", "images", "memes_template");
    const members = walk(memeDir).map((rel) => ({
      rel,
      hex: sha256Hex(readFileSync(join(memeDir, rel))),
    }));
    const first = members[0];
    if (!first) throw new Error("images/memes_template is empty");
    const dirHash = sha256Hex(
      members
        .map((member) => `${member.rel}\0${member.hex}\n`)
        .sort()
        .join(""),
    ).slice(0, core.HASH_LEN);

    const js = `const url = BASE + "images/memes_template/${first.rel}";`;
    const result = plugin.transform(
      js,
      join(ROOT, "src", "features", "meme-generator", "lib", "memeTemplates.ts"),
    );
    expect(result?.code).toBe(
      `const url = BASE + "images/memes_template.${dirHash}/${first.rel}";`,
    );
  });

  it("leaves refs with no unit untouched (unknown names — E2a cleared the dead og:image family)", () => {
    const plugin = freshPlugin();
    const dead = `{ "image": "/cimagen/images/sample-handwritten.webp" }`;
    expect(
      plugin.transform(dead, join(ROOT, "src", "config", "seo-pages.json")),
    ).toBeNull();
  });

  it("ignores modules outside src/", () => {
    const plugin = freshPlugin();
    const outside = `url(/fonts/Inter_18pt-Regular.ttf)`;
    expect(plugin.transform(outside, join(ROOT, "index.html"))).toBeNull();
    expect(
      plugin.transform(
        outside,
        join(ROOT, "node_modules", "some-lib", "style.css"),
      ),
    ).toBeNull();
  });
});

describe("hashPublicAssets build wiring (E3)", () => {
  it("stays build-only and pre-enforced", () => {
    const plugin = core.hashPublicAssetsPlugin();
    expect(plugin.name).toBe("hash-public-assets");
    expect(plugin.apply).toBe("build");
    expect(plugin.enforce).toBe("pre");
  });

  it("is registered in vite.config.js", () => {
    const config = readFileSync(join(ROOT, "vite.config.js"), "utf8");
    expect(config).toContain('from "./scripts/hashPublicAssets.js"');
    expect(config).toContain("hashPublicAssetsPlugin()");
  });

  it("generateSEO.js maps its og:image urls through the manifest", () => {
    const seo = readFileSync(join(ROOT, "scripts", "generateSEO.js"), "utf8");
    expect(seo).toContain("asset-manifest.json");
    expect(seo).toContain("mapPublicAssetUrl(page.image)");
    expect(seo).toContain("mapPublicAssetUrl(seoConfig.defaultImage)");
  });
});
