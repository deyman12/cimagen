import { useId } from "react";
import CreatorCheckbox from "../../../shared/ui/CreatorCheckbox.tsx";
import ResetSettingsButton from "../../../shared/ui/ResetSettingsButton.tsx";
import BlueArchiveLogoPositionControls from "./BlueArchiveLogoPositionControls.tsx";
import type { BlueArchiveLogoSettingsCardProps } from "../hooks/useBlueArchiveLogo.js";

export default function BlueArchiveLogoSettingsCard({
  canResetSettings,
  onResetSettings,
  onUpdateSetting,
  settings,
}: BlueArchiveLogoSettingsCardProps) {
  // PG-36: the two text captions named nothing, so the LEFT/RIGHT half of the
  // composition was only reachable by DOM order.
  const leftTextId = useId();
  const rightTextId = useId();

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
        className="space-y-5 pt-1 border-t"
        style={{ borderColor: "var(--border-color)" }}
      >
        <div>
          <label
            htmlFor={leftTextId}
            className="block text-sm font-medium mb-2"
            style={{ color: "var(--text-secondary)" }}
          >
            Left Text
          </label>
          <input
            id={leftTextId}
            type="text"
            value={settings.leftText}
            onChange={(event: React.ChangeEvent<HTMLInputElement>) =>
              onUpdateSetting("leftText", event.target.value)
            }
            className="w-full px-4 py-3 rounded-xl border text-sm transition-colors focus:outline-none"
            style={{
              backgroundColor: "var(--input-bg)",
              borderColor: "var(--border-color)",
              color: "var(--text-primary)",
            }}
          />
        </div>

        <div>
          <label
            htmlFor={rightTextId}
            className="block text-sm font-medium mb-2"
            style={{ color: "var(--text-secondary)" }}
          >
            Right Text
          </label>
          <input
            id={rightTextId}
            type="text"
            value={settings.rightText}
            onChange={(event: React.ChangeEvent<HTMLInputElement>) =>
              onUpdateSetting("rightText", event.target.value)
            }
            className="w-full px-4 py-3 rounded-xl border text-sm transition-colors focus:outline-none"
            style={{
              backgroundColor: "var(--input-bg)",
              borderColor: "var(--border-color)",
              color: "var(--text-primary)",
            }}
          />
        </div>

        <div
          className="flex items-center justify-between gap-3 pt-1 border-t"
          style={{ borderColor: "var(--border-color)" }}
        >
          <h3
            className="text-sm font-medium m-0"
            style={{ color: "var(--text-secondary)" }}
          >
            Layout
          </h3>
          <ResetSettingsButton
            disabled={!canResetSettings}
            onReset={onResetSettings}
            title="Reset the halo position and transparency to their defaults — your text is kept"
          />
        </div>

        <CreatorCheckbox
          checked={settings.transparentMode}
          label="Transparent mode"
          description="Keep the background transparent for PNG export and preview checkerboard mode."
          onChange={(value) =>
            onUpdateSetting("transparentMode", value)
          }
        />

        <BlueArchiveLogoPositionControls
          label="Halo / Cross Position"
          x={settings.decorationOffsetX}
          y={settings.decorationOffsetY}
          onXChange={(value) =>
            onUpdateSetting("decorationOffsetX", value)
          }
          onYChange={(value) =>
            onUpdateSetting("decorationOffsetY", value)
          }
        />
      </div>
    </div>
  );
}
