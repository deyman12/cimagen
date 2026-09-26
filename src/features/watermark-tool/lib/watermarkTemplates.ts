import rawTemplates from "../../../content/watermark/templates.json";
import type { WatermarkTemplate } from "./watermarkTypes.js";

const BASE = import.meta.env.BASE_URL;

// NOTE: the JSON file holds heterogeneous template shapes; a single cast to the
// slice's `WatermarkTemplate` (which carries an index signature) lets the
// spread/`thumbnail` mapping type-check while preserving the runtime values.
const templateData = rawTemplates as unknown as WatermarkTemplate[];

export const WATERMARK_TEMPLATES: WatermarkTemplate[] = templateData.map(
  (template) => ({
    ...template,
    thumbnail: template.thumbnail ? `${BASE}${template.thumbnail}` : null,
  }),
);

export function getWatermarkTemplateGroups(): Record<
  string,
  WatermarkTemplate[]
> {
  return WATERMARK_TEMPLATES.reduce<Record<string, WatermarkTemplate[]>>(
    (groups, template) => {
      const bucket = groups[template.category] ?? [];
      bucket.push(template);
      groups[template.category] = bucket;
      return groups;
    },
    {},
  );
}

export default WATERMARK_TEMPLATES;
