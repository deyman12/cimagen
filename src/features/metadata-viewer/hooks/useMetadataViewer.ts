import { useMemo, useRef, useState, type DragEvent } from "react";
import useImageFileInput from "../../../shared/hooks/useImageFileInput.js";
import {
  METADATA_METHOD_OPTIONS,
  METADATA_IMAGE_ACCEPT_ATTRIBUTE,
  buildBasicMetadataItems,
  buildExportMetadata,
  buildMetadataTreeText,
  buildPreviewBadges,
  downloadCleanImage,
  downloadMetadataJson,
  downloadMetadataText,
} from "../lib/index.js";
import type { MetadataMethodName } from "../lib/index.js";
import useClipboardCopy from "../../../shared/hooks/useClipboardCopy.js";
import useMetadataExtraction from "./useMetadataExtraction.js";

export type MetadataViewerViewModel = ReturnType<typeof useMetadataViewer>;
export type MetadataPreviewCardProps = MetadataViewerViewModel["previewCard"];
export type MetadataResultCardProps = MetadataViewerViewModel["resultCard"];
export type MetadataLocationCardProps =
  MetadataViewerViewModel["locationCard"];
export type MetadataSettingsCardProps =
  MetadataViewerViewModel["settingsCard"];
export type MetadataExportCardProps = MetadataViewerViewModel["exportCard"];

