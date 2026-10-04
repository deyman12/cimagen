import { ImageIcon, Upload } from "lucide-react";
import {
  DROPZONE_TITLE,
  uploadFormatsHint,
} from "../../../shared/lib/fileValidation.js";
import type { MetadataPreviewCardProps } from "../hooks/useMetadataViewer.js";

/**
 * Wider than `ACCEPTED_IMAGE_FORMATS` on purpose: this tool reads EXIF from
 * TIFF/HEIC/AVIF, which the shared image allow-list rejects. The predicate that
 * accepts them is `useMetadataViewer.ts`'s own MIME-prefix `validate`.
 */
const METADATA_IMAGE_FORMATS = [
  "JPG",
  "PNG",
  "WebP",
  "GIF",
  "TIFF",
  "HEIC",
  "AVIF",
];

type MetadataPreviewEmptyStateProps = Pick<
  MetadataPreviewCardProps,
  "isDragging" | "onDragLeave" | "onDragOver" | "onDrop" | "onOpenImagePicker"
>;

export default function MetadataPreviewEmptyState({
  isDragging,
  onDragLeave,
  onDragOver,
  onDrop,
  onOpenImagePicker,
}: MetadataPreviewEmptyStateProps) {
  return (
    <div
      onClick={onOpenImagePicker}
      onDrop={onDrop}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      className="relative flex flex-col items-center justify-center gap-3 p-8 min-h-[320px] rounded-xl border-2 border-dashed cursor-pointer transition-all"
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
          {DROPZONE_TITLE}
        </p>
        <p
          className="text-xs mt-1 m-0"
          style={{ color: "var(--text-tertiary)" }}
        >
          {uploadFormatsHint(METADATA_IMAGE_FORMATS)}
        </p>
      </div>
    </div>
  );
}
