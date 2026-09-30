import seoPages from "./seo-pages.json";

/** One page's meta block (title/description/keywords/image). */
export type SeoPageMeta = {
  title: string;
  description: string;
  keywords: string;
  image: string;
};

/**
 * The values live in `seo-pages.json` because two readers need them and only one
 * may own them: this module (the runtime `<head>`) and `scripts/generateSEO.js`
 * (the static HTML a crawler reads). That script runs on plain Node, which cannot
 * import a `.ts` file on this project's engine floor (`engines.node: ">=22"`; the
 * direct read fails on 22.14 with "Unknown file extension"), so JSON is the leaf
 * both sides read without a flag, a loader or a new dependency.
 */
const pages: Record<string, SeoPageMeta> = {};
for (const page of seoPages.pages) {
  pages[page.pageKey] = {
    title: page.title,
    description: page.description,
    keywords: page.keywords,
    image: page.image,
  };
}

/**
 * NOTE: `pages` is widened to Record<string, SeoPageMeta> because
 * generateStructuredData (and shared/ui/SEO.tsx) index it with dynamic
 * pageKey strings.
 *
 * It is keyed by the `pageKey` each page's `<SEO>` call site passes, not by the
 * route slug: 18 of the 30 call sites use a camelCase key and `SEO.tsx` builds
 * `og:url` from it (see the note there). Freezing that spelling is deliberate —
 * unifying keys with routes is roadmap item E2, not this file.
 */
export const seoConfig: {
  siteName: string;
  siteUrl: string;
  basePath: string;
  defaultImage: string;
  twitterHandle: string;
  pages: Record<string, SeoPageMeta>;
} = {
  siteName: seoPages.site.siteName,
  siteUrl: seoPages.site.siteUrl,
  basePath: "/cimagen",
  defaultImage: seoPages.site.defaultImage,
  twitterHandle: seoPages.site.twitterHandle,
  pages,
};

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
    url: `${seoConfig.siteUrl}${pageKey === "home" ? "" : `/${pageKey}`}`,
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
