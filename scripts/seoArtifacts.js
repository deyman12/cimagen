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
