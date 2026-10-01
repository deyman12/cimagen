/**
 * robots.txt + sitemap.xml (roadmap E6 / STAT-R6).
 *
 * Both artifacts are generated from the route registry during `npm run build`
 * (scripts/generateSEO.js calls these builders and writes the two files into
 * `dist/`). They live in this import-safe module so the unit layer can pin
 * their exact bytes by import — the same split as E3's hashPublicAssets.js.
 *
 * Deterministic by construction: no build date, no `lastmod`, no
 * `changefreq`/`priority` — no true per-page dates exist, and a build-time
 * stamp would break two-build byte identity. Same inputs → same bytes.
 */

export function buildRobotsTxt(siteUrl) {
  return `User-agent: *\nAllow: /\n\nSitemap: ${siteUrl}/sitemap.xml\n`;
}

// One loc-only <url> per registry slug: the home slug "" maps to `siteUrl`
// verbatim (the same shape as the home canonical), any other to
// `${siteUrl}/${slug}`.
export function buildSitemapXml(slugs, siteUrl) {
  const urls = slugs
    .map((slug) => {
      const loc = slug === "" ? siteUrl : `${siteUrl}/${slug}`;
      return `  <url>\n    <loc>${loc}</loc>\n  </url>`;
    })
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

/**
 * The brand mark is authored once, in the root index.html; the static stubs
 * inherit it from the Vite-built document instead of carrying a second
 * hand-written copy (D3 — that copy had already drifted from the glyph the
 * header renders).
 *
 * The scan is quote-aware (`"[^"]*"` alternatives) rather than `[^>]*>`,
 * because a favicon href is inline SVG markup whose `>` characters — and whose
 * self-closing `/>` elements — end the tag early for the naive pattern. That
 * failure is silent: the browser just gets no icon.
 */
export function extractIconTag(html) {
  for (const match of html.matchAll(/<link(?:[^>"']|"[^"]*"|'[^']*')*>/g)) {
    if (match[0].includes('rel="icon"')) {
      // One line per tag, so the stub head stays readable however the author
      // wrapped it.
      return match[0].replace(/\s*\n\s*/g, " ");
    }
  }
  return null;
}
