import seoPages from "./seo-pages.json";

/** One page's meta block (title/description/keywords/image + route path). */
export type SeoPageMeta = {
  title: string;
  description: string;
  keywords: string;
  image: string;
  /** Registry route path (kebab-case, no leading slash); E2a's canonical join key. */
  path: string;
};

/**
 * The values live in `seo-pages.json` because two readers need them and only one
 * may own them: this module (the runtime `<head>`) and `scripts/generateSEO.js`
 * (the static HTML a crawler reads). That script runs on plain Node, which cannot
 * import a `.ts` file on this project's engine floor (`engines.node: ">=22"`; the
 * direct read fails on 22.14 with "Unknown file extension"), so JSON is the leaf
 * both sides read without a flag, a loader or a new dependency.
 */
const basePages: Record<string, SeoPageMeta> = {};
for (const page of seoPages.pages) {
  basePages[page.pageKey] = {
    title: page.title,
    description: page.description,
    keywords: page.keywords,
    image: page.image,
    path: page.path,
  };
}
if (!basePages.home) {
  throw new Error(
    "seo-pages.json must carry the home row — the runtime <SEO> falls back to it",
  );
}
// The JSON is a data boundary; the guard above proves the key the fallthrough
// relies on, so `home` can be narrowed for consumers (noUncheckedIndexedAccess).
const pages = basePages as Record<string, SeoPageMeta> & { home: SeoPageMeta };

/**
 * NOTE: `pages` is widened to Record<string, SeoPageMeta> because
 * generateStructuredData (and shared/ui/SEO.tsx) index it with dynamic
 * pageKey strings.
 *
 * `pageKey` is a call-site convention only (18 of the 29 rows spell it
 * camelCase); it is NOT a URL part. E2a unified the URL derivation: every
 * public URL is built from the row's `path` (the registry's kebab-case route)
 * via `canonicalUrl` below, so the runtime head, the static stubs and the
 * sitemap now emit the same canonical per route.
 */
export const seoConfig: {
  siteName: string;
  siteUrl: string;
  basePath: string;
  defaultImage: string;
  twitterHandle: string;
  pages: Record<string, SeoPageMeta> & { home: SeoPageMeta };
} = {
  siteName: seoPages.site.siteName,
  siteUrl: seoPages.site.siteUrl,
  basePath: "/cimagen",
  defaultImage: seoPages.site.defaultImage,
  twitterHandle: seoPages.site.twitterHandle,
  pages,
};

/**
 * The one intended public URL for a registry route path ("" = home).
 * `scripts/generateSEO.js` (stubs) and `scripts/seoArtifacts.js` (sitemap)
 * derive exactly this from the same registry paths; the runtime <head> must
 * call this function rather than re-spelling the join (E2a).
 */
export function canonicalUrl(path: string): string {
  return path ? `${seoConfig.siteUrl}/${path}` : seoConfig.siteUrl;
}

/**
 * Origin root for `/cimagen/...` public-asset URLs. og:image joins HERE, not
 * onto siteUrl — siteUrl already ends with `/cimagen`, so siteUrl + image
 * double-bases it (`/cimagen/cimagen/...`). The stubs join the same origin.
 */
export const assetOrigin = new URL(seoConfig.siteUrl).origin;

/**
 * Generate structured data for SEO
 */
export function generateStructuredData(pageKey: string) {
  const page = seoConfig.pages[pageKey];
  if (!page) return null;

  return {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: page.title,
    description: page.description,
    url: canonicalUrl(page.path),
    applicationCategory: "MultimediaApplication",
    operatingSystem: "Any",
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "USD",
    },
    creator: {
      "@type": "Organization",
      name: "CimaGen",
      url: seoConfig.siteUrl,
    },
  };
}
