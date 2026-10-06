import { DROPZONE_TITLE, uploadFormatsHint } from "../../../shared/lib/fileValidation.js";
import CreatorUploadDropzone from "../../../shared/ui/CreatorUploadDropzone.tsx";

type AdjustEmptyStateProps = {
  isDragging: boolean;
  onDragLeave: () => void;
  onDragOver: (event: React.DragEvent<HTMLDivElement>) => void;
  onDrop: (event: React.DragEvent<HTMLDivElement>) => void;
  onOpenImagePicker: () => void;
};

export default function AdjustEmptyState({
  isDragging,
  onDragLeave,
  onDragOver,
  onDrop,
  onOpenImagePicker,
}: AdjustEmptyStateProps) {
  return (
    <CreatorUploadDropzone
      description={uploadFormatsHint()}
      isDragging={isDragging}
      onDragLeave={onDragLeave}
      onDragOver={onDragOver}
      onDrop={onDrop}
      onOpenImagePicker={onOpenImagePicker}
      title={DROPZONE_TITLE}
    />
  );
}
