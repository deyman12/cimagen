import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

import {
  buildRobotsTxt,
  buildSitemapXml,
  extractIconTag,
} from "./seoArtifacts.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Two owners, one fact each:
//   - the page metadata lives in src/config/seo-pages.json, which src/config/seo.ts
//     (the runtime <head>) also reads — plain Node cannot import a .ts file on this
//     project's engine floor, so the shared leaf is JSON rather than the TS module;
//   - the route list lives in src/app/routes.ts (the SPA router's registry), read
//     from its source text below for the same reason. The JSON's `path` column is
//     the join to metadata, and the build refuses to run if the two disagree.
const seoPages = JSON.parse(
  fs.readFileSync(
    path.join(__dirname, "..", "src", "config", "seo-pages.json"),
    "utf8",
  ),
);

const seoConfig = {
  siteName: seoPages.site.siteName,
  siteUrl: seoPages.site.siteUrl,
  defaultImage: seoPages.site.defaultImage,
  twitterHandle: seoPages.site.twitterHandle,
};

// The stub set is derived from the registry, not from the JSON rows. The unit
// suite re-runs this exact matcher over src/app/routes.ts and compares it with
// the live `appRoutes` array (tests/unit/seo-single-source.test.ts, E2).
const ROUTE_PATH_LITERAL = /path:\s*"([^"]*)"/g;

// IN-06 (PG-08 sibling): the third registry. The homepage links come from here,
// so an `href` with no route is a card that goes nowhere — and because the stub
// loop below walks the *registry*, that path also gets no prerendered document.
// Read from source text for the same reason as routes.ts: plain Node cannot
// import a .ts file on this project's engine floor.
const CATALOGUE_HREF_LITERAL = /href:\s*"([^"]*)"/g;

// QL-4: the registry's own statement of which routes are product surfaces rather
// than tools. Read from the same source text as the paths, so the exemption lives
// with the data it exempts and not in this script's opinion.
const NON_CATALOGUE_LITERAL = /nonCatalogueRoutes[^=]*=\s*\[([\s\S]*?)\]/;

