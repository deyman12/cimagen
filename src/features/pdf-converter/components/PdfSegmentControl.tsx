import { useId } from "react";

import type { PdfSegmentOption } from "../lib/index.js";

export default function PdfSegmentControl<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: Array<PdfSegmentOption<T>>;
  value: T;
  onChange: (value: T) => void;
}) {
  // PG-36: every `PdfSegmentControl` call site (Page Size, Orientation, Layout,
  // Background…) captioned a set of buttons with a bare `<label>`, so one fix
  // here names the caption on all of them.
  const groupId = useId();

  return (
    <div>
      <span
        id={groupId}
        className="block text-sm font-medium mb-2"
        style={{ color: "var(--text-secondary)" }}
      >
        {label}
      </span>
      <div role="group" aria-labelledby={groupId} className="grid grid-cols-2 gap-2">
        {options.map((option) => {
          const isActive = option.value === value;

          return (
            <button
              key={option.value}
              type="button"
              onClick={() => onChange(option.value)}
              className="px-3 py-2 rounded-lg text-sm font-medium transition-all border-none cursor-pointer"
              style={{
                backgroundColor: isActive
                  ? "var(--color-primary-600)"
                  : "var(--bg-tertiary)",
                color: isActive ? "#fff" : "var(--text-primary)",
              }}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
