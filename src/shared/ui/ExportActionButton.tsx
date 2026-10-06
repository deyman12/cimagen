import type { ReactNode } from "react";

/**
 * PG-29: the export card's *button* has one owner.
 *
 * PG-09 folded the export card's chrome onto `CreatorExportCardShell` but
 * deliberately left the button layer, because a button inside the payload
 * needed its own census of enabled/disabled colour states. That census found
 * the same shape re-authored three ways across the export surfaces — `px-4 py-2`
 * small, `px-4 py-2.5` (a 2px drift on five files) and a byte-identical
 * `px-6 py-3 rounded-xl font-semibold` full-width CTA on the three converters —
 * with the label colour driven two ways (`text-white` class vs `color:#ffffff`
 * inline) and the `disabled ? var(--bg-tertiary) : var(--color-primary-600)`
 * background recomputed per card. `ocr-reader` and `metadata-viewer` had already
 * extracted a local button each, proving the shape is worth owning.
 *
 * The disabled pair is this owner's own behaviour: a disabled control turns grey
 * (tertiary background, tertiary label) rather than fading, so no card hand-writes
 * the pair again. The three measured axes stay — `tone` (primary fill vs tertiary
 * copy action), `size` (`md` vs the converters' `lg`) and `fullWidth` — because each
 * is a counted, intentional design, not an accidental local shape; the accidental
 * ones (the `py-2.5` drift, the two stray `border` copy buttons, the absent
 * `justify-center`) are folded away and recorded as visual deltas.
 */

type ExportActionTone = "primary" | "secondary";
type ExportActionSize = "md" | "lg";

export interface ExportActionButtonProps {
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  tone?: ExportActionTone;
  size?: ExportActionSize;
  fullWidth?: boolean;
}

export default function ExportActionButton({
  children,
  onClick,
  disabled = false,
  tone = "primary",
  size = "md",
  fullWidth = false,
}: ExportActionButtonProps) {
  const sizeClasses =
    size === "lg"
      ? "px-6 py-3 rounded-xl font-semibold"
      : "px-4 py-2 rounded-lg font-medium";

  const style =
    tone === "secondary"
      ? {
          backgroundColor: "var(--bg-tertiary)",
          color: disabled ? "var(--text-tertiary)" : "var(--text-primary)",
        }
      : {
          backgroundColor: disabled
            ? "var(--bg-tertiary)"
            : "var(--color-primary-600)",
          color: disabled ? "var(--text-tertiary)" : "#ffffff",
        };

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`flex items-center justify-center gap-2 text-sm cursor-pointer border-none disabled:cursor-not-allowed ${sizeClasses}${
        fullWidth ? " w-full" : ""
      }`}
      style={style}
    >
      {children}
    </button>
  );
}
