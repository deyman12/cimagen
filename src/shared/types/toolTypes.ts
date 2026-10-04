/**
 * Tool catalog contract — evidence: src/content/tools.ts (every entry carries the
 * same keys: id, category, title, description, thumbnail, href, icon, tags),
 * consumed at runtime by src/app/HomePage.tsx and src/shared/ui/ToolSearch.tsx and
 * read as source text by tests/smoke/home-order.spec.ts.
 * It is NOT the route or SEO source: those live in src/app/routes.ts and
 * src/config/seo-pages.json. `icon` is a string key resolved by the UI, not a
 * component.
 *
 * `category` is IN-02 (mandate HD-04: the approved draft taxonomy IS the
 * information architecture). It is required, not optional: an optional field
 * would let the next tool silently fall out of every grouped section, and the
 * grouping is what the catalogue is made of.
 *
 * Target (S5, ARCH-004/005): a single route/SEO registry where ToolDefinition also
 * carries the lazy `loader` and dedups the paperwriter 404 fix. That field is
 * deliberately NOT declared yet — this type tracks the current data shape.
 */

/** The five approved catalogue categories. The strings are the display labels. */
export type ToolCategory = "Create" | "Convert" | "Edit" | "Read" | "Stylize";

/** Group order on the page. Fixed here so the render is not array-order-dependent. */
export const TOOL_CATEGORY_ORDER: readonly ToolCategory[] = [
  "Create",
  "Convert",
  "Edit",
  "Read",
  "Stylize",
];

export interface ToolDefinition {
  id: string;
  category: ToolCategory;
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
