import WatermarkTemplatePreview from "./WatermarkTemplatePreview.tsx";
import type { WatermarkTemplate } from "../lib/index.js";

export type WatermarkTemplateGalleryProps = {
  groups: Record<string, WatermarkTemplate[]>;
  onApply: (template: WatermarkTemplate) => void;
};

/** Category-grouped template gallery; each card previews and applies its template. */
export default function WatermarkTemplateGallery({
  groups,
  onApply,
}: WatermarkTemplateGalleryProps) {
  return (
    <div className="space-y-4 max-h-72 overflow-y-auto pr-1">
      {Object.entries(groups).map(([category, templates]) => (
        <div key={category}>
          <p
            className="text-xs font-semibold mb-2"
            style={{ color: "var(--text-tertiary)" }}
          >
            {category}
          </p>
          <div className="grid grid-cols-2 gap-2">
            {templates.map((template) => (
              <button
                key={template.id}
                onClick={() => onApply(template)}
                className="rounded-lg overflow-hidden cursor-pointer border text-left transition-all"
                style={{
                  borderColor: "var(--border-color)",
                  backgroundColor: "var(--bg-tertiary)",
                  color: "var(--text-secondary)",
                }}
              >
                <WatermarkTemplatePreview template={template} />
                <div className="px-3 py-2">
                  <div className="text-[11px] font-semibold">
                    {template.label}
                  </div>
                  <div
                    className="text-[10px] mt-1"
                    style={{ color: "var(--text-tertiary)" }}
                  >
                    {template.type}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
