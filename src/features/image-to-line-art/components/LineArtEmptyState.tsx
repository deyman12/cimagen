import { ImageIcon, Upload } from "lucide-react";
import type { DragEvent } from "react";
import CreatorUploadDropzone from "../../../shared/ui/CreatorUploadDropzone.tsx";

export default function LineArtEmptyState({
  isDragging,
  onDrop,
  onOpenImagePicker,
  onDragOver,
  onDragLeave,
}: {
  isDragging: boolean;
  onDrop: (event: DragEvent<HTMLDivElement>) => void;
  onOpenImagePicker: () => void;
  onDragOver: (event: DragEvent<HTMLDivElement>) => void;
  onDragLeave: (event: DragEvent<HTMLDivElement>) => void;
}) {
  return (
    <CreatorUploadDropzone
      isDragging={isDragging}
      dragIcon={Upload}
      idleIcon={ImageIcon}
      onDragLeave={onDragLeave}
      onDragOver={onDragOver}
      onDrop={onDrop}
      onOpenImagePicker={onOpenImagePicker}
      title="Click to upload or drag and drop"
      description="PNG, JPG, WEBP supported (max 20MB)"
    />
  );
}
