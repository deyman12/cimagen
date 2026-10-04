import { toolRelationships } from "../../content/toolRelationships.js";
import { tools } from "../../content/tools.js";
import type { ToolDefinition } from "../types/toolTypes.js";

const byId = new Map(tools.map((tool) => [tool.id, tool]));

/**
 * The related-tool list for one tool, in the order it was authored.
 *
 * A tool with no entry is not a failure — 19 of 29 have no demonstrated
 * relation to name (`reports/78`), and HD-05 is explicit that discovery is
 * opt-in rather than rendered everywhere.
 */
export function getRelatedTools(sourceId: string): ToolDefinition[] {
  const targets = toolRelationships[sourceId];
  if (!targets) return [];
  const related: ToolDefinition[] = [];
  for (const target of targets) {
    // The ledger refuses an edge that names no tool, so this cannot drop
    // anything today; it stays because the alternative is a page that renders
    // nothing at all after a rename in a different file.
    const tool = byId.get(target);
    if (tool) related.push(tool);
  }
  return related;
}
