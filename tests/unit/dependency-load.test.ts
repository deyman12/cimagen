import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, sep } from "node:path";
import { describe, expect, it } from "vitest";

import { appRoutes } from "../../src/app/routes.js";

/**
 * IN-09: the dependency-load inventory, and the part of it the tree can answer.
 *
 * `audits/roadmap/03` asked for this "before any new runtime dependency is even
 * discussed", and the row arrived carrying three premises. Two did not survive
 * measurement (`reports/117`): "38 direct" is `dependencies` +
 * `devDependencies`, of which 23 can reach a browser; and `manualChunks` being
 * unset is true but is not an unmet remedy — Rollup's default split already
 * keeps every heavy library in exactly one route chunk. The third, "2/3 of
 * shipped bytes are models", was 66.2 % of `dist/` and is **0 % of a page
 * load**: model bytes move only when a job runs, while the font set moves on
 * every route. QL-6 trimmed the unreachable wasm pair, which moved that share to
 * 57.3 %.
 *
 * So this guard pins what the tree can prove and refuses a document that stops
 * matching it: the dependency split, the shell's static closure, the single
 * owner of the three EXIF parsers, the two files that pin a package CDN, the six
 * `@font-face` rules and their byte total, the six-file model ledger, and the
 * absence of `manualChunks`. Every membership is **derived by walking `src/`**,
 * never curated (the PG-30 lesson, `reports/108` §1), and each detector is a
 * function the mutant battery below feeds a planted tree, so a detector that
 * matches nothing fails instead of passing quietly.
 *
 * What it cannot prove is magnitude — that a route got slower, or that the job
 * deltas in `docs/dependency-load.md` §4–§5 still hold on another browser on
 * another day. Those are runtime claims, and they carry a report number.
 */

const ROOT = join(__dirname, "..", "..");

/** The document this guard keeps in agreement with the tree. */
const DOC = "docs/dependency-load.md";

const read = (rel: string): string =>
  readFileSync(join(ROOT, rel), "utf8").replace(/\r\n/g, "\n");

const relFromRoot = (abs: string): string =>
  abs.slice(ROOT.length + 1).split(sep).join("/");

function walk(absDir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(absDir, { withFileTypes: true })) {
    const full = join(absDir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else out.push(relFromRoot(full));
  }
  return out.sort();
}

const manifest = JSON.parse(read("package.json")) as {
  dependencies: Record<string, string>;
  devDependencies: Record<string, string>;
};
const RUNTIME_DEPS = Object.keys(manifest.dependencies).sort();
const DEV_DEPS = Object.keys(manifest.devDependencies).sort();

/** 25 + 16 = 41 direct, counted the way the row counted it (the row
 * itself said 38, when the split was 23 + 15). */
const DIRECT_TOTAL = RUNTIME_DEPS.length + DEV_DEPS.length;

/**
 * The five packages every route pays for, plus the one CSS import that is not a
 * browser cost. Both derived and both pinned: a sixth name means a new shell
 * dependency, which is the decision this row exists to make expensive.
 */
const SHELL_PACKAGES = [
  "lucide-react",
  "react",
  "react-dom",
  "react-helmet-async",
  "react-router-dom",
];
const SHELL_CSS_PACKAGES = ["tailwindcss"];
const SHELL_FILES = [
  "src/app/App.tsx",
  "src/app/main.tsx",
  "src/app/providers/ThemeContext.tsx",
  "src/index.css",
  "src/shared/lib/fileValidation.ts",
  "src/shared/model/modelAssets.ts",
  "src/shared/model/modelGate.ts",
  "src/shared/model/modelVault.ts",
  // Area-1 header pass (5b0d231) put the compact theme control in the shell. It
  // imports only `useTheme` (ThemeContext, already here) and `lucide-react`
  // (already a shell package), so the five-package bill is unchanged — the file
  // set grew by one local module and the census had to follow the closure.
  "src/shared/ui/AnimatedThemeToggler.tsx",
  "src/shared/ui/Footer.tsx",
  "src/shared/ui/Header.tsx",
  "src/shared/ui/ModelConsentDialog.tsx",
  "src/shared/ui/StatusAnnouncer.tsx",
];

