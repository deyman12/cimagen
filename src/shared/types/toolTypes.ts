/**
 * Tool catalog contract — evidence: src/content/tools.ts (uniform 7-key entries:
 * id, title, description, thumbnail, href, icon, tags), consumed at runtime by
 * src/app/HomePage.tsx and read as source text by tests/smoke/home-order.spec.ts.
 * It is NOT the route or SEO source: those live in src/app/routes.ts and
 * src/config/seo-pages.json. `icon` is a string key resolved by the UI, not a
 * component.
 *
 * Target (S5, ARCH-004/005): a single route/SEO registry where ToolDefinition also
 * carries the lazy `loader` and dedups the paperwriter 404 fix. That field is
 * deliberately NOT declared yet — this type freezes the current data shape.
 */

export interface ToolDefinition {
  id: string;
  title: string;
  description: string;
  /** Site-root-relative asset path built with import.meta.env.BASE_URL. */
  thumbnail: string;
  /** Route path relative to the `/cimagen/` basename, e.g. "/thumbnail-creator". */
  href: string;
  /** Icon key resolved by the rendering layer (e.g. "image", "barChart3"). */
  icon: string;
  tags: string[];
}
