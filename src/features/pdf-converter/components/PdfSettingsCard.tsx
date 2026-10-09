import { useId } from "react";
import type { PdfSettingsCardProps } from "../hooks/usePdfConverter.js";
import RangeField from "../../../shared/ui/RangeField.tsx";
import PdfSegmentControl from "./PdfSegmentControl.tsx";
import PdfSelect from "./PdfSelect.tsx";
import ResetSettingsButton from "../../../shared/ui/ResetSettingsButton.tsx";

export default function PdfSettingsCard({
  backgroundColor,
  backgroundOptions,
  canResetSettings,
  filename,
  layout,
  layoutOptions,
  margin,
  onResetSettings,
  onUpdateSetting,
  orientation,
  orientationOptions,
  pageSize,
  pageSizeOptions,
}: PdfSettingsCardProps) {
  // PG-36: the spec reached this field as `getByPlaceholder("images.pdf")`,
  // because the caption above it named nothing.
  const filenameId = useId();

  return (
    <div
      className="rounded-xl border p-5 space-y-5"
      style={{
        borderColor: "var(--border-color)",
        backgroundColor: "var(--card-bg)",
        boxShadow: "var(--card-shadow)",
      }}
    >
      <div className="flex items-center justify-between gap-3">
        <h2
          className="text-sm font-medium m-0"
          style={{ color: "var(--text-secondary)" }}
        >
          Settings
        </h2>
        <ResetSettingsButton
          disabled={!canResetSettings}
          onReset={onResetSettings}
        />
      </div>

      <div
        className="pt-1 border-t space-y-4"
        style={{ borderColor: "var(--border-color)" }}
      >
        <PdfSelect
          label="Page Size"
          options={pageSizeOptions}
          value={pageSize}
          onChange={(value) => onUpdateSetting("pageSize", value)}
        />

        <PdfSegmentControl
          label="Orientation"
          options={orientationOptions}
          value={orientation}
          onChange={(value) => onUpdateSetting("orientation", value)}
        />

        <PdfSelect
          label="Layout"
          options={layoutOptions}
          value={layout}
          onChange={(value) => onUpdateSetting("layout", value)}
        />

        <RangeField
          label="Margin"
          value={margin}
          min={0}
          max={50}
          step={1}
          stepControls
          format={(value) => `${value} mm`}
          onChange={(value) => onUpdateSetting("margin", value)}
        />

        <PdfSegmentControl
          label="Background"
          options={backgroundOptions}
          value={backgroundColor}
          onChange={(value) => onUpdateSetting("backgroundColor", value)}
        />

        <div>
          <label
            htmlFor={filenameId}
            className="block text-sm font-medium mb-2"
            style={{ color: "var(--text-secondary)" }}
          >
            Filename
          </label>
          <input
            id={filenameId}
            type="text"
            value={filename}
            onChange={(event: React.ChangeEvent<HTMLInputElement>) =>
              onUpdateSetting("filename", event.target.value)
            }
            placeholder="images.pdf"
            className="w-full px-3 py-2 rounded-lg text-sm border-none"
            style={{
              backgroundColor: "var(--bg-tertiary)",
              color: "var(--text-primary)",
            }}
          />
        </div>
      </div>
    </div>
  );
}
