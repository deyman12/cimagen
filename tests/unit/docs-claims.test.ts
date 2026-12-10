import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { appRoutes, nonCatalogueRoutes } from "../../src/app/routes.js";
import { tools } from "../../src/content/tools.js";

/**
 * PG-19 — the documentation set must not contradict the tree it describes.
 *
 * The row's own complaint was that a resumed agent reads the doc and trusts it
 * over the repository: `docs/offline.md` asserted "25 of 29" three tools after
 * the catalogue grew, `docs/testing.md` asserted "18 of 30 tools get a dedicated
 * spec" after PG-31 had given all of them one, and `docs/development.md` step 4
 * told a contributor to keep a fourth copy of the SEO metadata in sync in a file
 * that has not held a copy since IN-06. Hand-corrected prose heals that once;
 * the number is wrong again the day a route lands, and the next agent cannot
 * tell which of the two is stale.
 *
 * So this guard does not pin the numbers. It **derives** them — from
 * `src/app/routes.ts`, from `src/content/tools.ts`, from the filesystem, from
 * `.github/workflows/deploy.yml` — and refuses a document that disagrees. The
 * scopes are derived too: `README.md` plus every `docs/*.md`, read with
 * `readdirSync`, so a new document is covered by the same questions rather than
 * by being remembered (the PG-30 lesson, applied to a doc set).
 *
 * What it can prove and what it cannot. It can prove a cited path exists, a
 * count matches the tree, the README's showcase is the catalogue, and the CI
 * claim matches the workflow. It cannot prove a *sentence* is true — that a
 * description of behaviour still describes the behaviour. Those stay the
 * phase-report and review problem, and the historical figures below are exempt
 * by name rather than derived, because a measurement taken at `reports/90` is
 * supposed to keep the number it measured.
 *
 * One exception, earned by measurement: a sentence a phase **proved false** is
 * refused by name (`REFUSED` below). No derived count moves when such a sentence
 * is re-typed, so the ledger is the only thing between "fixed in Q1c" and
 * "silently true again in Q4".
 */

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");

/**
 * The tool routes: the registry minus the home page and minus the product
 * surfaces the catalogue deliberately does not carry. The second half is read
 * from `nonCatalogueRoutes`, so a surface that joins it cannot quietly become a
 * phantom tool in every count the docs make — and the docs' "32 browser tools"
 * stays the measurement of tools, not of routes.
 */
const TOOL_ROUTES = appRoutes
  .filter((route) => route.path !== "/" && !nonCatalogueRoutes.includes(route.path))
  .map((route) => route.path.slice(1))
  .sort();
const TOOL_COUNT = TOOL_ROUTES.length;
const ROUTE_COUNT = appRoutes.length;

/** README.md + docs/*.md, derived rather than curated. */
function docFiles(): string[] {
  const docs = readdirSync(join(ROOT, "docs"))
    .filter((name) => name.endsWith(".md"))
    .map((name) => `docs/${name}`)
    .sort();
  return ["README.md", ...docs];
}

const DOCS = docFiles();

const read = (rel: string): string => readFileSync(join(ROOT, rel), "utf8");

/**
 * Historical figures. Each is a measurement of the *past* state, quoted so the
 * reader can see what changed; the guard refuses one that has drifted into
 * looking like a present-tense claim by requiring the exact phrase to be listed.
 */
const HISTORICAL: ReadonlyArray<{ file: string; phrase: string; why: string }> =
  [
    {
      file: "docs/testing.md",
      phrase: "18 of 30",
      why: "PG-31's pre-state, quoted in the sentence that replaces it",
    },
  ];

/**
 * Sentences a phase **measured false**, refused wherever they appear in the doc
 * set. Each carries the measurement that killed it, so a re-typed claim is
 * argued with rather than merely turned red: `HISTORICAL` above exempts numbers
 * that are honestly past-tense, this refuses claims that are honestly gone.
 */