export default function useMetadataViewer() {
  const [actionError, setActionError] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imageFilename, setImageFilename] = useState("");
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  // NOTE: METADATA_METHOD_OPTIONS is statically non-empty; `!` keeps the
  // original first-option default under noUncheckedIndexedAccess.
  const [method, setMethod] = useState<MetadataMethodName>(
    METADATA_METHOD_OPTIONS[0]!.value,
  );
  const cleanInFlightRef = useRef(false);

  const extraction = useMetadataExtraction({ file: imageFile, method });
  const copy = useClipboardCopy({ onError: setActionError, resetMs: 1800 });

  const hasImage = Boolean(imageFile);
  const error = fileError || actionError || extraction.error;

  const basicDetails = useMemo(
    () => buildBasicMetadataItems(imageFile),
    [imageFile],
  );
  const previewBadges = useMemo(
    () =>
      buildPreviewBadges({
        metadataResult: extraction.result,
        methodOption: extraction.methodOption,
      }),
    [extraction.methodOption, extraction.result],
  );
  const exportMetadata = useMemo(
    () =>
      buildExportMetadata({
        metadataResult: extraction.result,
        methodOption: extraction.methodOption,
      }),
    [extraction.methodOption, extraction.result],
  );

  // Folded onto the shared picker, but this tool keeps its own two decisions and
  // says so through props rather than a hand-written copy: the predicate is the
  // MIME prefix, not `isValidImage`, because EXIF has to reach TIFF/HEIC/AVIF that
  // the allow-list rejects, and `|| null` stays because an empty data URL must
  // clear the preview rather than paint an empty one.
  const fileInput = useImageFileInput({
      acceptPaste: true,
    onError: setFileError,
    validate: (file) => file.type.startsWith("image/"),
    onFileAccepted: (file) => {
      setActionError(null);
      setImageFile(file);
      setImageFilename(file.name);
      setImageSrc(null);
      setIsDragging(false);
    },
    onImage: (_file, src) => setImageSrc(src || null),
  });

  const handleMethodChange = (nextMethod: MetadataMethodName): void => {
    setActionError(null);
    setFileError(null);
    setMethod(nextMethod);
  };

  const handleRemoveImage = (): void => {
    setActionError(null);
    setFileError(null);
    setImageFile(null);
    setImageFilename("");
    setImageSrc(null);

    fileInput.clearInput();
  };

  const handleCopyJson = (): Promise<boolean> => {
    setActionError(null);
    return copy.copyText(
      "export-json",
      JSON.stringify(extraction.result?.data || {}, null, 2),
    );
  };

  const handleCopyText = (): Promise<boolean> => {
    setActionError(null);
    return copy.copyText("export-text", buildMetadataTreeText(extraction.rows));
  };

  const handleCopyValue = (
    nodeId: string,
    value: string,
  ): Promise<boolean> => {
    setActionError(null);
    return copy.copyText(`row:${nodeId}`, value);
  };

  const handleDownloadJson = (): void => {
    if (!extraction.result?.data) {
      return;
    }

    setActionError(null);

    try {
      downloadMetadataJson(extraction.result.data, imageFilename);
    } catch {
      setActionError("Failed to download metadata JSON. Please try again.");
    }
  };

  const handleDownloadText = (): void => {
    if (!extraction.rows.length) {
      return;
    }

    setActionError(null);

    try {
      downloadMetadataText(extraction.rows, imageFilename);
    } catch {
      setActionError("Failed to download parsed metadata. Please try again.");
    }
  };

  const handleDownloadClean = async (): Promise<void> => {
    // `downloadCleanImage` awaits decode + canvas re-encode, so a second click
    // during that window starts a second full-resolution pipeline. Measured on
    // a 111 KB photo: the first download landed after 203 ms and three rapid
    // clicks produced three identical `clean_before.jpg` files, because the
    // button is only gated on `hasImage`. A ref flips synchronously, inside
    // the first handler.
    if (!imageFile || cleanInFlightRef.current) {
      return;
    }

    setActionError(null);
    cleanInFlightRef.current = true;

    try {
      await downloadCleanImage(imageFile, imageFilename);
    } catch {
      setActionError("Failed to remove metadata. Please try again.");
    } finally {
      cleanInFlightRef.current = false;
    }
  };

  const handleOpenInGoogleMaps = (): void => {
    if (!extraction.result?.gps) {
      return;
    }

    const { latitude, longitude } = extraction.result.gps;
    window.open(
      `https://www.google.com/maps?q=${latitude},${longitude}`,
      "_blank",
      "noopener,noreferrer",
    );
  };

  return {
    error,
    exportCard: {
      copiedKey: copy.copiedKey,
      exportMetadata,
      hasImage,
      hasMetadata: extraction.hasMetadata,
      onCopyJson: handleCopyJson,
      onCopyText: handleCopyText,
      onDownloadClean: handleDownloadClean,
      onDownloadJson: handleDownloadJson,
      onDownloadText: handleDownloadText,
    },
    locationCard: {
      gps: extraction.result?.gps || null,
      onOpenInGoogleMaps: handleOpenInGoogleMaps,
    },
    previewCard: {
      badges: previewBadges,
      basicDetails,
      fileInputRef: fileInput.inputRef,
      hasImage,
      imageFilename,
      imageSrc,
      inputAccept: METADATA_IMAGE_ACCEPT_ATTRIBUTE,
      isDragging,
      isExtracting: extraction.isExtracting,
      methodLabel: extraction.methodOption.label,
      onDragLeave: (event: DragEvent) => {
        event.preventDefault();
        setIsDragging(false);
      },
      onDragOver: (event: DragEvent) => {
        event.preventDefault();
        setIsDragging(true);
      },
      onDrop: (event: DragEvent) => {
        event.preventDefault();
        setIsDragging(false);
        fileInput.selectFile(event.dataTransfer.files?.[0] || null);
      },
      onFileSelect: fileInput.selectFile,
      onImageInputChange: fileInput.onInputChange,
      onOpenImagePicker: fileInput.open,
      onRemoveImage: handleRemoveImage,
    },
    resultCard: {
      copiedKey: copy.copiedKey,
      fieldCount: extraction.result?.fieldCount || 0,
      hasImage,
      hasMetadata: extraction.hasMetadata,
      hasCamera: extraction.result?.hasCamera || false,
      hasGPS: extraction.result?.hasGPS || false,
      isExtracting: extraction.isExtracting,
      methodLabel: extraction.methodOption.label,
      onCopyValue: handleCopyValue,
      rows: extraction.rows,
    },
    settingsCard: {
      isExtracting: extraction.isExtracting,
      method,
      methodOption: extraction.methodOption,
      methodOptions: METADATA_METHOD_OPTIONS,
      onMethodChange: handleMethodChange,
    },
  };
}
