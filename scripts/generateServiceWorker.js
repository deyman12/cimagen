import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * The app-shell service worker, generated into dist/sw.js after the build
 * (build order: vite build -> generateSEO.js -> this script, so the
 * prerendered route stubs exist before the precache list is collected).
 *
 * Why generated and not a public/ file or a hand-written dist file:
 *   - public/ assets are content-hashed by scripts/hashPublicAssets.js and
 *     an unreferenced one fails the build; a service worker must keep a
 *     stable URL, so it cannot go through that pipeline.
 *   - The precache list has to name the files the build actually wrote —
 *     hashed bundle names included — so it can only be collected from the
 *     finished dist/, the same reason generateSEO.js runs post-build.
 *
 * What the worker owns, and what it must never touch:
 *   - It precaches the shell: every route stub (the entry documents), the
 *     whole JS/CSS bundle under assets/, and the font faces the built CSS
 *     references. Tool data (images/, samples/) is runtime-cached on first
 *     use instead — precaching it would charge every first visit for tools
 *     the visitor may never open.
 *   - models/ is not the shell's business: the model vault
 *     (src/shared/model/modelVault.ts) serves consented bytes from its own
 *     Cache Storage namespace (`cimagen-models-v1`), and the OCR worker
 *     fetches its shipped files in its own scope. The fetch handler passes
 *     every /models/ request straight through, and activation deletes only
 *     caches under this script's own prefix, so the two namespaces can
 *     never evict each other.
 *   - Update semantics: the cache name is a hash of the precache list, so a
 *     new deployment installs a new cache and activation removes the old
 *     one; navigations are network-first, so an online visit always sees
 *     the current deployment and the cache is only the offline fallback.
 */

export const SHELL_CACHE_PREFIX = "cimagen-shell-";
export const VAULT_CACHE_NAME = "cimagen-models-v1";

/** dist files that exist but are not part of the app shell. */
export const PRECACHE_EXCLUDED = new Set([
  "generate-og-image.html",
  "robots.txt",
  "sitemap.xml",
  "asset-manifest.json",
]);

const STUB_PAGE = /^(?:index\.html|[^/]+\/index\.html)$/;

/** Every file under distDir, as posix-style relative paths, sorted. */
export function collectDistFiles(distDir) {
  const found = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile()) {
        found.push(path.relative(distDir, full).split(path.sep).join("/"));
      }
    }
  };
  walk(distDir);
  return found.sort();
}

/**
 * One url() reference from a built stylesheet, resolved to a dist file.
 * Relative references resolve against the stylesheet's directory, exactly
 * as the browser resolves them; absolute ones carry the site base
 * (`/cimagen/fonts/…`), which is deployment configuration rather than a
 * fact about the tree, so leading segments are dropped until the path
 * names a file the build actually wrote.
 */
function resolveCssRef(fileSet, cssFile, ref) {
  if (ref.startsWith("/")) {
    const parts = ref.slice(1).split("/");
    for (let i = 0; i < parts.length; i += 1) {
      const candidate = parts.slice(i).join("/");
      if (fileSet.has(candidate)) return candidate;
    }
    return null;
  }
  const resolved = path.posix.normalize(
    path.posix.join(path.posix.dirname(cssFile), ref),
  );
  return fileSet.has(resolved) ? resolved : null;
}

/**
 * The font files the built stylesheets reference — the shell's own
 * typography, as opposed to the per-tool faces that only a tool visit
 * should pay for.
 */
export function cssReferencedFiles(distDir, files) {
  const fileSet = new Set(files);
  const referenced = new Set();
  for (const file of files) {
    if (!file.startsWith("assets/") || !file.endsWith(".css")) continue;
    const css = fs.readFileSync(path.join(distDir, file), "utf8");
    for (const match of css.matchAll(/url\(\s*"?([^")]+)"?\s*\)/g)) {
      const ref = match[1];
      if (!ref || ref.startsWith("data:") || ref.startsWith("http")) continue;
      const resolved = resolveCssRef(fileSet, file, ref);
      if (resolved) referenced.add(resolved);
    }
  }
  return [...referenced].sort();
}

/**
 * The precache list, as URLs relative to the worker's scope (the site
 * base). A stub's URL is its directory — the address visitors and deep
 * links actually use — with the root stub spelled "./".
 */
