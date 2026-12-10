import { useEffect, useRef, useState } from "react";
import { useBeforeUnload } from "../../../shared/hooks/useBeforeUnload.js";
import useClipboardCopy from "../../../shared/hooks/useClipboardCopy.js";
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
  SAMPLE_SIZE_OPTIONS,
  formatHsl,
  formatRgb,
  renderSwatchStrip,
  rgbToHex,
  sampleArea,
  type SampledColor,
} from "../lib/colorPicker.js";

export type ColorPickerViewModel = ReturnType<typeof useColorPicker>;
export type ColorPickerPreviewCardProps = ColorPickerViewModel["previewCard"];
export type ColorPickerResultCardProps = ColorPickerViewModel["resultCard"];
export type ColorPickerSettingsCardProps = ColorPickerViewModel["settingsCard"];
export type ColorPickerExportCardProps = ColorPickerViewModel["exportCard"];

/** How many samples the history strip keeps; older picks fall off the end. */
const HISTORY_LIMIT = 24;

export default function useColorPicker() {
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [fileName, setFileName] = useState("");
  const [imageSize, setImageSize] = useState<{
    width: number;
    height: number;
  } | null>(null);
  const [currentColor, setCurrentColor] = useState<SampledColor | null>(null);
  const [history, setHistory] = useState<SampledColor[]>([]);
  const [sampleSizeId, setSampleSizeId] = useState("1");
  const [isExporting, setIsExporting] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const imageDataRef = useRef<ImageData | null>(null);
  const flight = useExportSingleFlight();
  const colorCopy = useClipboardCopy({ onError: setError });

  useBeforeUnload(isDirty);

  const fileInput = useImageFileInput({
    acceptPaste: true,
    onError: setError,
    onFileAccepted: (file) => setFileName(file.name),
    onImage: (_file, src) => setImageSrc(src),
  });

  useEffect(() => {
    if (!imageSrc) {
      imageDataRef.current = null;
      setImageSize(null);
      setCurrentColor(null);
      setHistory([]);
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
        imageDataRef.current = context.getImageData(
          0,
          0,
          canvas.width,
          canvas.height,
        );
        setImageSize({ width: canvas.width, height: canvas.height });
        setCurrentColor(null);
        setHistory([]);
        setIsDirty(true);
      } catch (loadError) {
        console.error(loadError);
        if (!superseded) {
          setError("That image could not be read for sampling.");
        }
      }
    })();

    return () => {
      superseded = true;
    };
  }, [imageSrc]);

  const sampleSize =
    SAMPLE_SIZE_OPTIONS.find((option) => option.id === sampleSizeId) ||
    SAMPLE_SIZE_OPTIONS[0]!;

  const sampleAt = (x: number, y: number, commit: boolean): void => {
    const imageData = imageDataRef.current;
    if (!imageData) return;
    const clampedX = Math.max(0, Math.min(imageData.width - 1, x));
    const clampedY = Math.max(0, Math.min(imageData.height - 1, y));
    const color = sampleArea(imageData, clampedX, clampedY, sampleSize.radius);
    const sampled: SampledColor = {
      ...color,
      hex: rgbToHex(color),
      x: clampedX,
      y: clampedY,
    };
    setCurrentColor(sampled);
    if (commit) {
      setHistory((current) => {
        const last = current[current.length - 1];
        if (last && last.hex === sampled.hex && last.x === sampled.x && last.y === sampled.y) {
          return current;
        }
        return [...current, sampled].slice(-HISTORY_LIMIT);
      });
    }
  };

  const removeImage = (): void => {
    setImageSrc(null);
    setFileName("");
    setError(null);
    fileInput.clearInput();
  };

  const handleExport = async (): Promise<void> => {
    if (history.length === 0 || isExporting) return;
    if (!flight.tryBegin()) return;
    setIsExporting(true);
    setError(null);
    try {
      const canvas = renderSwatchStrip(history);
      await downloadCanvas(
        canvas,
        `${stripExtension(fileName) || "image"}_colors`,
        "png",
      );
      setIsDirty(false);
    } catch (exportError) {
      console.error(exportError);
      setError(
        (exportError instanceof Error ? exportError.message : undefined) ||
          "Failed to export the palette strip.",
      );
    } finally {
      flight.end();
      setIsExporting(false);
    }
  };

  return {
    exportCard: {
      disabled: history.length === 0 || isExporting,
      exportMetadata: [
        ["File", fileName || "-"],
        ["Samples", history.length > 0 ? String(history.length) : "-"],
        ["Current", currentColor?.hex || "-"],
        [
          "Image size",
          imageSize ? `${imageSize.width} × ${imageSize.height}` : "-",
        ],
      ] as Array<[string, string]>,
      isExporting,
      onExport: handleExport,
    },
    pageState: { error },
    previewCard: {
      currentColor,
      fileInputRef: fileInput.inputRef,
      fileName,
      hasImage: imageSrc !== null,
      imageSize,
      imageSrc,
      inputAccept: getImageAcceptAttribute(),
      onDropFile: fileInput.selectFile,
      onImageInputChange: fileInput.onInputChange,
      onOpenImagePicker: fileInput.open,
      onSampleAt: sampleAt,
    },
    resultCard: {
      copiedKey: colorCopy.copiedKey,
      currentColor,
      onCopyHex: () => {
        if (currentColor) void colorCopy.copyText("hex", currentColor.hex);
      },
      onCopyHsl: () => {
        if (currentColor) void colorCopy.copyText("hsl", formatHsl(currentColor));
      },
      onCopyRgb: () => {
        if (currentColor) void colorCopy.copyText("rgb", formatRgb(currentColor));
      },
    },
    settingsCard: {
      fileName,
      hasImage: imageSrc !== null,
      history,
      onClearHistory: () => setHistory([]),
      onRemoveImage: removeImage,
      onSampleSizeChange: setSampleSizeId,
      onSelectHistory: (index: number) => {
        const picked = history[index];
        if (picked) setCurrentColor(picked);
      },
      sampleSizeId,
      sampleSizes: SAMPLE_SIZE_OPTIONS,
    },
  };
}