/** Three EXIF parsers, one owner file — PG-18's starting fact. */
const EXIF_PACKAGES = ["exif-reader", "exifr", "exifreader"];
const EXIF_OWNER = "src/features/metadata-viewer/lib/metadataExtractor.ts";

/** A package-asset CDN: a host the *product* chose, not one a visitor typed. */
const CDN_HOSTS = [
  "cdn.jsdelivr.net",
  "unpkg.com",
  "cdnjs.cloudflare.com",
  "esm.sh",
  "storage.googleapis.com",
  "tfhub.dev",
];
/**
 * One file spells the third-party model URLs (QL-1): the download manifest the
 * consent gate and the vault both key off. A feature that wants a model asks the
 * manifest for it, so the disclosed identity, the measured size and the fetched
 * URL cannot drift apart.
 */
const CDN_OWNERS = ["src/shared/model/modelAssets.ts"];

/** The tile host, inventoried apart because a tile request carries a location. */
const TILE_HOST = "tile.openstreetmap.org";
const TILE_OWNERS = [
  "src/features/metadata-viewer/components/MetadataLocationCard.tsx",
];

const FONT_BYTES = 2_246_612;
// QL-6: `vision_wasm_module_internal.{js,wasm}` (11,834,288 bytes) left the
// tree — the fileset resolver is called with one argument, so the
// module-loading name is never formed.
const MODEL_BYTES = 37_928_847;
const MODEL_FILES = 11;

const comma = (n: number): string =>
  n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");

// ---------------------------------------------------------------------------
// Detectors. Each takes a `Map<rel, text>`, so the real tree and a planted tree
// go through one code path.
// ---------------------------------------------------------------------------

