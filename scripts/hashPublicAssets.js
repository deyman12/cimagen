import fs from "fs";
import path from "path";
import { createHash } from "crypto";

/**
 * Content-hashed public asset URLs (roadmap E3 / STAT-R2).
 *
 * GitHub Pages cannot set cache headers, so a redeploy that changes a file
 * under `public/` would be served stale from browsers that cached it at its
 * unhashed URL. This build-only plugin version-urls everything `public/`
 * ships, in three steps:
 *
 *   1. buildStart  — hash `public/` into units (a file is a unit; the eight
 *      runtime-composed or internally-referenced families are directory
 *      units) and turn the table into fragment replacements;
 *   2. transform (enforce "pre") — rewrite those fragments inside every
 *      bundled module (TS/TSX/JSON/CSS) before Vite/rollup hash the chunks,
 *      so a chunk's name covers the references it contains;
 *   3. closeBundle — assert every unit was referenced and that `dist`
 *      mirrors `public/`, rename the dist copies to their hashed names, and
 *      write `dist/asset-manifest.json` (deterministic) which
 *      `scripts/generateSEO.js` reads for the stub og:image URLs.
 *
 * Deviations are refused loudly: a unit with zero references, a public file
 * the app never mentions and the exclusion list does not name, or a key that
 * is a prefix of another key all fail the build instead of shipping silently.
 */

export const HASH_LEN = 8;

// Directory units: members keep their names (runtime composition, mediapipe
// glue's relative fetches, font.css's relative woff2 urls); the directory
// itself is content-addressed over all of its members.
export const DIR_UNITS = [
  "fonts/bluearchive/RoGSans",
  "fonts/bluearchive/GlowSans",
  "fonts/pocard",
  "images/bluearchive-logo",
  "images/memes_template",
  "images/pocard",
  "models/mediapipe/wasm",
  "models/tesseract/lang",
];

// Unreferenced dev tool; kept unversioned and recorded in the manifest. Any
// OTHER unreferenced public file fails the build.
export const EXCLUDED = ["generate-og-image.html"];

export function sha256Hex(buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}

export function hashFileUnitName(rel, hex) {
  const ext = path.posix.extname(rel);
  return ext
    ? `${rel.slice(0, -ext.length)}.${hex}${ext}`
    : `${rel}.${hex}`;
}

export function hashDirUnitName(dir, hex) {
  return `${dir}.${hex}`;
}

// Content address of a directory unit: sha256 over its members' paths (relative
// to the unit) and hashes, sorted — independent of enumeration order and of the
// unit's own name.
export function dirUnitHash(members) {
  const lines = members
    .map((member) => `${member.rel}\0${member.hex}\n`)
    .sort()
    .join("");
  return sha256Hex(Buffer.from(lines, "utf8"));
}

// Raw-prefix check (no path-boundary leniency): a key that is a substring of
// another key would be rewritten inside it, so any a === b, a.startsWith(b) or
// b.startsWith(a) pair is refused.
export function assertPrefixDisjoint(keys) {
  for (const a of keys) {
    for (const b of keys) {
      if (a === b) continue;
      if (a.startsWith(b) || b.startsWith(a)) {
        throw new Error(
          `hashPublicAssets: replacement keys overlap: "${a}" vs "${b}"`,
        );
      }
    }
  }
}

export function buildUnits(relPaths) {
  const dirUnits = DIR_UNITS.map((dir) => ({ dir, members: [] }));
  const files = [];
  const excluded = [];

  for (const rel of relPaths) {
    const owner = dirUnits.find((unit) => rel.startsWith(`${unit.dir}/`));
    if (owner) {
      owner.members.push(rel);
    } else if (EXCLUDED.includes(rel)) {
      excluded.push(rel);
    } else {
      files.push(rel);
    }
  }

  for (const unit of dirUnits) {
    if (unit.members.length === 0) {
      throw new Error(
        `hashPublicAssets: directory unit has no files: ${unit.dir}`,
      );
    }
  }
  const accounted =
    dirUnits.reduce((sum, unit) => sum + unit.members.length, 0) +
    files.length +
    excluded.length;
  if (accounted !== relPaths.length) {
    throw new Error(
      `hashPublicAssets: unit accounting mismatch (${accounted} of ${relPaths.length})`,
    );
  }
  return { dirUnits, files, excluded };
}

function walk(dir, base = dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walk(abs, base));
    } else {
      out.push(path.relative(base, abs).split(path.sep).join("/"));
    }
  }
  return out.sort();
}

function countOccurrences(text, needle) {
  let count = 0;
  let index = 0;
  for (;;) {
    index = text.indexOf(needle, index);
    if (index === -1) return count;
    count += 1;
    index += needle.length;
  }
}

