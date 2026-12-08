import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import { describe, expect, it } from "vitest";

/**
 * The app-shell service worker (scripts/generateServiceWorker.js) is
 * generated into dist/ after the build, so no browser test can see its
 * decisions being made; this suite pins the pure core they are made from —
 * what gets precached, what is left to runtime caching, how the cache is
 * named, and the two boundaries the worker must keep: it never serves or
 * evicts the model vault's namespace, and it never intercepts /models/.
 */

const ROOT = join(__dirname, "..", "..");

interface ServiceWorkerCore {
  SHELL_CACHE_PREFIX: string;
  VAULT_CACHE_NAME: string;
  collectDistFiles: (distDir: string) => string[];
  cssReferencedFiles: (distDir: string, files: string[]) => string[];
  selectPrecacheUrls: (files: string[], referenced: string[]) => string[];
  cacheNameFor: (urls: string[]) => string;
  renderServiceWorker: (cacheName: string, precacheUrls: string[]) => string;
}

// tsc -p tests runs without allowJs, so the script is loaded at runtime by
// URL instead of a type-checked static import.
const core = (await import(
  /* @vite-ignore */ pathToFileURL(
    join(ROOT, "scripts", "generateServiceWorker.js"),
  ).href
)) as ServiceWorkerCore;

function fixtureDist(): string {
  const dist = mkdtempSync(join(tmpdir(), "cimagen-sw-"));
  const put = (rel: string, text: string) => {
    mkdirSync(join(dist, rel, ".."), { recursive: true });
    writeFileSync(join(dist, rel), text);
  };
  put("index.html", "<html>root</html>");
  put("face-blur/index.html", "<html>stub</html>");
  put("assets/index-abc.js", "console.log(1)");
  put(
    "assets/index-def.css",
    '@font-face { src: url("../fonts/Used.ttf"); }' +
      ' @font-face { src: url("/cimagen/fonts/Abs.ttf"); }' +
      ' .a { background: url("data:image/png;base64,AAAA"); }' +
      ' .b { background: url("../fonts/Missing.ttf"); }',
  );
  put("fonts/Used.ttf", "font");
  put("fonts/Abs.ttf", "font");
  put("fonts/Unused.ttf", "font");
  put("images/memes_template/a.png", "png");
  put("models/mediapipe/face/x.tflite", "model");
  put("generate-og-image.html", "<html>og tool</html>");
  put("robots.txt", "User-agent: *");
  return dist;
}

describe("service worker generator", () => {
  it("collects the dist tree as sorted posix paths", () => {
    const files = core.collectDistFiles(fixtureDist());
    expect(files).toContain("face-blur/index.html");
    expect(files).toEqual([...files].sort());
    expect(files.every((file) => !file.includes("\\"))).toBe(true);
  });

  it("resolves the fonts the built CSS references, and only those", () => {
    const dist = fixtureDist();
    const files = core.collectDistFiles(dist);
    expect(core.cssReferencedFiles(dist, files)).toEqual([
      "fonts/Abs.ttf",
      "fonts/Used.ttf",
    ]);
  });

  it("precaches stubs, bundle and referenced fonts — not tool data or models", () => {
    const dist = fixtureDist();
    const files = core.collectDistFiles(dist);
    const urls = core.selectPrecacheUrls(
      files,
      core.cssReferencedFiles(dist, files),
    );
    expect(urls).toEqual([
      "./",
      "assets/index-abc.js",
      "assets/index-def.css",
      "face-blur",
      "fonts/Abs.ttf",
      "fonts/Used.ttf",
    ]);
  });

  it("names the cache after the precache list, under its own prefix", () => {
    const a = core.cacheNameFor(["./", "assets/a.js"]);
    expect(a).toBe(core.cacheNameFor(["./", "assets/a.js"]));
    expect(a).not.toBe(core.cacheNameFor(["./", "assets/b.js"]));
    expect(a.startsWith(core.SHELL_CACHE_PREFIX)).toBe(true);
    expect(core.VAULT_CACHE_NAME.startsWith(core.SHELL_CACHE_PREFIX)).toBe(
      false,
    );
  });

  it("keeps the vault's cache name in step with the vault itself", () => {
    const vault = readFileSync(
      join(ROOT, "src", "shared", "model", "modelVault.ts"),
      "utf8",
    );
    expect(vault).toContain(`"${core.VAULT_CACHE_NAME}"`);
  });

  it("renders a worker that guards its own namespace and bypasses models", () => {
    const script = core.renderServiceWorker("cimagen-shell-deadbeef", ["./"]);
    expect(script).toContain('"cimagen-shell-deadbeef"');
    expect(script).toContain("startsWith(SHELL_PREFIX)");
    expect(script).toContain('url.pathname.includes("/models/")');
    expect(script).toContain('url.protocol !== "http:"');
    expect(script).toContain("cache.addAll(PRECACHE)");
    expect(script).not.toContain(core.VAULT_CACHE_NAME);
  });

  it("is registered by the app entry, in production only", () => {
    const main = readFileSync(join(ROOT, "src", "app", "main.tsx"), "utf8");
    expect(main).toContain("import.meta.env.PROD");
    expect(main).toContain("serviceWorker");
    expect(main).toContain("sw.js");
  });
});
