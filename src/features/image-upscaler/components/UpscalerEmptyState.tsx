import { Upload } from "lucide-react";
import type { DragEvent } from "react";
import CreatorUploadDropzone from "../../../shared/ui/CreatorUploadDropzone.tsx";

export interface UpscalerEmptyStateProps {
  isDragging: boolean;
  onDragLeave: (event: DragEvent<HTMLDivElement>) => void;
  onDragOver: (event: DragEvent<HTMLDivElement>) => void;
  onDrop: (event: DragEvent<HTMLDivElement>) => void;
  onOpenImagePicker: () => void;
}

export default function UpscalerEmptyState({
  isDragging,
  onDragLeave,
  onDragOver,
  onDrop,
  onOpenImagePicker,
}: UpscalerEmptyStateProps) {
  return (
    <CreatorUploadDropzone
      isDragging={isDragging}
      dragIcon={Upload}
      idleIcon={Upload}
      onDragLeave={onDragLeave}
      onDragOver={onDragOver}
      onDrop={onDrop}
      onOpenImagePicker={onOpenImagePicker}
      title="Click to upload or drag and drop"
      description="PNG, JPG, WEBP supported (max 20MB)"
    />
  );
}
