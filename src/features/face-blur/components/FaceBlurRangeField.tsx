export interface FaceBlurRangeFieldProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
}

export default function FaceBlurRangeField({
  label,
  value,
  min,
  max,
  step,
  onChange,
}: FaceBlurRangeFieldProps) {
  return (
    <div>
      <div className="flex items-center justify-between gap-3 mb-2">
        <label
          className="text-sm font-medium"
          style={{ color: "var(--text-secondary)" }}
        >
          {label}
        </label>
        <span className="text-xs" style={{ color: "var(--text-tertiary)" }}>
          {value}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event: React.ChangeEvent<HTMLInputElement>) =>
          onChange(Number(event.target.value))
        }
        className="w-full"
      />
    </div>
  );
}