function readRouteSlugs() {
  const routesSource = fs.readFileSync(
    path.join(__dirname, "..", "src", "app", "routes.ts"),
    "utf8",
  );
  return [...routesSource.matchAll(ROUTE_PATH_LITERAL)].map((match) =>
    match[1] === "/" ? "" : match[1].replace(/^\//, ""),
  );
}

function readNonCatalogueSlugs() {
  const routesSource = fs.readFileSync(
    path.join(__dirname, "..", "src", "app", "routes.ts"),
    "utf8",
  );
  const block = routesSource.match(NON_CATALOGUE_LITERAL);
  if (!block) return [];
  return [...block[1].matchAll(/"([^"]*)"/g)].map((match) =>
    match[1].replace(/^\//, ""),
  );
}

function readCatalogueSlugs() {
  const toolsSource = fs.readFileSync(
    path.join(__dirname, "..", "src", "content", "tools.ts"),
    "utf8",
  );
  return [...toolsSource.matchAll(CATALOGUE_HREF_LITERAL)].map((match) =>
    match[1].replace(/^\//, ""),
  );
}

const routeSlugs = readRouteSlugs();
// The home route is a page and not a tool, so it is a registry entry with no card.
// Derived from the `/` -> "" collapse above, never from a slug list — a list is how
// an intentional omission quietly becomes a permanent exemption. QL-4 adds the only
// other kind the app has: a surface the registry itself names (`nonCatalogueRoutes`),
// which is why that list is read from the data rather than written here.
const nonCatalogueSlugSet = new Set(readNonCatalogueSlugs());
const toolRouteSlugs = routeSlugs.filter(
  (slug) => slug !== "" && !nonCatalogueSlugSet.has(slug),
);
const surfaceSlugs = routeSlugs.filter((slug) => nonCatalogueSlugSet.has(slug));
const catalogueSlugs = readCatalogueSlugs();
const pagesByPath = new Map(seoPages.pages.map((page) => [page.path, page]));
const routeSlugSet = new Set(routeSlugs);
const catalogueSlugSet = new Set(catalogueSlugs);
const routesMissingPage = routeSlugs.filter((slug) => !pagesByPath.has(slug));
const pagesMissingRoute = [...pagesByPath.keys()].filter(
  (slug) => !routeSlugSet.has(slug),
);
// A surface slug in the registry list that is not a route is the same quiet
// rot in the other direction: an exemption outliving the page it exempted.
const surfacesMissingRoute = surfaceSlugs.filter(
  (slug) => !routeSlugSet.has(slug),
);
// IN-06: the same symmetric refusal, for the registry <-> catalogue join the
// SEO check cannot see. Both directions, because each fails differently: a card
// without a route is a link that goes nowhere, a route without a card is a tool
// no reader can reach from the home page.
const hrefsMissingRoute = catalogueSlugs.filter((slug) => !routeSlugSet.has(slug));
const routesMissingHref = toolRouteSlugs.filter(
  (slug) => !catalogueSlugSet.has(slug),
);
if (
  routesMissingPage.length > 0 ||
  pagesMissingRoute.length > 0 ||
  hrefsMissingRoute.length > 0 ||
  routesMissingHref.length > 0 ||
  surfacesMissingRoute.length > 0
) {
  console.error(
    "the three registries disagree (src/app/routes.ts, src/config/seo-pages.json, src/content/tools.ts):",
  );
  if (surfacesMissingRoute.length > 0) {
    console.error(
      "  surface rows in nonCatalogueRoutes with no registry route:",
      surfacesMissingRoute.join(", "),
    );
  }
  if (routesMissingPage.length > 0) {
    console.error(
      "  registry routes without a page row:",
      routesMissingPage.join(", "),
    );
  }
  if (pagesMissingRoute.length > 0) {
    console.error(
      "  page rows without a registry route:",
      pagesMissingRoute.join(", "),
    );
  }
  if (hrefsMissingRoute.length > 0) {
    console.error(
      "  catalogue hrefs without a registry route (src/content/tools.ts):",
      hrefsMissingRoute.join(", "),
    );
  }
  if (routesMissingHref.length > 0) {
    console.error(
      "  registry routes without a catalogue href:",
      routesMissingHref.join(", "),
    );
  }
  process.exit(1);
}

// Hashed public asset URLs (roadmap E3): scripts/hashPublicAssets.js (a
// build-only Vite plugin inside `vite build`) renames every public/ copy in
// dist and records the mapping in dist/asset-manifest.json. The og:image URLs
// this script writes are public-asset references too, so they must point at
// the hashed names — unhashed URLs go stale in browser caches.
const manifestPath = path.join(__dirname, "..", "dist", "asset-manifest.json");
let assetManifest = { dirs: {}, files: {} };
if (fs.existsSync(manifestPath)) {
  assetManifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
} else {
  console.warn(
    "generateSEO: dist/asset-manifest.json not found — og:image URLs stay unhashed (a `vite build` writes it)",
  );
}

// `/cimagen/images/x.webp` -> `/cimagen/images/x.<hash>.webp` (file units),
// `/cimagen/images/memes_template/y.jpg` ->
// `/cimagen/images/memes_template.<hash>/y.jpg` (directory units keep their
// internal names). No entry — a name that does not exist under public/ —
// means the URL passes through verbatim (the mechanism E2a removed the live
// instances of, by repointing seo-pages.json at shipped files).
function mapPublicAssetUrl(url) {
  const rel = url.replace(/^\/cimagen\//, "");
  const file = assetManifest.files[rel];
  if (file) return `/cimagen/${file.name}`;
  let best = null;
  for (const [dir, entry] of Object.entries(assetManifest.dirs)) {
    if (
      rel.startsWith(`${dir}/`) &&
      (best === null || dir.length > best.dir.length)
    ) {
      best = { dir, entry };
    }
  }
  return best
    ? `/cimagen/${best.entry.name}${rel.slice(best.dir.length)}`
    : url;
}

// The brand mark is authored once, in the root index.html. Every document this
// script emits (the regenerated home plus one stub per route) used to carry a
// second hand-written copy, which drifted the moment anyone redrew the icon;
// this is filled from the built document instead (see the dist read below).
let faviconTag = "";

function generateMetaTags(page) {
  const url = page.path
    ? `${seoConfig.siteUrl}/${page.path}`
    : seoConfig.siteUrl;
  const imageUrl = page.image
    ? `https://motebaya.github.io${mapPublicAssetUrl(page.image)}`
    : `https://motebaya.github.io${mapPublicAssetUrl(seoConfig.defaultImage)}`;

  return `
    <!-- Primary Meta Tags -->
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${page.title}</title>
    <meta name="title" content="${page.title}" />
    <meta name="description" content="${page.description}" />
    <meta name="keywords" content="${page.keywords}" />
    <meta name="theme-color" content="#4c6ef5" />
    
    <!-- Favicon: inherited from the built index.html — see faviconTag below -->
    ${faviconTag}
    
    <!-- Open Graph / Facebook -->
    <meta property="og:type" content="website" />
    <meta property="og:url" content="${url}" />
    <meta property="og:title" content="${page.title}" />
    <meta property="og:description" content="${page.description}" />
    <meta property="og:image" content="${imageUrl}" />
    <meta property="og:site_name" content="${seoConfig.siteName}" />
    
    <!-- Twitter -->
    <meta property="twitter:card" content="summary_large_image" />
    <meta property="twitter:url" content="${url}" />
    <meta property="twitter:title" content="${page.title}" />
    <meta property="twitter:description" content="${page.description}" />
    <meta property="twitter:image" content="${imageUrl}" />
    <meta property="twitter:creator" content="${seoConfig.twitterHandle}" />
    
    <!-- Additional Meta Tags -->
    <meta name="robots" content="index, follow" />
    <meta name="language" content="English" />
    <meta name="revisit-after" content="7 days" />
    <meta name="author" content="CimaGen" />
    
    <!-- Canonical URL -->
    <link rel="canonical" href="${url}" />
    
    <!-- Structured Data -->
    <script type="application/ld+json">
    {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      "name": "${page.title}",
      "description": "${page.description}",
      "url": "${url}",
      "applicationCategory": "MultimediaApplication",
      "operatingSystem": "Any",
      "offers": {
        "@type": "Offer",
        "price": "0",
        "priceCurrency": "USD"
      },
      "creator": {
        "@type": "Organization",
        "name": "CimaGen",
        "url": "${seoConfig.siteUrl}"
      }
    }
    </script>
  `;
}

function generateHTML(page, linkTags, scriptTags) {
  return `<!doctype html>
<html lang="en">
  <head>${generateMetaTags(page)}
    ${linkTags}
  </head>
  <body>
    <div id="root"></div>
    ${scriptTags}
  </body>
</html>
`;
}

// Generate HTML files
const distDir = path.join(__dirname, "..", "dist");

// Ensure dist directory exists
if (!fs.existsSync(distDir)) {
  console.log("Creating dist directory...");
  fs.mkdirSync(distDir, { recursive: true });
}

console.log("Generating static HTML files with SEO meta tags...\n");

// Read the Vite-built index.html to extract script and link tags
const viteIndexPath = path.join(distDir, "index.html");
let scriptTags =
  '<script type="module" crossorigin src="/cimagen/assets/index-HASH.js"></script>';
let linkTags = "";

if (fs.existsSync(viteIndexPath)) {
  const viteHTML = fs.readFileSync(viteIndexPath, "utf-8");

  // Extract link tags (CSS)
  const linkMatch = viteHTML.match(/<link[^>]*rel="stylesheet"[^>]*>/g);
  if (linkMatch) {
    linkTags = linkMatch.join("\n    ");
  }

  // Inherit the icon link verbatim from the authored head (see extractIconTag).
  const inherited = extractIconTag(viteHTML);
  if (inherited) {
    faviconTag = inherited;
  } else {
    console.warn(
      "generateSEO: no <link rel=\"icon\"> in the built index.html — stubs ship without a favicon",
    );
  }

  // Extract script tags
  const scriptMatch = viteHTML.match(
    /<script[^>]*>[\s\S]*?<\/script>|<script[^>]*\/>/g,
  );
  if (scriptMatch) {
    // Filter out JSON-LD scripts (we'll add our own)
    const jsScripts = scriptMatch.filter(
      (tag) => !tag.includes("application/ld+json"),
    );
    scriptTags = jsScripts.join("\n    ");
  }
}

// Generate index.html for home
const homePage = pagesByPath.get("");
const homeHTML = generateHTML(homePage, linkTags, scriptTags);
fs.writeFileSync(path.join(distDir, "index.html"), homeHTML);
console.log("✓ Generated: index.html (Home)");

// Generate HTML for each route the registry declares
for (const slug of routeSlugs) {
  if (slug === "") continue; // Skip home, already generated

  const routeDir = path.join(distDir, slug);

  // Create directory for route
  if (!fs.existsSync(routeDir)) {
    fs.mkdirSync(routeDir, { recursive: true });
  }

  // Generate HTML file
  const html = generateHTML(pagesByPath.get(slug), linkTags, scriptTags);
  fs.writeFileSync(path.join(routeDir, "index.html"), html);
  console.log(`✓ Generated: ${slug}/index.html`);
}

// robots.txt + sitemap.xml (E6): same registry, same origin. Written after
// the stubs so the dist listing shows the full artifact set together.
fs.writeFileSync(
  path.join(distDir, "robots.txt"),
  buildRobotsTxt(seoConfig.siteUrl),
);
console.log("✓ Generated: robots.txt");
fs.writeFileSync(
  path.join(distDir, "sitemap.xml"),
  buildSitemapXml(routeSlugs, seoConfig.siteUrl),
);
console.log("✓ Generated: sitemap.xml");

console.log("\n✅ All HTML files generated successfully!");
console.log(
  "\nThese files now contain static meta tags that will be visible to:",
);
console.log("  - WhatsApp link previews");
console.log("  - Telegram link previews");
console.log("  - Facebook/Twitter social cards");
console.log("  - Search engine crawlers");
