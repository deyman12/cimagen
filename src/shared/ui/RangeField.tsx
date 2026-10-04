import { useId, type ReactNode } from "react";

/**
 * Canonical range control (modernization IN-01). Replaces the 14 per-feature
 * *RangeField clones: the label/value row and the input were byte-identical
 * across them, and every clone rendered the label as a sibling of the input
 * with no htmlFor, so the slider had no accessible name.
 */

export type RangeFieldProps = {
  label: ReactNode;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
  /** Display transform for the value readout. Also announced as the value. */
  format?: (value: number) => string;
  hint?: ReactNode;
};

export default function RangeField({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
  format,
  hint,
}: RangeFieldProps) {
  const inputId = useId();
  const hintId = hint ? `${inputId}-hint` : undefined;
  const displayValue = format ? format(value) : String(value);

  return (
    <div>
      <div className="flex items-center justify-between gap-3 mb-2">
        <label
          htmlFor={inputId}
          className="text-sm font-medium"
          style={{ color: "var(--text-secondary)" }}
        >
          {label}
        </label>
        <span className="text-xs" style={{ color: "var(--text-tertiary)" }}>
          {displayValue}
        </span>
      </div>

      <input
        id={inputId}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={format ? displayValue : undefined}
        aria-describedby={hintId}
        onChange={(event) => onChange(Number(event.target.value))}
        // h-6: the UA-drawn range box is 16 px tall, which is under the 24 px
        // touch floor WCAG 2.5.8 sets for every one of the 69 sliders.
        className="w-full h-6"
      />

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
