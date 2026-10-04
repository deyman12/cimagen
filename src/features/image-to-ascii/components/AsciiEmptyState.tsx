import { ImageIcon, Upload } from "lucide-react";
import type { AsciiPreviewCardProps } from "../hooks/useImageToAscii.js";
import { DROPZONE_CLICK_HINT } from "../../../shared/lib/fileValidation.js";

type AsciiEmptyStateProps = Pick<
  AsciiPreviewCardProps,
  "isDragging" | "onDrop" | "onOpenImagePicker" | "onDragOver" | "onDragLeave"
>;

export default function AsciiEmptyState({
  isDragging,
  onDrop,
  onOpenImagePicker,
  onDragOver,
  onDragLeave,
}: AsciiEmptyStateProps) {
  return (
    <div
      onClick={onOpenImagePicker}
      onDrop={onDrop}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      className="relative flex flex-col items-center justify-center gap-3 p-8 min-h-[520px] rounded-xl border-2 border-dashed cursor-pointer transition-all"
      style={{
        borderColor: isDragging
          ? "var(--color-primary-500)"
          : "var(--border-color)",
        backgroundColor: isDragging
          ? "rgba(92, 124, 250, 0.05)"
          : "var(--bg-tertiary)",
      }}
    >
      <div
        className="w-12 h-12 rounded-full flex items-center justify-center"
        style={{ backgroundColor: "var(--bg-secondary)" }}
      >
        {isDragging ? (
          <Upload size={22} style={{ color: "var(--text-tertiary)" }} />
        ) : (
          <ImageIcon size={22} style={{ color: "var(--text-tertiary)" }} />
        )}
      </div>
      <div className="text-center">
        <p
          className="text-sm font-medium m-0"
          style={{ color: "var(--text-secondary)" }}
        >
          Upload an image to see ASCII preview
        </p>
        <p
          className="text-xs mt-1 m-0"
          style={{ color: "var(--text-tertiary)" }}
        >
          {DROPZONE_CLICK_HINT}
        </p>
      </div>
    </div>
  );
}
