import { Upload } from "lucide-react";
import type React from "react";
import CreatorUploadDropzone from "../../../shared/ui/CreatorUploadDropzone.tsx";

export type BackgroundRemoverEmptyStateProps = {
  isDragging: boolean;
  onDragLeave: (event: React.DragEvent<HTMLDivElement>) => void;
  onDragOver: (event: React.DragEvent<HTMLDivElement>) => void;
  onDrop: (event: React.DragEvent<HTMLDivElement>) => void;
  onOpenImagePicker: () => void;
};

export default function BackgroundRemoverEmptyState({
  isDragging,
  onDragLeave,
  onDragOver,
  onDrop,
  onOpenImagePicker,
}: BackgroundRemoverEmptyStateProps) {
  return (
    <CreatorUploadDropzone
      isDragging={isDragging}
      desktopMinHeightClass="sm:min-h-[620px]"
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
