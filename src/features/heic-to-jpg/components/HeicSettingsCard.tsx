import type { HeicSettingsCardProps } from "../hooks/useHeicToJpg.js";

export default function HeicSettingsCard({
  fileName,
  hasPhoto,
  imageCount,
  onClearPhoto,
}: HeicSettingsCardProps) {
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
        className="space-y-3 pt-1 border-t"
        style={{ borderColor: "var(--border-color)" }}
      >
        <span
          className="block text-sm font-medium"
          style={{ color: "var(--text-secondary)" }}
        >
          {hasPhoto ? `Photo (${fileName})` : "Photo"}
        </span>
        <button
          type="button"
          onClick={onClearPhoto}
          disabled={!hasPhoto}
          className="px-3 py-2 rounded-lg text-sm font-medium cursor-pointer border transition-all"
          style={{
            backgroundColor: "var(--bg-tertiary)",
            color: "var(--text-secondary)",
            borderColor: "var(--border-color)",
          }}
        >
          Remove photo
        </button>
        <p className="text-xs m-0" style={{ color: "var(--text-tertiary)" }}>
          HEIC is the photo format iPhones save by default, and most
          browsers cannot open it. The file is decoded here in the browser
          at its full original size; nothing is uploaded.
          {imageCount > 1
            ? " When a file holds several images, the first one is converted."
            : ""}
        </p>
      </div>
    </div>
  );
}
