import { useMemo, useRef, useState, type ReactNode } from "react";
import { sourceToCanvas } from "../../../shared/lib/canvasUtils.js";
import { downloadBlob, exportCanvasToBlob } from "../../../shared/lib/exportImage.js";
import {
  imageExportFormatsInOrder,
  type ImageFormat,
} from "../../../shared/lib/exportTypes.js";
import useExportSingleFlight from "../../../shared/hooks/useExportSingleFlight.js";
import useImageFileInput from "../../../shared/hooks/useImageFileInput.js";
import usePerFormatExportFlag from "../../../shared/hooks/usePerFormatExportFlag.js";
import useResettableSettings from "../../../shared/hooks/useResettableSettings.js";
import {
  COMPRESSOR_IMAGE_ACCEPT_ATTRIBUTE,
  isCompressorImageFile,
} from "../lib/compressorFormats.js";
import {
  compressToTarget,
  extensionForType,
  labelForType,
  SearchCancelledError,
  type SearchProgress,
} from "../lib/compressSearch.js";

export type CompressorSettings = {
  targetKB: number;
};

const DEFAULT_COMPRESSOR_SETTINGS: CompressorSettings = {
  targetKB: 200,
};

/** JPG first: this is the order the three buttons have always shown. */
const COMPRESSOR_EXPORT_FORMATS = imageExportFormatsInOrder([
  "jpg",
  "webp",
  "png",
]);

function getBaseFilename(filename: string): string {
  return filename.replace(/\.[^/.]+$/, "") || "compressed-image";
}

