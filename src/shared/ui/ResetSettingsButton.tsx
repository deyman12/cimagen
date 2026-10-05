import { RotateCcw } from "lucide-react";

/**
 * The control that puts a settings panel back.
 *
 * One label because the product already has one: the three `Reset` buttons that
 * existed before PG-05 (`advanced-cropper` transforms, `html-to-image` sample
 * source, `watermark-tool` layer list) are all scoped by the container they sit
 * in, and this one sits in the card whose heading says `Settings`. A second word
 * for the same verb is how `Export`/`Download` ended up (IN-11).
 *
 * It owns the label, the icon and the disabled rule; the card owns where it goes.
 */
export type ResetSettingsButtonProps = {
  disabled?: boolean;
  onReset: () => void;
};

export default function ResetSettingsButton({
  disabled = false,
  onReset,
}: ResetSettingsButtonProps) {
  return (
    <button
      type="button"
      onClick={onReset}
      disabled={disabled}
      title="Reset this panel's settings to their defaults"
      className="flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer border disabled:opacity-50 disabled:cursor-not-allowed"
      style={{
        borderColor: "var(--border-color)",
        backgroundColor: "transparent",
        color: "var(--text-secondary)",
      }}
    >
      <RotateCcw size={14} />
      Reset
    </button>
  );
}
