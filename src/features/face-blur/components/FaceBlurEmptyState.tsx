import { Upload } from "lucide-react";
import CreatorUploadDropzone from "../../../shared/ui/CreatorUploadDropzone.tsx";

export interface FaceBlurEmptyStateProps {
  isDragging: boolean;
  onDragLeave: () => void;
  onDragOver: (event: React.DragEvent<HTMLDivElement>) => void;
  onDrop: (event: React.DragEvent<HTMLDivElement>) => void;
  onOpenImagePicker: () => void;
}

export default function FaceBlurEmptyState({
  isDragging,
  onDragLeave,
  onDragOver,
  onDrop,
  onOpenImagePicker,
}: FaceBlurEmptyStateProps) {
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
