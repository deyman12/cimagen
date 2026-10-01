import { Helmet } from "react-helmet-async";
import {
  assetOrigin,
  canonicalUrl,
  seoConfig,
  generateStructuredData,
} from "../../config/seo.js";

type SeoProps = {
  pageKey?: string;
  customTitle?: string;
  customDescription?: string;
};

export default function SEO({
  pageKey = "home",
  customTitle,
  customDescription,
}: SeoProps) {
  const page = seoConfig.pages[pageKey] || seoConfig.pages.home;
  const title = customTitle || page.title;
  const description = customDescription || page.description;
  // E2a: every URL derives from the registry route path behind the page row,
  // never from the camelCase pageKey spelling — this is the same join the
  // static stubs and the sitemap use.
  const url = canonicalUrl(page.path);
  // og:image is joined to the ORIGIN root: siteUrl already ends `/cimagen`.
  const imageUrl = page.image
    ? `${assetOrigin}${page.image}`
    : `${assetOrigin}${seoConfig.defaultImage}`;
  const structuredData = generateStructuredData(pageKey);

  return (
    <Helmet>
      {/* Primary Meta Tags */}
      <title>{title}</title>
      <meta name="title" content={title} />
      <meta name="description" content={description} />
      <meta name="keywords" content={page.keywords} />

      {/* Favicon: the static data-URI <link> in index.html governs; the old
          Helmet icon links pointed at files no build ships. */}

      {/* Open Graph / Facebook */}
      <meta property="og:type" content="website" />
      <meta property="og:url" content={url} />
      <meta property="og:title" content={title} />
      <meta property="og:description" content={description} />
      <meta property="og:image" content={imageUrl} />
      <meta property="og:site_name" content={seoConfig.siteName} />

      {/* Twitter */}
      <meta property="twitter:card" content="summary_large_image" />
      <meta property="twitter:url" content={url} />
      <meta property="twitter:title" content={title} />
      <meta property="twitter:description" content={description} />
      <meta property="twitter:image" content={imageUrl} />
      <meta property="twitter:creator" content={seoConfig.twitterHandle} />

      {/* Additional Meta Tags */}
      <meta name="robots" content="index, follow" />
      <meta name="language" content="English" />
      <meta name="revisit-after" content="7 days" />
      <meta name="author" content="CimaGen" />
      <meta httpEquiv="Content-Type" content="text/html; charset=utf-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1.0" />

      {/* Canonical URL */}
      <link rel="canonical" href={url} />

      {/* Structured Data */}
      {structuredData && (
        <script type="application/ld+json">
          {JSON.stringify(structuredData)}
        </script>
      )}
    </Helmet>
  );
}
