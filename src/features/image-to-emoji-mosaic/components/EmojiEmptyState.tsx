import { ImageIcon, Upload } from "lucide-react";
import CreatorUploadDropzone from "../../../shared/ui/CreatorUploadDropzone.tsx";
import { DROPZONE_TITLE, uploadFormatsHint } from "../../../shared/lib/fileValidation.js";

export default function EmojiEmptyState({
  isDragging,
  onDrop,
  onOpenImagePicker,
  onDragOver,
  onDragLeave,
}: {
  isDragging: boolean;
  onDrop: (event: React.DragEvent<HTMLDivElement>) => void;
  onOpenImagePicker: () => void;
  onDragOver: (event: React.DragEvent<HTMLDivElement>) => void;
  onDragLeave: (event: React.DragEvent<HTMLDivElement>) => void;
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
      title={DROPZONE_TITLE}
      description={uploadFormatsHint()}
    />
  );
}
