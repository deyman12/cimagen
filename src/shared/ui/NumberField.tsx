import { useId, useState, type ReactNode } from "react";

/**
 * Canonical numeric field (modernization IN-01). Census in
 * `contexts/09` §11: the twelve existing inputs all rendered their label as an
 * unattached sibling (no accessible name), and a controlled `type="number"`
 * never enforces the `min`/`max` it advertises, so out-of-range values reached
 * state on every keystroke. The `Number(v) || fallback` idiom used at seven of
 * them only blocked `Number("")` = 0, and made the field impossible to clear.
 *
 * Contract: typing commits the parsed value immediately (live previews keep
 * updating, as today); an unparseable or empty draft commits nothing and is not
 * snapped back; the range is enforced on blur, because clamping each keystroke
 * would make `30` untypeable in a `min="8"` box.
 */

export type NumberFieldProps = {
  label: ReactNode;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
  onChange: (value: number) => void;
  hint?: ReactNode;
};

/** A draft counts only when it parses to a finite number; "" and "abc" do not. */
export function parseDraft(draft: string): number | null {
  if (draft.trim() === "") return null;
  const parsed = Number(draft);
  return Number.isFinite(parsed) ? parsed : null;
}

export function clampToRange(value: number, min?: number, max?: number): number {
  if (min !== undefined && value < min) return min;
  if (max !== undefined && value > max) return max;
  return value;
}

export default function NumberField({
  label,
  value,
  min,
  max,
  step,
  disabled,
  onChange,
  hint,
}: NumberFieldProps) {
  const inputId = useId();
  const hintId = hint ? `${inputId}-hint` : undefined;
  const [draft, setDraft] = useState<string | null>(null);

  return (
    <div>
      <label
        htmlFor={inputId}
        className="block text-sm font-medium mb-2"
        style={{ color: "var(--text-secondary)" }}
      >
        {label}
      </label>

      <input
        id={inputId}
        type="number"
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        value={draft ?? String(value)}
        aria-describedby={hintId}
        onChange={(event) => {
          const raw = event.target.value;
          setDraft(raw);
          const parsed = parseDraft(raw);
          if (parsed !== null) onChange(parsed);
        }}
        onBlur={() => {
          const parsed = parseDraft(draft ?? "");
          setDraft(null);
          if (parsed !== null) {
            const clamped = clampToRange(parsed, min, max);
            if (clamped !== value) onChange(clamped);
          }
        }}
        className="w-full px-3 py-2 rounded-lg border outline-none disabled:opacity-60"
        style={{
          backgroundColor: "var(--input-bg)",
          borderColor: "var(--border-color)",
          color: "var(--text-primary)",
        }}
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
