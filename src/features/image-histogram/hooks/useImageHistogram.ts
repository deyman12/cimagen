import { useEffect, useState } from "react";
import { useBeforeUnload } from "../../../shared/hooks/useBeforeUnload.js";
import useExportSingleFlight from "../../../shared/hooks/useExportSingleFlight.js";
import useImageFileInput from "../../../shared/hooks/useImageFileInput.js";
import {
  loadImageElement,
  sourceToCanvas,
} from "../../../shared/lib/canvasUtils.js";
import {
  downloadCanvas,
  stripExtension,
} from "../../../shared/lib/exportImage.js";
import { getImageAcceptAttribute } from "../../../shared/lib/fileValidation.js";
import {
  computeHistogram,
  renderHistogramChart,
  type HistogramChannel,
  type HistogramData,
} from "../lib/imageHistogram.js";

export type ImageHistogramViewModel = ReturnType<typeof useImageHistogram>;
export type HistogramPreviewCardProps = ImageHistogramViewModel["previewCard"];
export type HistogramChartCardProps = ImageHistogramViewModel["chartCard"];
export type HistogramSettingsCardProps =
  ImageHistogramViewModel["settingsCard"];
export type HistogramExportCardProps = ImageHistogramViewModel["exportCard"];

const ALL_VISIBLE: Record<HistogramChannel, boolean> = {
  red: true,
  green: true,
  blue: true,
  luminance: true,
};

export default function useImageHistogram() {
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [fileName, setFileName] = useState("");
  const [imageSize, setImageSize] = useState<{
    width: number;
    height: number;
  } | null>(null);
  const [histogram, setHistogram] = useState<HistogramData | null>(null);
  const [visibleChannels, setVisibleChannels] =
    useState<Record<HistogramChannel, boolean>>(ALL_VISIBLE);
  const [isExporting, setIsExporting] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const flight = useExportSingleFlight();

  useBeforeUnload(isDirty);

  const fileInput = useImageFileInput({
    acceptPaste: true,
    onError: setError,
    onFileAccepted: (file) => setFileName(file.name),
    onImage: (_file, src) => setImageSrc(src),
  });

  useEffect(() => {
    if (!imageSrc) {
      setHistogram(null);
      setImageSize(null);
      return;
    }

    let superseded = false;
    setError(null);
    (async () => {
      try {
        const image = await loadImageElement(imageSrc);
        const canvas = await sourceToCanvas(image);
        if (superseded) return;
        const context = canvas.getContext("2d", {
          willReadFrequently: true,
        });
        if (!context) throw new Error("Unable to acquire 2D canvas context.");
        const imageData = context.getImageData(
          0,
          0,
          canvas.width,
          canvas.height,
        );
        setHistogram(computeHistogram(imageData));
        setImageSize({ width: canvas.width, height: canvas.height });
        setIsDirty(true);
      } catch (loadError) {
        console.error(loadError);
        if (!superseded) {
          setError("That image could not be read for its histogram.");
        }
      }
    })();

    return () => {
      superseded = true;
    };
  }, [imageSrc]);

  const toggleChannel = (channel: HistogramChannel, visible: boolean): void => {
    setVisibleChannels((current) => ({ ...current, [channel]: visible }));
  };

  const removeImage = (): void => {
    setImageSrc(null);
    setFileName("");
    setError(null);
    fileInput.clearInput();
  };

  const handleExport = async (): Promise<void> => {
    if (!histogram || isExporting) return;
    if (!flight.tryBegin()) return;
    setIsExporting(true);
    setError(null);
    try {
      const canvas = renderHistogramChart(histogram, visibleChannels);
      await downloadCanvas(
        canvas,
        `${stripExtension(fileName) || "image"}_histogram`,
        "png",
      );
      setIsDirty(false);
    } catch (exportError) {
      console.error(exportError);
      setError(
        (exportError instanceof Error ? exportError.message : undefined) ||
          "Failed to export the histogram chart.",
      );
    } finally {
      flight.end();
      setIsExporting(false);
    }
  };

  return {
    chartCard: {
      histogram,
      visibleChannels,
    },
    exportCard: {
      disabled: !histogram || isExporting,
      exportMetadata: [
        ["File", fileName || "-"],
        [
          "Image size",
          imageSize ? `${imageSize.width} × ${imageSize.height}` : "-",
        ],
        [
          "Mean luminance",
          histogram ? histogram.stats.luminance.mean.toFixed(2) : "-",
        ],
        [
          "Pixels",
          histogram ? histogram.totalPixels.toLocaleString() : "-",
        ],
      ] as Array<[string, string]>,
      isExporting,
      onExport: handleExport,
    },
    pageState: { error },
    previewCard: {
      fileInputRef: fileInput.inputRef,
      fileName,
      hasImage: imageSrc !== null,
      imageSrc,
      inputAccept: getImageAcceptAttribute(),
      onDropFile: fileInput.selectFile,
      onImageInputChange: fileInput.onInputChange,
      onOpenImagePicker: fileInput.open,
    },
    settingsCard: {
      fileName,
      hasImage: imageSrc !== null,
      onRemoveImage: removeImage,
      onToggleChannel: toggleChannel,
      visibleChannels,
    },
  };
}