function buildTable(root) {
  const publicDir = path.join(root, "public");
  const publicFiles = walk(publicDir);
  const { dirUnits, files, excluded } = buildUnits(publicFiles);

  const dirs = {};
  const replacements = [];
  for (const unit of dirUnits) {
    const members = unit.members.map((rel) => ({
      rel: rel.slice(unit.dir.length + 1),
      hex: sha256Hex(fs.readFileSync(path.join(publicDir, rel))),
    }));
    const hash = dirUnitHash(members);
    const name = hashDirUnitName(unit.dir, hash.slice(0, HASH_LEN));
    dirs[unit.dir] = {
      name,
      sha256: hash,
      files: members.length,
      bytes: members.reduce(
        (sum, member) =>
          sum + fs.statSync(path.join(publicDir, unit.dir, member.rel)).size,
        0,
      ),
    };
    replacements.push({ key: unit.dir, replacement: name });
  }

  const fileEntries = {};
  for (const rel of files) {
    const hash = sha256Hex(fs.readFileSync(path.join(publicDir, rel)));
    const name = hashFileUnitName(rel, hash.slice(0, HASH_LEN));
    fileEntries[rel] = {
      name,
      sha256: hash,
      bytes: fs.statSync(path.join(publicDir, rel)).size,
    };
    replacements.push({ key: rel, replacement: name });
  }

  assertPrefixDisjoint(replacements.map((entry) => entry.key));
  return { dirs, files: fileEntries, excluded, replacements, publicFiles };
}

export function hashPublicAssetsPlugin() {
  let root = "";
  let outDir = "";
  let base = "/";
  let table = null;
  const counts = new Map();

  return {
    name: "hash-public-assets",
    apply: "build",
    enforce: "pre",
    configResolved(config) {
      root = config.root;
      outDir = path.resolve(config.root, config.build.outDir);
      base = config.base;
    },
    buildStart() {
      table = buildTable(root);
      for (const entry of table.replacements) counts.set(entry.key, 0);
    },
    transform(code, id) {
      if (!table) return null;
      const normalized = id.split(path.sep).join("/");
      const srcPrefix = `${root.split(path.sep).join("/")}/src/`;
      if (!normalized.startsWith(srcPrefix)) return null;
      const isCss = normalized.endsWith(".css");

      let output = code;
      let touched = false;
      for (const entry of table.replacements) {
        let found = 0;
        if (isCss) {
          // CSS points at public files with root-absolute URLs
          // (`url(/fonts/x.ttf)`). Vite prepends `base` only for URLs it can
          // still find under publicDir; a hashed name is not there, so without
          // folding the base in here the shipped URL would lose `/cimagen/`.
          // (Vite warns once per such URL that it "didn't resolve at build
          // time" — expected: the path resolves at runtime from the dist tree.)
          const rooted = `/${entry.key}`;
          const rootedCount = countOccurrences(output, rooted);
          if (rootedCount > 0) {
            output = output.split(rooted).join(`${base}${entry.replacement}`);
            found += rootedCount;
          }
        }
        const bareCount = countOccurrences(output, entry.key);
        if (bareCount > 0) {
          output = output.split(entry.key).join(entry.replacement);
          found += bareCount;
        }
        if (found > 0) {
          counts.set(entry.key, counts.get(entry.key) + found);
          touched = true;
        }
      }
      return touched ? { code: output, map: null } : null;
    },
    closeBundle() {
      if (!table) return;

      const neverReferenced = [...counts.entries()]
        .filter(([, count]) => count === 0)
        .map(([key]) => key);
      if (neverReferenced.length > 0) {
        throw new Error(
          `hashPublicAssets: public files with no reference in the bundle: ${neverReferenced.join(", ")}`,
        );
      }

      const publicSet = new Set(table.publicFiles);
      const distSet = new Set(walk(outDir));
      const missing = table.publicFiles.filter((rel) => !distSet.has(rel));
      if (missing.length > 0) {
        throw new Error(
          `hashPublicAssets: public files missing from dist: ${missing.join(", ")}`,
        );
      }

      const renames = [];
      for (const [dir, entry] of Object.entries(table.dirs)) {
        const distMembers = walk(path.join(outDir, dir)).map(
          (rel) => `${dir}/${rel}`,
        );
        const expected = table.publicFiles.filter((rel) =>
          publicSet.has(rel) && rel.startsWith(`${dir}/`),
        );
        if (
          distMembers.length !== expected.length ||
          distMembers.some((rel) => !expected.includes(rel))
        ) {
          throw new Error(
            `hashPublicAssets: dist does not mirror public for directory unit: ${dir}`,
          );
        }
        renames.push({ from: dir, to: entry.name });
      }
      for (const [rel, entry] of Object.entries(table.files)) {
        renames.push({ from: rel, to: entry.name });
      }

      for (const rename of renames) {
        fs.renameSync(
          path.join(outDir, rename.from),
          path.join(outDir, rename.to),
        );
        if (
          fs.existsSync(path.join(outDir, rename.from)) ||
          !fs.existsSync(path.join(outDir, rename.to))
        ) {
          throw new Error(
            `hashPublicAssets: rename failed: ${rename.from} -> ${rename.to}`,
          );
        }
        console.log(`  ${rename.from} -> ${rename.to}`);
      }

      for (const entry of table.replacements) {
        console.log(
          `  ref ${entry.key} -> ${entry.replacement} (${counts.get(entry.key)} occurrence(s))`,
        );
      }

      const manifest = {
        hashLength: HASH_LEN,
        dirs: table.dirs,
        files: table.files,
        excluded: table.excluded,
      };
      fs.writeFileSync(
        path.join(outDir, "asset-manifest.json"),
        `${JSON.stringify(manifest, null, 2)}\n`,
      );
      console.log(
        `hashPublicAssets: ${renames.length} unit(s) versioned, manifest written (${Object.keys(table.files).length} files, ${Object.keys(table.dirs).length} dirs)`,
      );
    },
  };
}
