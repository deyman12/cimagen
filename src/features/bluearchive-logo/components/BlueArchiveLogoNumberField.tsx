export type BlueArchiveLogoNumberFieldProps = {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
};

export default function BlueArchiveLogoNumberField({
  label,
  value,
  min,
  max,
  onChange,
}: BlueArchiveLogoNumberFieldProps) {
  return (
    <div>
      <label
        className="block text-sm font-medium mb-2"
        style={{ color: "var(--text-secondary)" }}
      >
        {label}
      </label>

      <input
        type="number"
        min={min}
        max={max}
        step={1}
        value={value}
        onChange={(event: React.ChangeEvent<HTMLInputElement>) =>
          onChange(Number(event.target.value))
        }
        className="w-full px-4 py-3 rounded-xl border text-sm transition-colors focus:outline-none"
        style={{
          backgroundColor: "var(--input-bg)",
          borderColor: "var(--border-color)",
          color: "var(--text-primary)",
        }}
      />
    </div>
  );
}
