import RangeField from "../../../shared/ui/RangeField.tsx";
import BackgroundRemoverModelSelector from "./BackgroundRemoverModelSelector.tsx";
import BackgroundRemoverOutputPanel from "./BackgroundRemoverOutputPanel.tsx";
import ResetSettingsButton from "../../../shared/ui/ResetSettingsButton.tsx";
import type { BackgroundRemoverSettingsPanelProps } from "../hooks/useBackgroundRemover.js";

export type BackgroundRemoverSettingsProps =
  BackgroundRemoverSettingsPanelProps;

export default function BackgroundRemoverSettings({
  backgroundFilename,
  backgroundImageSrc,
  backgroundInputRef,
  backgroundModes,
  canResetSettings,
  exportFormats,
  hasImage,
  inputAccept,
  exportingFormats,
  modelState,
  result,
  resultSummary,
  settings,
  showsEdgeTolerance,
  onBackgroundInputChange,
  onClearBackgroundReplacement,
  onExport,
  onOpenBackgroundPicker,
  onResetSettings,
  onUpdateSetting,
}: BackgroundRemoverSettingsProps) {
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
          Removal Settings
        </h2>
        <ResetSettingsButton
          disabled={!canResetSettings}
          onReset={onResetSettings}
        />
      </div>

      <BackgroundRemoverModelSelector modelState={modelState} />

      <div
        className="space-y-4 pt-1 border-t"
        style={{ borderColor: "var(--border-color)" }}
      >
        <RangeField
          label="Threshold"
          value={settings.threshold}
          min={10}
          max={120}
          step={1}
          stepControls
          onChange={(value) => onUpdateSetting("threshold", value)}
        />
        {/* QB-2: hidden on `deeplab-single`, where the parameter has no
            colour-distance term to scale (see `consumesEdgeTolerance`). */}
        {showsEdgeTolerance ? (
          <RangeField
            label="Edge Tolerance"
            value={settings.edgeTolerance}
            min={10}
            max={120}
            step={1}
            onChange={(value) => onUpdateSetting("edgeTolerance", value)}
          />
        ) : null}
        <RangeField
          label="Mask Feather"
          value={settings.feather}
          min={0}
          max={32}
          step={1}
          stepControls
          onChange={(value) => onUpdateSetting("feather", value)}
        />
        {settings.backgroundMode === "blur" && (
          <RangeField
            label="Background Blur"
            value={settings.backgroundBlur}
            min={4}
            max={40}
            step={1}
            onChange={(value) => onUpdateSetting("backgroundBlur", value)}
          />
        )}
        <p
          className="text-xs leading-relaxed m-0"
          style={{ color: "var(--text-tertiary)" }}
        >
          The tiers are not a quality ladder. Fast measures colour distance, so
          it needs a plain, uniform backdrop and leaves a busy one in place. On
          photos of people and objects start at Balanced; Quality and Heavy only
          soften the mask Balanced produced — they cannot restore a subject it
          cut away.
        </p>
      </div>

      <div
        className="pt-1 border-t"
        style={{ borderColor: "var(--border-color)" }}
      >
        <BackgroundRemoverOutputPanel
          backgroundFilename={backgroundFilename}
          backgroundImageSrc={backgroundImageSrc}
          backgroundInputRef={backgroundInputRef}
          backgroundModes={backgroundModes}
          exportFormats={exportFormats}
          hasImage={hasImage}
          inputAccept={inputAccept}
          exportingFormats={exportingFormats}
          result={result}
          resultSummary={resultSummary}
          settings={settings}
          onBackgroundInputChange={onBackgroundInputChange}
          onClearBackgroundReplacement={onClearBackgroundReplacement}
          onExport={onExport}
          onOpenBackgroundPicker={onOpenBackgroundPicker}
          onUpdateSetting={onUpdateSetting}
        />
      </div>
    </div>
  );
}
