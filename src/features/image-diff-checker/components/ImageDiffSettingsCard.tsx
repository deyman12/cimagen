import RangeField from "../../../shared/ui/RangeField.tsx";
import type { ImageDiffSettingsCardProps } from "../hooks/useImageDiffChecker.js";

export default function ImageDiffSettingsCard({
  afterName,
  afterNaturalSize,
  beforeName,
  comparedSize,
  hasAfter,
  hasBefore,
  onRemoveAfter,
  onRemoveBefore,
  onThresholdChange,
  sizeMismatch,
  threshold,
}: ImageDiffSettingsCardProps) {
  return (
    <div
      className="rounded-xl border p-5 space-y-5"
      style={{
        borderColor: "var(--border-color)",
        backgroundColor: "var(--card-bg)",
        boxShadow: "var(--card-shadow)",
      }}
    >
      <div>
        <h2
          className="text-sm font-medium m-0"
          style={{ color: "var(--text-secondary)" }}
        >
          Settings
        </h2>
      </div>
      <div
        className="space-y-3 pt-1 border-t"
        style={{ borderColor: "var(--border-color)" }}
      >
        <RangeField
          label="Threshold"
          value={threshold}
          min={0}
          max={255}
          step={1}
          onChange={onThresholdChange}
          hint="A pixel counts as changed when its largest channel difference passes the threshold. Raise it to ignore compression noise; lower it to catch faint edits."
        />
        {sizeMismatch && comparedSize && afterNaturalSize && (
          <p className="text-xs m-0" style={{ color: "var(--text-tertiary)" }}>
            {`The images differ in size: the after image (${afterNaturalSize.width} × ${afterNaturalSize.height}) was scaled to the before image's ${comparedSize.width} × ${comparedSize.height} for the comparison, so its pixels were resampled.`}
          </p>
        )}
      </div>
      <div
        className="space-y-3 pt-1 border-t"
        style={{ borderColor: "var(--border-color)" }}
      >
        <span
          className="block text-sm font-medium"
          style={{ color: "var(--text-secondary)" }}
        >
          Images
        </span>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onRemoveBefore}
            disabled={!hasBefore}
            className="px-3 py-2 rounded-lg text-sm font-medium cursor-pointer border transition-all"
            style={{
              backgroundColor: "var(--bg-tertiary)",
              color: "var(--text-secondary)",
              borderColor: "var(--border-color)",
            }}
          >
            {hasBefore ? `Remove before (${beforeName})` : "Remove before"}
          </button>
          <button
            type="button"
            onClick={onRemoveAfter}
            disabled={!hasAfter}
            className="px-3 py-2 rounded-lg text-sm font-medium cursor-pointer border transition-all"
            style={{
              backgroundColor: "var(--bg-tertiary)",
              color: "var(--text-secondary)",
              borderColor: "var(--border-color)",
            }}
          >
            {hasAfter ? `Remove after (${afterName})` : "Remove after"}
          </button>
        </div>
      </div>
    </div>
  );
}
