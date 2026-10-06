import { useState, type CSSProperties } from "react";

/**
 * The companion hex text box beside a `ColorField` swatch (PG-28).
 *
 * Census at `reports/96` found three hand-written `#rrggbb` inputs — app-icon
 * `backgroundColor` and `badgeColor`, and thumbnail `bgColor` — each writing the
 * raw keystroke straight into state. So `#f`, `#12` or `#gggggg` was a legitimate
 * stored colour until the renderer disagreed, exactly the value the swatch could
 * not show. `ColorField` normalises what the *swatch paints*, but the *state*
 * beside it stayed unguarded, and colour state is what export reads.
 *
 * The commit rule lives here — with the control that holds the draft — not as a
 * new prop on the colour owner. It mirrors `NumberField`'s established contract
 * (`shared/ui/NumberField.tsx`): typing commits a complete value live so previews
 * keep updating, an incomplete or invalid draft is never snapped over while the
 * user is mid-word, and blur either normalises a real hex or discards the draft
 * back to the last committed colour.
 *
 * This is a text box, so it is placed as `ColorField`'s `children`; it does not
 * own a caption — the swatch's `ColorField` label already names the pair.
 */
export type HexColorInputProps = {
  /** The committed colour — always a complete `#rrggbb`. */
  value: string;
  onChange: (value: string) => void;
  id?: string;
  "aria-label"?: string;
  placeholder?: string;
  className?: string;
  style?: CSSProperties;
};

const HEX6 = /^#([0-9a-fA-F]{6})$/;
const HEX3 = /^#([0-9a-fA-F]{3})$/;

/**
 * A complete `#rrggbb` normalised to lowercase, or null. Accepts the `#rgb`
 * shorthand so a user who types three digits is not silently reverted, and
 * lowercases so a hand-typed value matches the preset swatches and reads as one
 * shape in state.
 */
export function normalizeHexColor(raw: string): string | null {
  const trimmed = raw.trim();
  const six = HEX6.exec(trimmed);
  if (six?.[1]) return `#${six[1].toLowerCase()}`;
  const three = HEX3.exec(trimmed);
  if (three?.[1]) {
    const [r = "", g = "", b = ""] = three[1];
    return `#${(r + r + g + g + b + b).toLowerCase()}`;
  }
  return null;
}

export default function HexColorInput({
  value,
  onChange,
  id,
  "aria-label": ariaLabel,
  placeholder = "#000000",
  className,
  style,
}: HexColorInputProps) {
  // null means "not editing" — the box then shows the committed value, so a swatch
  // or preset click that moves `value` from outside is reflected without a keypress.
  const [draft, setDraft] = useState<string | null>(null);
  const display = draft ?? value;

  return (
    <input
      type="text"
      id={id}
      aria-label={ariaLabel}
      placeholder={placeholder}
      spellCheck={false}
      autoComplete="off"
      value={display}
      onChange={(event: React.ChangeEvent<HTMLInputElement>) => {
        const raw = event.target.value;
        setDraft(raw);
        // Live-commit only a complete hex; an in-progress `#a`/`#ab` commits nothing.
        if (HEX6.test(raw.trim())) {
          onChange(normalizeHexColor(raw) as string);
        }
      }}
      onBlur={() => {
        const normalized = normalizeHexColor(draft ?? "");
        setDraft(null);
        if (normalized !== null && normalized !== value) {
          onChange(normalized);
        }
      }}
      className={
        className ??
        "w-32 px-3 py-2 rounded-lg border text-sm font-mono transition-colors focus:outline-none"
      }
      style={
        style ?? {
          backgroundColor: "var(--input-bg)",
          borderColor: "var(--border-color)",
          color: "var(--text-primary)",
        }
      }
    />
  );
}
