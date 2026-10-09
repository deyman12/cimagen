import { useId } from "react";
import ColorField from "../../../shared/ui/ColorField.tsx";
import HexColorInput from "../../../shared/ui/HexColorInput.tsx";
import RangeField from "../../../shared/ui/RangeField.tsx";
import type { AppIconSettingsCardProps } from "../hooks/useAppIconGenerator.js";

export default function AppIconSettingsCard({
  androidName,
  appName,
  backgroundColor,
  badgeColor,
  badgeEnabled,
  badgeText,
  onAndroidNameChange,
  onAppNameChange,
  onBackgroundColorChange,
  onBadgeColorChange,
  onBadgeEnabledChange,
  onBadgeTextChange,
  onZoomChange,
  zoom,
}: AppIconSettingsCardProps) {
  // PG-36: four captions here name nothing — three text boxes and a hand-rolled
  // switch whose only "label" is the wrapping element around an `sr-only`
  // checkbox, which carries no text at all.
  const appNameId = useId();
  const androidNameId = useId();
  const badgeEnabledId = useId();
  const badgeTextId = useId();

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
        <RangeField
          label="Image Scale"
          min={0.5}
          max={1.5}
          step={0.01}
          value={zoom}
          stepControls
          onChange={onZoomChange}
        />
        <ColorField
          label="Background Color"
          value={backgroundColor}
          onChange={onBackgroundColorChange}
        >
          <HexColorInput
            aria-label="Background colour hex"
            value={backgroundColor}
            onChange={onBackgroundColorChange}
            className="flex-1 px-3 py-2 rounded-lg text-sm border-none"
            style={{
              backgroundColor: "var(--bg-tertiary)",
              color: "var(--text-primary)",
            }}
          />
        </ColorField>
        <div>
          <label
            htmlFor={appNameId}
            className="block text-sm font-medium mb-2"
            style={{ color: "var(--text-secondary)" }}
          >
            App Name
          </label>
          <input
            id={appNameId}
            type="text"
            value={appName}
            placeholder="My App"
            onChange={(e) => onAppNameChange(e.target.value)}
            className="w-full px-3 py-2 rounded-lg text-sm border-none"
            style={{
              backgroundColor: "var(--bg-tertiary)",
              color: "var(--text-primary)",
            }}
          />
        </div>
        <div>
          <label
            htmlFor={androidNameId}
            className="block text-sm font-medium mb-2"
            style={{ color: "var(--text-secondary)" }}
          >
            Android File Name
          </label>
          <input
            id={androidNameId}
            type="text"
            value={androidName}
            onChange={(e) => onAndroidNameChange(e.target.value)}
            className="w-full px-3 py-2 rounded-lg text-sm border-none"
            style={{
              backgroundColor: "var(--bg-tertiary)",
              color: "var(--text-primary)",
            }}
          />
        </div>
        <div
          style={{
            borderTop: "1px solid var(--border-color)",
            paddingTop: "1rem",
          }}
        >
          <div className="flex items-center justify-between mb-3">
            <label
              htmlFor={badgeEnabledId}
              className="text-sm font-medium"
              style={{ color: "var(--text-secondary)" }}
            >
              Badge Strip
            </label>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                id={badgeEnabledId}
                type="checkbox"
                checked={badgeEnabled}
                onChange={(e) => onBadgeEnabledChange(e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-gray-200 rounded-full peer after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600 peer-checked:after:translate-x-full"></div>
            </label>
          </div>
          {badgeEnabled && (
            <div className="space-y-3">
              <div>
                <label
                  htmlFor={badgeTextId}
                  className="block text-sm font-medium mb-2"
                  style={{ color: "var(--text-secondary)" }}
                >
                  Badge Text
                </label>
                <input
                  id={badgeTextId}
                  type="text"
                  value={badgeText}
                  onChange={(e) => onBadgeTextChange(e.target.value)}
                  maxLength={10}
                  className="w-full px-3 py-2 rounded-lg text-sm border-none"
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    color: "var(--text-primary)",
                  }}
                />
              </div>
              <ColorField
                label="Badge Color"
                value={badgeColor}
                onChange={onBadgeColorChange}
              >
                <HexColorInput
                  aria-label="Badge colour hex"
                  value={badgeColor}
                  onChange={onBadgeColorChange}
                  className="flex-1 px-3 py-2 rounded-lg text-sm border-none"
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    color: "var(--text-primary)",
                  }}
                />
              </ColorField>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