export function selectPrecacheUrls(files, referenced) {
  const urls = [];
  for (const file of files) {
    if (PRECACHE_EXCLUDED.has(file)) continue;
    if (STUB_PAGE.test(file)) {
      urls.push(file === "index.html" ? "./" : file.replace(/\/index\.html$/, ""));
    } else if (file.startsWith("assets/")) {
      urls.push(file);
    }
  }
  for (const file of referenced) {
    if (file.startsWith("fonts/")) urls.push(file);
  }
  return [...new Set(urls)].sort();
}

/** The cache name for one deployment: a hash of what it precaches. */
export function cacheNameFor(urls) {
  const hex = createHash("sha256").update(urls.join("\n")).digest("hex");
  return `${SHELL_CACHE_PREFIX}${hex.slice(0, 8)}`;
}

/** The worker script itself, with its deployment's facts baked in. */
export function renderServiceWorker(cacheName, precacheUrls) {
  return `// Generated by scripts/generateServiceWorker.js — do not edit by hand.
// App-shell worker: precaches the shell, serves it offline, and leaves
// model traffic (the vault's Cache Storage namespace and the OCR
// worker's own fetches) exactly as it found it.
const CACHE = ${JSON.stringify(cacheName)};
const PRECACHE = ${JSON.stringify(precacheUrls, null, 2)};
const SHELL_PREFIX = ${JSON.stringify(SHELL_CACHE_PREFIX)};

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names
            .filter((name) => name.startsWith(SHELL_PREFIX) && name !== CACHE)
            .map((name) => caches.delete(name)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  // Only web traffic is the worker's business: blob: and data: URLs are
  // the app's own in-memory exports (every download this app produces),
  // and a blob: URL even parses with this origin — the protocol is the
  // discriminator, not the origin.
  if (url.protocol !== "http:" && url.protocol !== "https:") return;
  if (url.origin !== self.location.origin) return;
  // Model bytes belong to the vault and the OCR worker, not the shell.
  if (url.pathname.includes("/models/")) return;
  if (url.pathname.endsWith("/sw.js")) return;
  event.respondWith(
    request.mode === "navigate" ? networkFirst(request) : cacheFirst(request),
  );
});

// Navigations: the network wins whenever it answers, so a new deployment
// is picked up on the next online visit with no hard reload; the cache
// (the visited document, else the shell root) is the offline fallback.
async function networkFirst(request) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request);
    if (response.ok) cache.put(request, response.clone());
    return response;
  } catch {
    const cached = await cache.match(request, {
      ignoreSearch: true,
      ignoreVary: true,
    });
    if (cached) return cached;
    const shell = await cache.match(self.registration.scope, {
      ignoreSearch: true,
      ignoreVary: true,
    });
    if (shell) return shell;
    throw new Error("offline with no cached shell");
  }
}

// Static assets: content-hashed names make a cached copy safe to serve
// first; anything the visitor loads online joins the same versioned
// cache, so tools they opened keep working offline until the next
// deployment replaces the whole cache. Matches ignore the query string
// and Vary: the URL is the version here, so no header dimension can
// legitimately select a different body for it — and a stored response
// was fetched by the installer's own request, whose headers differ
// from an element's in exactly the dimensions Vary names (Origin).
async function cacheFirst(request) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request, {
    ignoreSearch: true,
    ignoreVary: true,
  });
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) cache.put(request, response.clone());
  return response;
}
`;
}

function main() {
  const distDir = path.join(__dirname, "..", "dist");
  const files = collectDistFiles(distDir);
  const referenced = cssReferencedFiles(distDir, files);
  const urls = selectPrecacheUrls(files, referenced);
  const cacheName = cacheNameFor(urls);
  fs.writeFileSync(
    path.join(distDir, "sw.js"),
    renderServiceWorker(cacheName, urls),
  );
  const bytes = urls.reduce((total, url) => {
    const file =
      url === "./"
        ? "index.html"
        : fs.existsSync(path.join(distDir, url, "index.html"))
          ? path.join(url, "index.html")
          : url;
    return total + fs.statSync(path.join(distDir, file)).size;
  }, 0);
  console.log(
    `generateServiceWorker: sw.js written, cache ${cacheName}, ` +
      `${urls.length} precached URLs (${bytes.toLocaleString("en-US")} bytes)`,
  );
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  main();
}
