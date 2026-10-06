import { useId } from "react";
import ThumbnailColorPaletteSection from "./ThumbnailColorPaletteSection.tsx";
import type { ThumbnailSettingsCardProps } from "../hooks/useThumbnailCreator.js";

export default function ThumbnailSettingsCard({
  bgColor,
  onBackgroundChange,
  onTextChange,
  presetColors,
  text,
}: ThumbnailSettingsCardProps) {
  // PG-36: "Title Text" sat above the textarea without naming it, so the spec
  // could only say "the page's only textarea".
  const titleTextId = useId();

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
        className="space-y-5 pt-1 border-t"
        style={{ borderColor: "var(--border-color)" }}
      >
        <div>
          <label
            htmlFor={titleTextId}
            className="block text-sm font-medium mb-2"
            style={{ color: "var(--text-secondary)" }}
          >
            Title Text
          </label>
          <textarea
            id={titleTextId}
            value={text}
            onChange={(event: React.ChangeEvent<HTMLTextAreaElement>) =>
              onTextChange(event.target.value)
            }
            placeholder="Enter your title text..."
            rows={4}
            className="w-full px-4 py-3 rounded-xl border text-sm resize-none transition-colors focus:outline-none"
            style={{
              backgroundColor: "var(--input-bg)",
              borderColor: "var(--border-color)",
              color: "var(--text-primary)",
            }}
          />
        </div>
        <ThumbnailColorPaletteSection
          bgColor={bgColor}
          onBackgroundChange={onBackgroundChange}
          presetColors={presetColors}
        />
      </div>
    </div>
  );
}