const REFUSED: ReadonlyArray<{ phrase: RegExp; killedBy: string }> = [
  {
    phrase: /no offline infrastructure/i,
    killedBy:
      "QL-1..QL-4 put a Cache Storage vault and a size ledger in the app; the shell is still cache luck, the model bytes are not",
  },
  {
    phrase: /downloads? model weights on first (?:use|run)/i,
    killedBy:
      "DEC-Q4-1: a dialog names the file, its size and its host before the first byte moves",
  },
  {
    phrase: /CDNs? on first run/i,
    killedBy:
      "the same gate — a first run asks, it does not reach (docs/offline.md's table is the census of what it then fetches)",
  },
];

/**
 * Doc text with markdown emphasis and code spans removed, so `*no* offline
 * infrastructure` is refused as plainly as the unmarked spelling. Without this
 * the refusal is escapable by adding two asterisks.
 */
function plainText(text: string): string {
  return text.replace(/[*_`]/g, "");
}

function refusedSentences(file: string, text: string): string[] {
  const plain = plainText(text);
  return REFUSED.flatMap((entry) => {
    const match = plain.match(entry.phrase);
    return match
      ? [`${file}: "${match[0]}" — ${entry.killedBy}`]
      : [];
  });
}

/**
 * Cited source paths. `shared/` in prose means `src/shared/`; every other root
 * is written as it exists.
 */
function citedPaths(text: string): string[] {
  const found = text.match(
    /(?:src|shared|scripts|tests|public|docs|\.github)\/[\w./-]+\.\w+/g,
  );
  if (!found) return [];
  return [...new Set(found)];
}

function resolveCitedPath(cited: string): string {
  return cited.startsWith("shared/") ? `src/${cited}` : cited;
}

function citedTestBasenames(text: string): string[] {
  // `tests/tools/<slug>.spec.ts` is a template a contributor fills in, not a
  // citation — a name whose match starts right after `<` is a placeholder.
  const found = [...text.matchAll(/([\w-]+\.(?:test|spec)\.ts)/g)];
  return [
    ...new Set(
      found
        .filter((match) => text[match.index - 1] !== "<")
        .map((match) => match[1] as string),
    ),
  ];
}

function walkTests(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(join(ROOT, dir), { withFileTypes: true })) {
    const rel = `${dir}/${entry.name}`;
    if (entry.isDirectory()) out.push(...walkTests(rel));
    else out.push(rel);
  }
  return out;
}

const TEST_FILES = walkTests("tests");

/** The label-walking locators PG-36 made unnecessary. */
const LABEL_WALK = [
  "following-sibling::button",
  "following::input[@type='range']",
  "following-sibling::input",
];

function labelWalkSites(): string[] {
  // This file is the detector's own source, so it necessarily contains the
  // patterns it refuses elsewhere.
  return TEST_FILES.filter(
    (rel) =>
      rel !== "tests/unit/docs-claims.test.ts" &&
      LABEL_WALK.some((pattern) => read(rel).includes(pattern)),
  );
}

/**
 * The per-tool network-exception table in `docs/offline.md` — the rows that make
 * its "N of 32 make zero third-party requests" true. One table in that file, so
 * its data rows are the exemption list.
 */
function offlineExceptions(): number {
  return read("docs/offline.md")
    .split("\n")
    .filter(
      (line) =>
        line.startsWith("| ") &&
        !line.startsWith("| Tool |") &&
        !line.startsWith("|---"),
    ).length;
}

/**
 * A fraction that claims to count tools — `28 of 32`, `18 of 30 tools`. Located
 * line by line and required to share its line with the word "tool", so prose
 * fractions that count something else (`5 of 7 names proved`, `0 of 19 had
 * htmlFor`) are not swept into an exemption list they do not belong on.
 */
function toolFractions(text: string) {
  const hits: Array<{ phrase: string; n: number; m: number; line: number }> =
    [];
  text.split("\n").forEach((line, index) => {
    if (!/tool/i.test(line)) return;
    for (const match of line.matchAll(/(\d+)\s+of\s+(\d+)/g)) {
      hits.push({
        phrase: match[0],
        n: Number(match[1]),
        m: Number(match[2]),
        line: index + 1,
      });
    }
  });
  return hits;
}

/**
 * Every count claim in one document that disagrees with the tree. Exposed to the
 * planted-pre-fix block below so that block tests this function rather than a
 * copy of it.
 */
function staleToolClaims(file: string, text: string, exceptions: number): string[] {
  const isHistorical = (phrase: string) =>
    HISTORICAL.some(
      (entry) => entry.file === file && phrase.includes(entry.phrase),
    );
  const hits: string[] = [];
  for (const pattern of [
    /(\d+) browser tools/g,
    /(\d+) slices/g,
    /home \+ (\d+) tools/g,
  ]) {
    for (const match of text.matchAll(pattern)) {
      const phrase = match[0] as string;
      if (isHistorical(phrase)) continue;
      if (!match.slice(1).map(Number).every((n) => n === TOOL_COUNT)) {
        hits.push(`${file}: "${phrase}"`);
      }
    }
  }
  for (const fraction of toolFractions(text)) {
    if (isHistorical(fraction.phrase)) continue;
    // Either the line counts every tool, or it counts every tool minus the
    // named network exceptions — which is derived from the table, not
    // remembered. Anything else is a stale claim about a grown catalogue.
    const everyTool = fraction.n === TOOL_COUNT && fraction.m === TOOL_COUNT;
    const minusExceptions =
      fraction.m === TOOL_COUNT && TOOL_COUNT - fraction.n === exceptions;
    if (!everyTool && !minusExceptions) {
      hits.push(`${file}: "${fraction.phrase}" (line ${fraction.line})`);
    }
  }
  return hits;
}

function staleStubClaims(text: string): string[] {
  return [
    ...[...text.matchAll(/(\d+) prerendered HTML stubs/g)]
      .filter((match) => Number(match[1]) !== ROUTE_COUNT)
      .map((match) => match[0] as string),
    ...[...text.matchAll(/(\d+) total: home \+ \d+ tools/g)]
      .filter((match) => Number(match[1]) !== ROUTE_COUNT)
      .map((match) => match[0] as string),
  ];
}

function showcaseSlugs(text: string): string[] {
  return [...text.matchAll(/^\| \d+ \| .*cimagen\/([a-z0-9-]+)\)/gm)].map(
    (match) => match[1] as string,
  );
}

describe("documentation claims (PG-19)", () => {
  it("measures the population it is about to judge", () => {
    // Two independent registries must agree before a document is allowed to
    // count them, or the guard would be pinning one hand-written number to
    // another.
    expect(TOOL_COUNT, "tool routes in src/app/routes.ts").toBe(50);
    expect(
      tools
        .map((tool) => tool.href.slice(1))
        .filter((href) => href !== "")
        .sort(),
      "catalogue hrefs must be exactly the tool routes",
    ).toEqual(TOOL_ROUTES);
    expect(DOCS.length, "README + docs/*.md").toBeGreaterThan(1);
  });

  it("cites paths that exist", () => {
    const missing = DOCS.flatMap((file) =>
      citedPaths(read(file))
        .filter((cited) => !existsSync(join(ROOT, resolveCitedPath(cited))))
        .map((cited) => `${file}: ${cited}`),
    );
    expect(
      missing,
      "dead paths cited in the docs set (a bare .js is exactly the shape audits/features/01 was full of): " +
        missing.join(", "),
    ).toEqual([]);
  });

  it("cites test files that exist", () => {
    const basenames = new Set(TEST_FILES.map((rel) => rel.split("/").pop()));
    const ghosts = DOCS.flatMap((file) =>
      citedTestBasenames(read(file))
        .filter((name) => !basenames.has(name))
        .map((name) => `${file}: ${name}`),
    );
    expect(
      ghosts,
      `a guard or spec named in the docs that is not in tests/: ${ghosts.join(", ")}`,
    ).toEqual([]);
  });

  it("counts the catalogue the way the catalogue counts itself", () => {
    const exceptions = offlineExceptions();
    const claims = DOCS.flatMap((file) =>
      staleToolClaims(file, read(file), exceptions),
    );
    expect(
      claims,
      `a tool count in the docs that is not the ${TOOL_COUNT} measured from routes.ts (add a HISTORICAL entry only with a reason): ${claims.join(", ")}`,
    ).toEqual([]);
  });

  it("counts the prerendered stubs the build actually writes", () => {
    const stubClaims = DOCS.flatMap((file) =>
      staleStubClaims(read(file)).map((phrase) => `${file}: ${phrase}`),
    );
    expect(
      stubClaims,
      `a stub count that is not the ${ROUTE_COUNT} routes in the registry: ${stubClaims.join(", ")}`,
    ).toEqual([]);
    // And the exemption list that makes `28 of 32` true has to stay short.
    expect(offlineExceptions(), "per-tool network exceptions").toBe(4);
  });

  it("does not re-assert a sentence a phase measured false", () => {
    const hits = DOCS.flatMap((file) => refusedSentences(file, read(file)));
    expect(
      hits,
      `a claim the roadmap already disproved, still standing in the docs: ${hits.join(" | ")}`,
    ).toEqual([]);
  });

  it("states the suite's real shape", () => {
    const testing = read("docs/testing.md");
    const counts = [...testing.matchAll(/(smoke|tools|security|reliability|workers|persistence|perf|unit)\/\s+#.*?\((\d+) specs?\)/g)];
    const measured: Record<string, number> = {};
    for (const folder of ["smoke", "tools"] as const) {
      measured[folder] = readdirSync(join(ROOT, "tests", folder)).filter((name) =>
        name.endsWith(".spec.ts"),
      ).length;
    }
    expect(counts.length, "folder counts stated in the layout block").toBe(2);
    for (const match of counts) {
      const folder = match[1] as "smoke" | "tools";
      const claimed = Number(match[2]);
      expect(
        claimed,
        `docs/testing.md says ${claimed} ${folder} specs, the folder holds ${measured[folder]}`,
      ).toBe(measured[folder]);
    }
  });

  it("shows every tool, and only tools, in the README showcase", () => {
    const rows = showcaseSlugs(read("README.md"));
    expect(rows.length, "showcase rows").toBe(TOOL_COUNT);
    expect(
      [...new Set(rows)].sort(),
      "the showcase and the homepage catalogue must name the same tools",
    ).toEqual(TOOL_ROUTES);
  });

  it("describes the pipeline the workflow runs", () => {
    const workflow = read(".github/workflows/deploy.yml");
    const gateCommands = ["npm run lint", "npm run typecheck", "npm run build", "npm test"];
    const runCommands = gateCommands.filter((command) =>
      new RegExp(`run: ${command.replace(/[.*+?^{}()|[\]\\]/g, "\\$&")}$`, "m").test(
        workflow,
      ),
    );

    const deployment = read("docs/deployment.md");
    const unlisted = runCommands.filter(
      (command) => !deployment.includes(command),
    );
    expect(
      unlisted,
      `deploy.yml runs these and docs/deployment.md does not mention them: ${unlisted.join(", ")}`,
    ).toEqual([]);

    const testing = read("docs/testing.md");
    if (runCommands.includes("npm test")) {
      expect(
        testing,
        "the suite is wired to CI; docs/testing.md must not claim it is not",
      ).not.toMatch(/No CI workflow is wired/);
    }
  });

  it("does not claim a missing association that PG-36 attached", () => {
    const sites = labelWalkSites();
    expect(
      sites,
      `a control located by walking to a sibling (${LABEL_WALK.join(" / ")}). Every caption is attached — take it by name: ${sites.join(", ")}`,
    ).toEqual([]);
    expect(
      read("docs/testing.md"),
      "the selector policy states the no-label-walk rule this arm enforces",
    ).toMatch(/No control is located by walking to a sibling/);
  });
});

describe("the docs detector refuses the pre-fix document", () => {
  /**
   * A guard that matches nothing is indistinguishable from a clean product, so
   * each arm is proven against the shape PG-19 actually found — through the same
   * functions the claims arms use, not a re-typed copy of their regexes.
   */
  it("sees a stale catalogue count", () => {
    const preFix =
      "Most tools (25 of 29) make zero third-party requests\n" +
      "The feature tree holds 29 slices\n";
    expect(staleToolClaims("docs/offline.md", preFix, 4)).toEqual([
      'docs/offline.md: "29 slices"',
      'docs/offline.md: "25 of 29" (line 1)',
    ]);
    // And it still refuses the pre-fix shape after the catalogue grew past it.
    // The resynced figure keeps the four measured exceptions (upscaler,
    // metadata map, html-to-image, OCR's worker fetch) against the current
    // catalogue: the converter wave's four tools and the read wave's three
    // tools are all zero-third-party, so the numerator grew with the
    // denominator (32 of 36 -> 36 of 40 -> 39 of 43). The create wave's three
    // tools are zero-third-party too — the passport maker reuses the
    // background remover's same-origin model through the same consent and
    // vault path — so the numerator grew again (39 of 43 -> 42 of 46). The
    // final wave's four tools are zero-third-party too — the background
    // blur by the same reuse as the passport maker — so the numerator grew
    // with the denominator once more (42 of 46 -> 46 of 50).
    const resynced = "Most tools (46 of 50) make zero third-party requests";
    expect(staleToolClaims("docs/offline.md", resynced, 4)).toEqual([]);
  });

  it("sees a stale stub count", () => {
    // The fixture's fresh half is spelled from the same derived count the claims
    // arm judges against, so this keeps testing the shape PG-19 found — one half
    // current, one half a stale sum — instead of going stale itself every time a
    // route lands.
    expect(
      staleStubClaims(
        `${ROUTE_COUNT} prerendered HTML stubs / 29 total: home + 28 tools`,
      ),
    ).toEqual(["29 total: home + 28 tools"]);
  });

  it("sees a sentence a phase measured false", () => {
    const preFix =
      "the app has *no* offline infrastructure.\n" +
      "enhanced mode downloads model weights on first use\n" +
      "a few tools also reach third-party CDNs on first run\n";
    const hits = refusedSentences("docs/offline.md", preFix);
    expect(hits.length, "one refusal per falsified sentence").toBe(
      REFUSED.length,
    );
    for (const phrase of [
      "no offline infrastructure",
      "downloads model weights on first use",
      "CDNs on first run",
    ]) {
      expect(
        hits.some((hit) => hit.includes(phrase)),
        `the ledger catches "${phrase}"`,
      ).toBe(true);
    }
    // The emphasis-plain form is refused, so the ledger cannot be dodged by
    // re-marking the same words.
    expect(
      refusedSentences("README.md", "there is no *offline* infrastructure"),
    ).toHaveLength(1);
    // And a sentence that only shares a word with the ledger stays clean.
    expect(
      refusedSentences("docs/offline.md", "the first run needs no network"),
    ).toEqual([]);
  });

  it("sees a dead path citation", () => {
    const preFix = "All inputs validated by `src/shared/lib/fileValidation.js`";
    const cited = citedPaths(preFix)[0] as string;
    expect(cited).toBe("src/shared/lib/fileValidation.js");
    expect(existsSync(join(ROOT, resolveCitedPath(cited)))).toBe(false);
  });

  it("sees a showcase that lost a tool", () => {
    const row = (n: number, slug: string) =>
      `| ${n} | <img src="public/images/x.webp" alt="t"> | T | d | [Open](https://motebaya.github.io/cimagen/${slug}) |`;
    const preFix = [row(1, "thumbnail-creator"), row(2, "wasted-creator")].join(
      "\n",
    );
    const rows = showcaseSlugs(preFix);
    expect(rows.length).toBe(2);
    expect(rows.length === TOOL_COUNT).toBe(false);
  });

  it("sees a label-walking locator", () => {
    const preFix = 'page.locator("xpath=following-sibling::button[1]")';
    expect(LABEL_WALK.some((pattern) => preFix.includes(pattern))).toBe(true);
  });

  it("sees a ghost test name", () => {
    expect(citedTestBasenames("pinned by tests/unit/tool-spec-coverage.test.ts")).toEqual([
      "tool-spec-coverage.test.ts",
    ]);
    // a `<slug>` template is a placeholder a contributor fills in, not a citation
    expect(citedTestBasenames("owning spec at `tests/tools/<slug>.spec.ts`")).toEqual([]);
  });
});
