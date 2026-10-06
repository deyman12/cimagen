import { DROPZONE_TITLE, uploadFormatsHint } from "../../../shared/lib/fileValidation.js";
import CreatorUploadDropzone from "../../../shared/ui/CreatorUploadDropzone.tsx";

export default function ResizerEmptyState({
  isDragging,
  onDragLeave,
  onDragOver,
  onDrop,
  onOpenPicker,
}: {
  isDragging: boolean;
  onDragLeave: () => void;
  onDragOver: (event: React.DragEvent<HTMLDivElement>) => void;
  onDrop: (event: React.DragEvent<HTMLDivElement>) => void;
  onOpenPicker: () => void;
}) {
  return (
    <CreatorUploadDropzone
      description={uploadFormatsHint()}
      isDragging={isDragging}
      onDragLeave={onDragLeave}
      onDragOver={onDragOver}
      onDrop={onDrop}
      onOpenImagePicker={onOpenPicker}
      title={DROPZONE_TITLE}
    />
  );
}