function kilobytes(bytes: number): string {
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export type LastOutput = {
  bytes: number;
  encodedType: string;
  quality: number | null;
  scale: number;
  reachedTarget: boolean;
};

export type ImageCompressorViewModel = ReturnType<typeof useImageCompressor>;
export type CompressorPreviewCardProps = ImageCompressorViewModel["previewCard"];
export type CompressorSettingsCardProps =
  ImageCompressorViewModel["settingsCard"];
export type CompressorExportCardProps = ImageCompressorViewModel["exportCard"];

export default function useImageCompressor() {
  const { exportingFormats, beginExport, endExport } = usePerFormatExportFlag();
  const [fileError, setFileError] = useState<string | null>(null);
  const [imageFilename, setImageFilename] = useState("");
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [originalBytes, setOriginalBytes] = useState<number | null>(null);
  const [sourceCanvas, setSourceCanvas] = useState<HTMLCanvasElement | null>(null);
  const [job, setJob] = useState<SearchProgress | null>(null);
  const [lastOutput, setLastOutput] = useState<LastOutput | null>(null);
  const { settings, updateSetting, resetSettings, isDirty } =
    useResettableSettings<CompressorSettings>(DEFAULT_COMPRESSOR_SETTINGS);
  const flight = useExportSingleFlight();
  // A newer export (or a remove) bumps the id; an older search checks it before
  // reporting progress or downloading, so the last click owns the surface.
  const jobId = useRef(0);

  const hasImage = Boolean(imageSrc);
  const hasCanvas = Boolean(sourceCanvas);
  const isCompressing =
    job !== null || Object.values(exportingFormats).some((flag) => flag === true);
  const error = fileError;

  const fileInput = useImageFileInput({
    acceptPaste: true,
    validate: isCompressorImageFile,
    onError: setFileError,
    onFileAccepted: (file) => {
      jobId.current += 1;
      setJob(null);
      setLastOutput(null);
      setSourceCanvas(null);
      setImageFilename(file.name);
      setOriginalBytes(file.size);
    },
    onImage: (_file, src) => {
      setImageSrc(src || null);
      if (src) {
        sourceToCanvas(src)
          .then((canvas) => {
            setSourceCanvas(canvas);
          })
          .catch((err) =>
            setFileError(
              err instanceof Error
                ? err.message
                : "Unable to read the image. Please try another file.",
            ),
          );
      }
    },
  });

  const removeImage = (): void => {
    jobId.current += 1;
    setFileError(null);
    setImageFilename("");
    setImageSrc(null);
    setOriginalBytes(null);
    setSourceCanvas(null);
    setJob(null);
    setLastOutput(null);

    fileInput.clearInput();
  };

  const handleExport = (format: string): void => {
    const canvas = sourceCanvas;
    if (!canvas) {
      return;
    }

    // The first encode arrives from an async callback, so `exportingFormats`
    // cannot reject a second click in the same task; the flight ref can.
    if (!flight.tryBegin(format)) return;

    beginExport(format);
    const claim = ++jobId.current;

    void (async () => {
      try {
        const outcome = await compressToTarget(
          canvas,
          format as ImageFormat,
          settings.targetKB * 1024,
          {
            encode: exportCanvasToBlob,
            onProgress: (progress) => {
              if (jobId.current === claim) setJob(progress);
            },
            shouldCancel: () => jobId.current !== claim,
          },
        );
        if (jobId.current !== claim) return;

        downloadBlob(
          outcome.blob,
          `compressed-${getBaseFilename(imageFilename)}.${extensionForType(outcome.blob.type)}`,
        );
        setLastOutput({
          bytes: outcome.blob.size,
          encodedType: outcome.encodedType,
          quality: outcome.quality,
          scale: outcome.scale,
          reachedTarget: outcome.reachedTarget,
        });
        if (outcome.encoderFallback) {
          setFileError(
            `This browser cannot encode ${format.toUpperCase()}; the file was written as ${labelForType(outcome.encodedType)} instead.`,
          );
        } else if (!outcome.reachedTarget) {
          setFileError(
            `Nothing fit within ${settings.targetKB} KB; the smallest encode was ${kilobytes(outcome.blob.size)}.`,
          );
        }
      } catch (err) {
        if (jobId.current !== claim || err instanceof SearchCancelledError) return;
        setFileError(
          err instanceof Error ? err.message : "Compression failed. Please try again.",
        );
      } finally {
        flight.end(format);
        endExport(format);
        if (jobId.current === claim) setJob(null);
      }
    })();
  };

  const exportMetadata = useMemo<Array<[string, ReactNode]>>(() => {
    return [
      [
        "Status",
        !hasImage
          ? "Waiting"
          : isCompressing
            ? "Compressing"
            : hasCanvas
              ? "Ready"
              : "Pending",
      ],
      ["Target", `${settings.targetKB} KB`],
      [
        "Last output",
        lastOutput
          ? `${kilobytes(lastOutput.bytes)} ${labelForType(lastOutput.encodedType)}`
          : "-",
      ],
      [
        "Source",
        sourceCanvas
          ? `${sourceCanvas.width} x ${sourceCanvas.height}`
          : "-",
      ],
    ];
  }, [hasCanvas, hasImage, isCompressing, lastOutput, settings.targetKB, sourceCanvas]);

  return {
    error,
    exportCard: {
      disabled: !hasCanvas,
      exportFormats: COMPRESSOR_EXPORT_FORMATS,
      exportMetadata,
      exportingFormats,
      hasCanvas,
      hasImage,
      isCompressing,
      job,
      lastOutput,
      onExport: handleExport,
      targetKB: settings.targetKB,
    },
    previewCard: {
      fileInputRef: fileInput.inputRef,
      hasImage,
      imageFilename,
      imageSrc,
      inputAccept: COMPRESSOR_IMAGE_ACCEPT_ATTRIBUTE,
      isCompressing,
      onFileSelect: fileInput.selectFile,
      onImageInputChange: fileInput.onInputChange,
      onOpenImagePicker: fileInput.open,
      onRemoveImage: removeImage,
      originalBytes,
      sourceCanvas,
    },
    settingsCard: {
      canResetSettings: isDirty,
      settings,
      onResetSettings: resetSettings,
      onUpdateSetting: updateSetting,
    },
  };
}
