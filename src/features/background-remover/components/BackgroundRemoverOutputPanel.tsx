import { Download, Loader2, Upload, X } from "lucide-react";
import { useId } from "react";
import ColorField from "../../../shared/ui/ColorField.tsx";
import CreatorSelect from "../../../shared/ui/CreatorSelect.tsx";
import ExportActionButton from "../../../shared/ui/ExportActionButton.tsx";
import { HIDDEN_INPUT_STYLE } from "../../../shared/lib/hiddenInputStyle.js";
import type { BackgroundRemoverSettingsPanelProps } from "../hooks/useBackgroundRemover.js";

/** All settings-panel props except the model selector state, which stays in
 * BackgroundRemoverSettings (same split as the original JSX), and except the
 * reset control, which sits in that component's card header. */
export type BackgroundRemoverOutputPanelProps = Omit<
  BackgroundRemoverSettingsPanelProps,
  "modelState" | "canResetSettings" | "onResetSettings" | "showsEdgeTolerance"
>;

export default function BackgroundRemoverOutputPanel({
  backgroundFilename,
  backgroundImageSrc,
  backgroundInputRef,
  backgroundModes,
  exportFormats,
  hasImage,
  inputAccept,
  exportingFormats,
  result,
  resultSummary,
  settings,
  onBackgroundInputChange,
  onClearBackgroundReplacement,
  onExport,
  onOpenBackgroundPicker,
  onUpdateSetting,
}: BackgroundRemoverOutputPanelProps) {
  const isAnyExporting = Object.values(exportingFormats).some(
    (flag) => flag === true,
  );
  // PG-36: the export row is a set of buttons, so its caption names the set
  // through the group association rather than a bare `<label>`.
  const exportGroupId = useId();

  return (
    <div className="space-y-4">
      <CreatorSelect
        label="Background Output"
        value={settings.backgroundMode}
        options={backgroundModes.map(([value, label]) => ({ value, label }))}
        onChange={(value) => onUpdateSetting("backgroundMode", value)}
      />

      {settings.backgroundMode === "color" && (
        <ColorField
          label="Solid color"
          value={settings.backgroundColor}
          onChange={(value) => onUpdateSetting("backgroundColor", value)}
        />
      )}

      {settings.backgroundMode === "gradient" && (
        <div className="grid grid-cols-2 gap-4">
          <ColorField
            label="Gradient start"
            value={settings.gradientFrom}
            onChange={(value) => onUpdateSetting("gradientFrom", value)}
          />
          <ColorField
            label="Gradient end"
            value={settings.gradientTo}
            onChange={(value) => onUpdateSetting("gradientTo", value)}
          />
        </div>
      )}

      {settings.backgroundMode === "image" && (
        <>
          <button
            type="button"
            onClick={onOpenBackgroundPicker}
            className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-medium cursor-pointer border"
            style={{
              borderColor: "var(--border-color)",
              backgroundColor: "var(--bg-tertiary)",
              color: "var(--text-secondary)",
            }}
          >
            <Upload size={16} />
            Upload replacement background
          </button>

          <input
            ref={backgroundInputRef}
            type="file"
            accept={inputAccept}
            style={HIDDEN_INPUT_STYLE}
            tabIndex={-1}
            aria-hidden="true"
            onChange={onBackgroundInputChange}
          />

          {backgroundImageSrc && (
            <div
              className="rounded-lg border overflow-hidden"
              style={{ borderColor: "var(--border-color)" }}
            >
              <img
                src={backgroundImageSrc}
                alt="Replacement background"
                className="w-full h-32 object-cover block"
              />
              <div
                className="flex items-center justify-between px-3 py-2"
                style={{ backgroundColor: "var(--bg-tertiary)" }}
              >
                <span
                  className="text-xs truncate"
                  style={{ color: "var(--text-secondary)" }}
                >
                  {backgroundFilename || "Replacement background"}
                </span>
                <button
                  type="button"
                  onClick={onClearBackgroundReplacement}
                  className="p-1 rounded-md cursor-pointer border-none"
                  style={{
                    color: "var(--text-tertiary)",
                    backgroundColor: "transparent",
                  }}
                >
                  <X size={14} />
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {result && resultSummary && (
        <div className="grid grid-cols-2 gap-3">
          {resultSummary.map(([label, value]) => (
            <div
              key={label}
              className="rounded-lg border px-3 py-3"
              style={{ borderColor: "var(--border-color)" }}
            >
              <p
                className="text-xs m-0 mb-1"
                style={{ color: "var(--text-tertiary)" }}
              >
                {label}
              </p>
              <p
                className="text-sm font-semibold m-0 break-all"
                style={{ color: "var(--text-primary)" }}
              >
                {value}
              </p>
            </div>
          ))}
        </div>
      )}

      <div>
        <span
          id={exportGroupId}
          className="block text-sm font-medium mb-2"
          style={{ color: "var(--text-secondary)" }}
        >
          Export
        </span>
        <div
          role="group"
          aria-labelledby={exportGroupId}
          className="flex flex-wrap gap-3"
        >
          {exportFormats.map(([format, label]) => (
            <ExportActionButton
              key={format}
              disabled={!hasImage || isAnyExporting}
              onClick={() => onExport(format)}
            >
              {exportingFormats[format] ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <Download size={16} />
              )}
              {label}
            </ExportActionButton>
          ))}
        </div>
      </div>

      {result?.note && (
        <p
          className="text-xs leading-relaxed m-0"
          style={{ color: "var(--text-tertiary)" }}
        >
          {result.note}
        </p>
      )}
      {result?.warning && (
        <p className="text-xs leading-relaxed m-0" style={{ color: "#b45309" }}>
          {result.warning}
        </p>
      )}
    </div>
  );
}
