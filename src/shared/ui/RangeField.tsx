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
  /**
   * Optional −/+ buttons that flank the track (Roadmap 05, Q5-4). A UA range
   * thumb is a ~16 px target and a drag lands where the finger left it, which
   * is why the dogfooding read "numeric sliders are hard on touch". A button
   * applies exactly one configured `step` and is a target in its own right, so
   * it reaches a precise value without a gesture. Default off: the fourteen
   * frozen originals in `tests/unit/range-field-single-source.test.ts` render
   * without it and their equivalence fold must stay byte-identical, and the
   * task is to give the touch-tight sliders a second door, not to rebuild all
   * sixty-nine.
   */
  stepControls?: boolean;
};

/** Digits after the decimal point in `n`'s shortest form, for de-noising a step. */
function decimalPlaces(n: number): number {
  const text = String(n);
  const dot = text.indexOf(".");
  return dot === -1 ? 0 : text.length - dot - 1;
}

/**
 * The value one `direction` step lands on, clamped to `[min, max]`. Kept as a
 * pure export so the grid arithmetic is testable without a DOM. Counting steps
 * from `min` rather than adding to the live value holds the result on the
 * declared grid — `0.2 + 0.05` drifts to a long float, so the sum is re-rounded
 * to `step`'s own precision before it reaches state.
 */
export function stepSliderValue(
  value: number,
  min: number,
  max: number,
  step: number,
  direction: -1 | 1,
): number {
  const totalSteps = Math.round((max - min) / step);
  const current = Math.round((value - min) / step);
  const next = Math.min(Math.max(current + direction, 0), totalSteps);
  return Number((min + next * step).toFixed(decimalPlaces(step)));
}

export default function RangeField({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
  format,
  hint,
  stepControls = false,
}: RangeFieldProps) {
  const inputId = useId();
  const hintId = hint ? `${inputId}-hint` : undefined;
  const displayValue = format ? format(value) : String(value);

  const stepBy = (direction: -1 | 1): void => {
    onChange(stepSliderValue(value, min, max, step, direction));
  };

  // The button is a nameable control, so its label has to say what it changes.
  // A ReactNode label is only stringifiable for the string case; a non-string
  // falls back to the bare verb rather than "[object Object]".
  const stepName = (verb: string): string =>
    typeof label === "string" ? `${verb} ${label}` : verb;

  const track = (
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
      // touch floor WCAG 2.5.8 sets for every one of the 69 sliders. With step
      // controls the track flexes to the leftover width instead of claiming it
      // all, but the 24 px height is the same floor either way.
      className={stepControls ? "flex-1 min-w-0 h-6" : "w-full h-6"}
    />
  );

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

      {stepControls ? (
        <div className="flex items-center gap-2">
          <StepButton
            sign="−"
            onClick={() => stepBy(-1)}
            disabled={value <= min}
            name={stepName("Decrease")}
          />
          {track}
          <StepButton
            sign="+"
            onClick={() => stepBy(1)}
            disabled={value >= max}
            name={stepName("Increase")}
          />
        </div>
      ) : (
        track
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

/**
 * A −/+ step button. It is a real target at the 24 px floor (w-6/h-6) so the
 * touch affordance the slider itself lacks is not traded for an equally-small
 * tap; it is disabled rather than hidden at the boundary, which keeps the row
 * stable and lets a screen reader announce the limit instead of the control
 * vanishing mid-interaction.
 */
function StepButton({
  sign,
  onClick,
  disabled,
  name,
}: {
  sign: "−" | "+";
  onClick: () => void;
  disabled: boolean;
  name: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={name}
      className="shrink-0 w-6 h-6 rounded-md border flex items-center justify-center text-base leading-none cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed touch-manipulation"
      style={{
        borderColor: "var(--border-color)",
        backgroundColor: "var(--bg-tertiary)",
        color: "var(--text-secondary)",
      }}
    >
      {sign}
    </button>
  );
}
