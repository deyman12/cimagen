import { Check, Copy } from "lucide-react";
import { formatHsl, formatRgb } from "../lib/colorPicker.js";
import type { ColorPickerResultCardProps } from "../hooks/useColorPicker.js";

export default function ColorPickerResultCard({
  copiedKey,
  currentColor,
  onCopyHex,
  onCopyHsl,
  onCopyRgb,
}: ColorPickerResultCardProps) {
  const rows = currentColor
    ? [
        {
          key: "hex" as const,
          label: "HEX",
          value: currentColor.hex,
          onCopy: onCopyHex,
        },
        {
          key: "rgb" as const,
          label: "RGB",
          value: formatRgb(currentColor),
          onCopy: onCopyRgb,
        },
        {
          key: "hsl" as const,
          label: "HSL",
          value: formatHsl(currentColor),
          onCopy: onCopyHsl,
        },
      ]
    : [];

  return (
    <div
      className="rounded-xl border p-5 space-y-4"
      style={{
        borderColor: "var(--border-color)",
        backgroundColor: "var(--card-bg)",
        boxShadow: "var(--card-shadow)",
      }}
    >
      <h2
        className="text-sm font-medium m-0"
        style={{ color: "var(--text-secondary)" }}
      >
        Sampled color
      </h2>
      {currentColor ? (
        <>
          <div className="flex items-center gap-4">
            <div
              aria-hidden="true"
              className="rounded-lg border shrink-0"
              style={{
                width: 64,
                height: 64,
                backgroundColor: currentColor.hex,
                borderColor: "var(--border-color)",
              }}
            />
            <div>
              <p
                className="text-lg font-semibold m-0"
                style={{ color: "var(--text-primary)" }}
              >
                {currentColor.hex}
              </p>
              <p
                className="text-xs m-0"
                style={{ color: "var(--text-tertiary)" }}
              >
                {`Sampled at pixel ${currentColor.x}, ${currentColor.y}`}
              </p>
            </div>
          </div>
          <div className="space-y-2">
            {rows.map((row) => (
              <div
                key={row.key}
                className="flex items-center justify-between gap-3"
              >
                <span
                  className="text-xs font-medium"
                  style={{ color: "var(--text-tertiary)" }}
                >
                  {row.label}
                </span>
                <span
                  className="text-sm font-medium"
                  style={{ color: "var(--text-primary)" }}
                >
                  {row.value}
                </span>
                <button
                  type="button"
                  onClick={row.onCopy}
                  aria-label={`Copy the ${row.label} value`}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer border transition-all"
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    color: "var(--text-secondary)",
                    borderColor: "var(--border-color)",
                  }}
                >
                  {copiedKey === row.key ? (
                    <Check size={13} />
                  ) : (
                    <Copy size={13} />
                  )}
                  {copiedKey === row.key ? "Copied" : "Copy"}
                </button>
              </div>
            ))}
          </div>
        </>
      ) : (
        <p className="text-sm m-0" style={{ color: "var(--text-tertiary)" }}>
          No colour sampled yet. Click or drag on the image and the colour
          under the pointer lands here, ready to copy.
        </p>
      )}
    </div>
  );
}