const STATIC_SPEC =
  /(?:\bimport|\bexport)(?:\s+(?!from\s)(?:[^('";]*?\sfrom\s)?)?\s*['"]([^'"]+)['"]/g;
const DYNAMIC_SPEC = /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g;
const CSS_IMPORT_SPEC = /@import\s+['"]([^'"]+)['"]/g;
const CSS_URL_SPEC = /url\(['"]?([^'")]+)['"]?\)/g;
const FONT_FACE_BLOCK = /@font-face\s*\{[^}]*\}/g;

/** The bare package name a specifier resolves to, or `null` for a relative one. */
function bareName(spec: string): string | null {
  if (
    spec.startsWith(".") ||
    spec.startsWith("/") ||
    spec.startsWith("\0") ||
    spec.startsWith("http")
  ) {
    return null;
  }
  const parts = spec.split("/");
  if (spec.startsWith("@")) {
    return parts.length >= 2 ? `${parts[0]}/${parts[1]}` : (parts[0] ?? null);
  }
  return parts[0] ?? null;
}

function specsOf(text: string, re: RegExp): string[] {
  re.lastIndex = 0;
  const out: string[] = [];
  for (const match of text.matchAll(re)) out.push(match[1] as string);
  return out;
}

const RESOLVE_EXT = ["", ".ts", ".tsx", ".js", ".jsx", ".css", "/index.ts", "/index.tsx"];

/** Resolve a relative specifier against the module map rather than against disk. */
function resolveRelative(
  spec: string,
  fromRel: string,
  keys: ReadonlySet<string>,
): string | null {
  if (!spec.startsWith(".")) return null;
  const base = join(join(fromRel, ".."), spec).replace(/\\/g, "/");
  for (const ext of RESOLVE_EXT) {
    if (keys.has(base + ext)) return base + ext;
  }
  return null;
}

type Closure = { files: string[]; packages: string[]; cssPackages: string[] };

/**
 * The static-import closure of the entry module: what a route downloads before
 * it knows which route it is on. Dynamic `import()` is deliberately not followed
 * — that half is lazy, and the line between the two is what this arm protects.
 */
function shellClosure(
  modules: ReadonlyMap<string, string>,
  entry = "src/app/main.tsx",
): Closure {
  const keys = new Set(modules.keys());
  const seen = new Set<string>([entry]);
  const stack: string[] = [entry];
  const packages = new Set<string>();
  const cssPackages = new Set<string>();
  while (stack.length > 0) {
    const rel = stack.pop() as string;
    const text = modules.get(rel);
    if (text === undefined) continue;
    if (rel.endsWith(".css")) {
      for (const spec of specsOf(text, CSS_IMPORT_SPEC)) {
        const name = bareName(spec);
        if (name) cssPackages.add(name);
      }
      continue;
    }
    for (const spec of specsOf(text, STATIC_SPEC)) {
      const name = bareName(spec);
      if (name !== null) {
        packages.add(name);
        continue;
      }
      const next = resolveRelative(spec, rel, keys);
      if (next !== null && !seen.has(next)) {
        seen.add(next);
        stack.push(next);
      }
    }
  }
  return {
    files: [...seen].sort(),
    packages: [...packages].sort(),
    cssPackages: [...cssPackages].sort(),
  };
}

function importersByPackage(
  modules: ReadonlyMap<string, string>,
): Map<string, string[]> {
  const out = new Map<string, Set<string>>();
  const record = (name: string, rel: string): void => {
    const set = out.get(name) ?? new Set<string>();
    set.add(rel);
    out.set(name, set);
  };
  for (const [rel, text] of modules) {
    for (const spec of specsOf(text, STATIC_SPEC)) {
      const name = bareName(spec);
      if (name) record(name, rel);
    }
    for (const spec of specsOf(text, DYNAMIC_SPEC)) {
      const name = bareName(spec);
      if (name) record(name, rel);
    }
  }
  return new Map([...out].map(([name, set]) => [name, [...set].sort()]));
}

/** Files whose text names one of the hosts — derived, so a rename hides nothing. */
function hostOwners(modules: ReadonlyMap<string, string>, hosts: string[]): string[] {
  return [...modules.keys()]
    .filter((rel) => hosts.some((host) => (modules.get(rel) ?? "").includes(host)))
    .sort();
}

/** A `@font-face` block's family and the file its `src:` line names. */
function fontFaces(cssText: string): Array<{ family: string; file: string }> {
  const out: Array<{ family: string; file: string }> = [];
  for (const match of cssText.matchAll(FONT_FACE_BLOCK)) {
    const block = match[0];
    const family = /font-family:\s*['"]?([^'";\n]+?)['"]?\s*;/.exec(block)?.[1];
    const url = specsOf(block, CSS_URL_SPEC)[0];
    if (family !== undefined && url !== undefined) out.push({ family, file: url });
  }
  return out;
}

const configSetsManualChunks = (viteConfig: string): boolean =>
  /\bmanualChunks\b/.test(viteConfig);

function lineCells(line: string): string[] {
  if (!line.startsWith("|")) return [];
  const cells = line.slice(1).split("|").map((cell) => cell.trim());
  cells.pop();
  return cells;
}

/** The rows of a markdown table, found by its exact header cells. */
function tableRows(text: string, header: string[]): string[][] {
  const wanted = header.map((cell) => cell.toLowerCase());
  const lines = text.split("\n");
  const rows: string[][] = [];
  let index = 0;
  while (index < lines.length) {
    const cells = lineCells(lines[index] as string);
    const isHeader =
      cells.length === wanted.length &&
      cells.every((cell, i) => cell.toLowerCase() === wanted[i]);
    if (isHeader) {
      index += 2; // header + separator
      while (
        index < lines.length &&
        lineCells(lines[index] as string).length === wanted.length
      ) {
        rows.push(lineCells(lines[index] as string));
        index += 1;
      }
      break;
    }
    index += 1;
  }
  return rows;
}

const stripTicks = (cell: string): string => cell.replace(/`/g, "").trim();
const digits = (cell: string): number => Number(cell.replace(/[^0-9]/g, ""));
const basename = (file: string): string => file.split("/").pop() ?? file;

const publicBytes = (files: string[]): number =>
  files.reduce((sum, file) => sum + statSync(join(ROOT, "public", file)).size, 0);

/** Every `.ts`/`.tsx`/`.js`/`.css` module under `src/`, as `rel → text`. */
function treeModules(): Map<string, string> {
  const out = new Map<string, string>();
  for (const rel of walk(join(ROOT, "src"))) {
    if (/\.(tsx?|jsx?|css)$/.test(rel)) out.set(rel, read(rel));
  }
  return out;
}

const MODULES = treeModules();
const CLOSURE = shellClosure(MODULES);
const IMPORTERS = importersByPackage(MODULES);
const DOC_TEXT = read(DOC);
const ROUTE_PATHS = appRoutes.map((route) => route.path);
const MODEL_LEDGER = walk(join(ROOT, "public", "models"));
const MODEL_ROWS = ["File", "KiB", "Fetched by"] as const;

// ---------------------------------------------------------------------------

describe("IN-09: dependency load", () => {
  it("measures the population it is about to judge", () => {
    expect(RUNTIME_DEPS.length, "runtime dependencies").toBe(28);
    expect(DEV_DEPS.length, "devDependencies").toBe(16);
    expect(DIRECT_TOTAL, "the row's 38 direct").toBe(44);
    expect(ROUTE_PATHS.length, "routes in src/app/routes.ts").toBe(48);
    expect(
      tableRows(DOC_TEXT, ["Package", "Version", "Imported by", "Load class"]).length,
      "rows in the docs/dependency-load.md dependency table",
    ).toBe(RUNTIME_DEPS.length);
  });

  it("keeps the page shell to the five packages all 38 routes pay for", () => {
    expect(CLOSURE.files, "the shell's file set moved").toEqual(SHELL_FILES);
    expect(
      CLOSURE.packages,
      `a package in the entry closure is bought by every route — docs/dependency-load.md §1 rule 1: ${CLOSURE.packages.join(", ")}`,
    ).toEqual(SHELL_PACKAGES);
    expect(
      CLOSURE.cssPackages,
      "the shell's CSS imports (a build-time cost at that site, not a browser one)",
    ).toEqual(SHELL_CSS_PACKAGES);
  });

  it("names no runtime dependency that no route asks for", () => {
    const phantoms = RUNTIME_DEPS.filter((name) => (IMPORTERS.get(name) ?? []).length === 0);
    expect(
      phantoms,
      `declared in package.json, imported nowhere in src — wire it or drop it: ${phantoms.join(", ")}`,
    ).toEqual([]);
  });

  it("keeps the three EXIF parsers behind their one owner file", () => {
    expect(
      EXIF_PACKAGES.filter((name) => RUNTIME_DEPS.includes(name)),
      "EXIF parsers among the runtime dependencies",
    ).toEqual(EXIF_PACKAGES);
    for (const name of EXIF_PACKAGES) {
      const owners = IMPORTERS.get(name) ?? [];
      expect(
        owners,
        `${name} is imported by ${owners.join(", ")}; a second owner is a second parse path for PG-18 to reconcile — docs/dependency-load.md §2`,
      ).toEqual([EXIF_OWNER]);
    }
  });

  it("names every file that pins a third-party host", () => {
    const cdn = hostOwners(MODULES, CDN_HOSTS);
    expect(
      cdn,
      `package-CDN URL literals live in these files; a third is a new offline exception docs/offline.md must also name: ${cdn.join(", ")}`,
    ).toEqual(CDN_OWNERS);
    const tiles = hostOwners(MODULES, [TILE_HOST]);
    expect(
      tiles,
      `map tiles come from these files; the request carries the image's GPS and the visitor's IP, which is why it is consent-gated: ${tiles.join(", ")}`,
    ).toEqual(TILE_OWNERS);
    expect(
      tableRows(DOC_TEXT, ["Site", "What it pins"])
        .map((row) => stripTicks(row[0] as string))
        .sort(),
      "docs/dependency-load.md §6 must name exactly the CDN owners the tree has",
    ).toEqual(CDN_OWNERS);
  });

  it("keeps the measured font bill and the CSS that produces it together", () => {
    const faces = fontFaces(read("src/index.css"));
    expect(faces.length, "@font-face rules in src/index.css").toBe(6);
    const files = faces.map((face) => face.file);
    expect(
      files.every((file) => file.startsWith("/fonts/")),
      `every shell face lives under public/fonts — found: ${files.join(", ")}`,
    ).toBe(true);
    const bytes = publicBytes(files.map((file) => file.slice(1)));
    expect(bytes, "bytes the entry CSS asks for on every route").toBe(FONT_BYTES);
    expect(
      DOC_TEXT.includes(comma(FONT_BYTES)),
      `docs/dependency-load.md must quote the font total ${comma(FONT_BYTES)}`,
    ).toBe(true);
    expect(
      tableRows(DOC_TEXT, ["Face", "File", "Bytes"])
        .map((row) => basename(stripTicks(row[1] as string)))
        .sort(),
      "the doc's font ledger must list the faces src/index.css declares",
    ).toEqual(files.map(basename).sort());
  });

  it("keeps the local model ledger and its byte total in the document", () => {
    const paths = MODEL_LEDGER.map((rel) => rel.slice("public/models/".length));
    expect(paths.length, "files under public/models").toBe(MODEL_FILES);
    expect(
      MODEL_LEDGER.reduce((sum, rel) => sum + statSync(join(ROOT, rel)).size, 0),
      "model bytes shipped in the artifact",
    ).toBe(MODEL_BYTES);
    expect(
      DOC_TEXT.includes(comma(MODEL_BYTES)),
      `docs/dependency-load.md must quote the model total ${comma(MODEL_BYTES)}`,
    ).toBe(true);
    const rows = tableRows(DOC_TEXT, [...MODEL_ROWS]);
    expect(
      rows.map((row) => stripTicks(row[0] as string)).sort(),
      "the doc's model ledger paths",
    ).toEqual([...paths].sort());
    const wrong = rows
      .map((row) => ({
        file: stripTicks(row[0] as string),
        claimed: digits(row[1] as string),
        actual: Math.round(statSync(join(ROOT, "public", "models", stripTicks(row[0] as string))).size / 1024),
      }))
      .filter((row) => row.claimed !== row.actual)
      .map((row) => `${row.file}: doc says ${row.claimed}, file is ${row.actual}`);
    expect(wrong, "a model row whose KiB is not the file's size").toEqual([]);
  });

  it("refuses a config that quietly changes the split the document describes", () => {
    expect(
      configSetsManualChunks(read("vite.config.js")),
      "vite.config.js now sets manualChunks: docs/dependency-load.md §3 measures the default split and says it is unset, so change both together",
    ).toBe(false);
  });

  it("cites only routes the registry has", () => {
    const cited = [
      ...tableRows(DOC_TEXT, ["Route", "Load KiB", "JS KiB", "Why it is bigger"]),
      ...tableRows(DOC_TEXT, ["Route", "Delta KiB", "Where it comes from"]),
    ].map((row) => stripTicks(row[0] as string));
    expect(cited.length, "route rows across §4 and §5").toBeGreaterThan(0);
    const unknown = cited.filter((route) => !ROUTE_PATHS.includes(route));
    expect(
      unknown,
      `a route in the load tables that src/app/routes.ts does not have: ${unknown.join(", ")}`,
    ).toEqual([]);
  });
});

describe("the IN-09 detector refuses the shapes it is there to catch", () => {
  /** A planted tree is the real tree plus one edit, through the same detector. */
  const planted = (extra: Record<string, string>): Map<string, string> =>
    new Map([...MODULES, ...Object.entries(extra)]);

  it("M1: sees a new package entering the shell", () => {
    const app = MODULES.get("src/app/App.tsx") ?? "";
    const closure = shellClosure(planted({ "src/app/App.tsx": `${app}\nimport DOMPurify from "dompurify";\n` }));
    expect(closure.packages, "the planted name appears").toContain("dompurify");
    expect(closure.packages, "…which is exactly the set difference the arm reports").not.toEqual(
      SHELL_PACKAGES,
    );
    // And the same arm does not mistake a lazy import for a shell cost, which is
    // the cheap way to add a dependency to one route.
    const lazy = shellClosure(
      planted({ "src/app/App.tsx": `${app}\nconst load = /* @vite-ignore */ () => import("dompurify");\n` }),
    );
    expect(lazy.packages).toEqual(SHELL_PACKAGES);
  });

  it("M2: sees a second private owner of an EXIF parser", () => {
    const owners =
      importersByPackage(
        planted({
          "src/features/planted/hooks/usePlantedProbe.ts":
            'import exifr from "exifr";\nexport const probe = exifr;\n',
        }),
      ).get("exifr") ?? [];
    expect(owners, "two owners is the pre-consolidation shape").toEqual([
      EXIF_OWNER,
      "src/features/planted/hooks/usePlantedProbe.ts",
    ]);
  });

  it("M3: sees a CDN owner appear that the doc does not name", () => {
    const owners = hostOwners(
      planted({
        "src/features/planted/lib/plantedRegistry.ts":
          'export const url = "https://unpkg.com/some-model@1/model.json";\n',
      }),
      CDN_HOSTS,
    );
    expect(owners.length, "one more file than the doc names").toBe(CDN_OWNERS.length + 1);
    expect(hostOwners(MODULES, CDN_HOSTS)).toEqual(CDN_OWNERS);
  });

  it("M4: sees a seventh @font-face and the byte total that comes with it", () => {
    const seven = `${read("src/index.css")}\n@font-face {\n  font-family: "PlantedBrand";\n  src: url("/fonts/Inkfree.ttf") format("truetype");\n}\n`;
    const faces = fontFaces(seven);
    expect(faces.length, "the face count moves").toBe(7);
    expect(
      publicBytes(faces.map((face) => face.file.slice(1))),
      "and the bill with it",
    ).toBeGreaterThan(FONT_BYTES);
    expect(fontFaces(read("src/index.css")).length).toBe(6);
  });

  it("M5: sees a document that dropped a ledger row", () => {
    const dropped = DOC_TEXT.replace(
      /^\| `mediapipe\/face\/blaze_face_short_range\.tflite`.*\n/m,
      "",
    );
    const rows = tableRows(dropped, [...MODEL_ROWS]);
    expect(rows.length, "one file the tree ships is no longer listed").toBe(MODEL_FILES - 1);
    expect(rows.length === MODEL_LEDGER.length).toBe(false);
  });

  it("M6: sees a renamed route the registry never had", () => {
    const renamed = DOC_TEXT.replace("| `/pdf-converter` | 2,928", "| `/pdf-exporter` | 2,928");
    const cited = tableRows(renamed, [
      "Route",
      "Load KiB",
      "JS KiB",
      "Why it is bigger",
    ]).map((row) => stripTicks(row[0] as string));
    expect(cited).toContain("/pdf-exporter");
    expect(cited.filter((route) => !ROUTE_PATHS.includes(route))).toEqual(["/pdf-exporter"]);
  });

  it("M7: sees a config that sets manualChunks while the doc still says unset", () => {
    expect(configSetsManualChunks(read("vite.config.js"))).toBe(false);
    expect(
      configSetsManualChunks(
        'export default defineConfig({ build: { rollupOptions: { output: { manualChunks: { vendor: ["react"] } } } } });',
      ),
    ).toBe(true);
  });

  it("M8: reads a table by its header, not by its position", () => {
    expect(tableRows(DOC_TEXT, ["Package", "Version", "Imported by", "Load class"])[0]).toEqual([
      "react",
      "^19.2.0",
      "`src/app/App.tsx` (and 150 files)",
      "shell",
    ]);
    // A header that is not there yields no rows, so a renamed column fails an
    // arm rather than comparing an empty set to an empty set.
    expect(tableRows(DOC_TEXT, ["Package", "Size", "Owner"])).toEqual([]);
    const renamedHeader = DOC_TEXT.replace(
      "| Face | File | Bytes |",
      "| Font | Path | Size |",
    );
    expect(tableRows(renamedHeader, ["Face", "File", "Bytes"])).toEqual([]);
  });
});
