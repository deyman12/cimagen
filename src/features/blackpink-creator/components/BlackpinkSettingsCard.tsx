import { useId } from "react";

import type { BlackpinkSettingsCardProps } from "../hooks/useBlackpinkCreator.js";

export default function BlackpinkSettingsCard({
  onTextChange,
  text,
}: BlackpinkSettingsCardProps) {
  // PG-36: the page's only caption and its only field, never joined.
  const textFieldId = useId();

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
        className="space-y-4 pt-1 border-t"
        style={{ borderColor: "var(--border-color)" }}
      >
        <div>
          <label
            htmlFor={textFieldId}
            className="block text-sm font-medium mb-2"
            style={{ color: "var(--text-secondary)" }}
          >
            Your Text
          </label>
          <input
            id={textFieldId}
            type="text"
            value={text}
            onChange={(event) => onTextChange(event.target.value)}
            placeholder="Enter text..."
            className="w-full px-4 py-3 rounded-xl border text-sm transition-colors focus:outline-none"
            style={{
              backgroundColor: "var(--input-bg)",
              borderColor: "var(--border-color)",
              color: "var(--text-primary)",
            }}
          />
        </div>
      </div>
    </div>
  );
}
