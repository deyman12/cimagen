import { Link } from "react-router-dom";
import { getRelatedTools } from "../lib/relatedTools.ts";

/**
 * IN-10 (mandate HD-05): the opt-in discovery surface.
 *
 * One compact sidebar card naming the tools that genuinely do the same job, and
 * nothing else — no thumbnails, no descriptions, no scores. HD-05 refuses a
 * "Related Tools" block on every page and refuses a recommendation dashboard;
 * this renders only where a page asks for it, and the relation it renders comes
 * from the authored table in `src/content/toolRelationships.ts`, never from a
 * guess about the user's intent.
 *
 * A tool with no authored relation renders `null` rather than an empty card, so
 * the 19 unlinked pages look exactly as they did before this component existed.
 */
export default function RelatedToolsCard({ sourceId }: { sourceId: string }) {
  const related = getRelatedTools(sourceId);
  if (related.length === 0) return null;

  return (
    <nav
      aria-labelledby="related-tools-heading"
      className="rounded-xl border p-5"
      style={{
        backgroundColor: "var(--card-bg)",
        borderColor: "var(--border-color)",
        boxShadow: "var(--card-shadow)",
      }}
    >
      <h2
        id="related-tools-heading"
        className="text-sm font-medium m-0 mb-3"
        style={{ color: "var(--text-secondary)" }}
      >
        Related tools
      </h2>
      <ul className="m-0 p-0 list-none space-y-2">
        {related.map((tool) => (
          <li key={tool.id}>
            <Link
              to={tool.href}
              className="flex items-baseline justify-between gap-3 rounded-lg border px-3 py-2 no-underline transition-colors"
              style={{ borderColor: "var(--border-color)" }}
            >
              <span
                className="text-sm font-medium"
                style={{ color: "var(--text-primary)" }}
              >
                {tool.title}
              </span>
              {" "}
              <span
                className="text-xs"
                style={{ color: "var(--text-tertiary)" }}
              >
                {tool.category}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
