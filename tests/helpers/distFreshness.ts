import fs from "node:fs";
import path from "node:path";

/**
 * Dist freshness for the browser suite.
 *
 * The suite drives the PRODUCTION build through `vite preview`, and the preview
 * server reads `dist` from disk on every request (measured: an edit to
 * `dist/index.html` shows up in the served bytes immediately). So a `dist` that
 * was built before the last source edit makes every green run a report about
 * code that no longer exists — with `reuseExistingServer` there is not even a
 * restart to notice. `pretest` rebuilds for `npm test`, but the suite is also
 * run directly (`npx playwright test …`), which is what a mutation battery and
 * a quick manual check do.
 *
 * The fold is pure so it can be pinned without touching the filesystem; the
 * collector is the only part that stats.
 */

/** A file the production build reads. */
export interface BuildInput {
  readonly file: string;
  readonly mtimeMs: number;
}

export type Freshness =
  | { readonly ok: true }
  | {
      readonly ok: false;
      readonly reason: "no-dist" | "no-inputs" | "stale";
      readonly newestInput: BuildInput | null;
      readonly distMtimeMs: number | null;
    };

/** Directories whose every file is a build input, relative to the project root. */
const INPUT_DIRS = ["src", "public", "scripts"] as const;

/** Single-file build inputs, relative to the project root. */
const INPUT_FILES = [
  "index.html",
  "vite.config.js",
  "tsconfig.json",
  "package.json",
] as const;

/**
 * The artifact the build finishes by: `vite build` writes it and
 * `scripts/generateSEO.js` rewrites it afterwards, so its mtime is the latest
 * write a completed build performs.
 */
export const DIST_MARKER = path.join("dist", "index.html");

export function newestInput(inputs: readonly BuildInput[]): BuildInput | null {
  let newest: BuildInput | null = null;
  for (const input of inputs) {
    if (newest === null || input.mtimeMs > newest.mtimeMs) newest = input;
  }
  return newest;
}

/**
 * Decide whether `dist` can still be trusted for the current sources.
 *
 * Equal timestamps are fresh: a build that wrote the marker in the same
 * millisecond as its last input read is the normal case on a coarse clock.
 */
export function distFreshness(
  inputs: readonly BuildInput[],
  distMtimeMs: number | null,
): Freshness {
  if (distMtimeMs === null) {
    return { ok: false, reason: "no-dist", newestInput: newestInput(inputs), distMtimeMs: null };
  }
  const newest = newestInput(inputs);
  if (newest === null) {
    // A walk that found nothing means the collector is broken or the root is
    // wrong — that is not evidence of freshness.
    return { ok: false, reason: "no-inputs", newestInput: null, distMtimeMs };
  }
  if (newest.mtimeMs > distMtimeMs) {
    return { ok: false, reason: "stale", newestInput: newest, distMtimeMs };
  }
  return { ok: true };
}

function mtimeOf(absolute: string): number | null {
  try {
    return fs.statSync(absolute).mtimeMs;
  } catch {
    return null;
  }
}

function walk(absoluteDir: string, relativeDir: string, out: BuildInput[]): void {
  for (const entry of fs.readdirSync(absoluteDir, { withFileTypes: true })) {
    const file = path.join(absoluteDir, entry.name);
    const relative = `${relativeDir}/${entry.name}`;
    if (entry.isDirectory()) walk(file, relative, out);
    else if (entry.isFile()) out.push({ file: relative, mtimeMs: fs.statSync(file).mtimeMs });
  }
}

/** Stat every build input under `rootDir`. Missing inputs are skipped, not fatal. */
export function collectBuildInputs(rootDir: string): BuildInput[] {
  const inputs: BuildInput[] = [];
  for (const dir of INPUT_DIRS) {
    const absolute = path.join(rootDir, dir);
    if (fs.existsSync(absolute)) walk(absolute, dir, inputs);
  }
  for (const file of INPUT_FILES) {
    const mtime = mtimeOf(path.join(rootDir, file));
    if (mtime !== null) inputs.push({ file, mtimeMs: mtime });
  }
  return inputs;
}

export function distMarkerMtime(rootDir: string): number | null {
  return mtimeOf(path.join(rootDir, DIST_MARKER));
}

/** One line a human or a log can act on, naming the file that made it necessary. */
export function freshnessFailure(freshness: Exclude<Freshness, { ok: true }>): string {
  const stamp = (ms: number | null): string =>
    ms === null ? "absent" : new Date(ms).toISOString().slice(0, 19).replace("T", " ");
  const newest = freshness.newestInput;
  if (freshness.reason === "no-dist") {
    return (
      `${DIST_MARKER.replace(path.sep, "/")} is ${stamp(freshness.distMtimeMs)} — the browser suite ` +
      "tests the production build, so it cannot run without one. Run `npm run build`."
    );
  }
  if (freshness.reason === "no-inputs") {
    return (
      "no build inputs were found under the project root — the freshness check cannot say " +
      "anything about a tree it cannot see. Run from the repository root."
    );
  }
  return (
    `dist is STALE for the browser suite: it was written at ${stamp(freshness.distMtimeMs)} but ` +
    `${newest?.file ?? "a source file"} was written at ${stamp(newest?.mtimeMs ?? null)}. ` +
    "A green run right now would report on a build that no longer matches the source. " +
    "Run `npm run build` (or `npm test`, whose pretest rebuilds)."
  );
}
