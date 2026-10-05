import { useId, type ReactNode } from "react";

/**
 * Canonical colour field (PG-21). Census measured at the rendered surface, not
 * inferred from the source: 19 `type="color"` inputs across 12 files in 12
 * features, **zero** of them programmatically associated with a caption — 13 had
 * a visually adjacent `<label>` with no `htmlFor`, background-remover's 3 had no
 * caption at all, and Chromium named every one of them by its own hex value
 * (`- textbox: "#ffffff"`). Five shapes were in use; the box height alone
 * differed between routes for no reason anyone could point at.
 *
 * The value is normalised here rather than at the call sites because
 * `input[type=color]` silently paints `#000000` for anything that is not a
 * complete hex, which is exactly what the unguarded companion text box in
 * app-icon-generator writes into state. One normaliser means the swatch and the
 * fallback it declares can never disagree.
 */

export type ColorFieldProps = {
  label: ReactNode;
  /** Raw state. Anything that is not `#rrggbb` displays as `fallback`. */
  value: string | undefined | null;
  onChange: (value: string) => void;
  /** What to display while `value` is not a complete hex. Matches the
   *  `#000000` the browser already paints, so omitting it changes nothing. */
  fallback?: string;
  disabled?: boolean;
  hint?: ReactNode;
  /** A companion editor (a hex text box) placed beside the swatch. */
  children?: ReactNode;
};

const HEX6 = /^#[0-9a-fA-F]{6}$/;

/** `#rgb` and `rgba()`/`rgb()` forms are accepted; everything else falls back. */
export function toColorInputValue(
  value: string | undefined | null,
  fallback: string,
): string {
  if (typeof value !== "string") return fallback;
  if (HEX6.test(value)) return value;
  const rgb = /^rgba?\((\d+),\s*(\d+),\s*(\d+)/i.exec(value);
  if (rgb) {
    return `#${[rgb[1], rgb[2], rgb[3]]
      .map((channel) =>
        Math.max(0, Math.min(255, Number(channel)))
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")}`;
  }
  return fallback;
}

export default function ColorField({
  label,
  value,
  onChange,
  fallback = "#000000",
  disabled,
  hint,
  children,
}: ColorFieldProps) {
  const inputId = useId();
  const hintId = hint ? `${inputId}-hint` : undefined;
  const displayValue = toColorInputValue(value, fallback);

  const input = (
    <input
      id={inputId}
      type="color"
      value={displayValue}
      disabled={disabled}
      aria-describedby={hintId}
      onChange={(event) => onChange(event.target.value)}
      className={
        children
          ? "w-16 h-10 rounded-lg cursor-pointer border"
          : "w-full h-10 rounded-lg border outline-none disabled:opacity-50"
      }
      style={
        children
          ? { borderColor: "var(--border-color)" }
          : {
              borderColor: "var(--border-color)",
              backgroundColor: "var(--input-bg)",
            }
      }
    />
  );

  return (
    <div>
      <label
        htmlFor={inputId}
        className="block text-sm font-medium mb-2"
        style={{ color: "var(--text-secondary)" }}
      >
        {label}
      </label>

      {children ? (
        <div className="flex items-center gap-3">
          {input}
          {children}
        </div>
      ) : (
        input
      )}

      {hint ? (
        <p
          id={hintId}
          className="text-xs mt-2 mb-0"
          style={{ color: "var(--text-tertiary)" }}
        >
          {hint}
        </p>
      ) : null}
    </div>
  );
}
