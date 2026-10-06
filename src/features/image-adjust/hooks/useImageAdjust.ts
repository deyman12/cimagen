import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { resampleToSize, sourceToCanvas } from "../../../shared/lib/canvasUtils.js";
import { downloadCanvas } from "../../../shared/lib/exportImage.js";
import { IMAGE_EXPORT_FORMATS, type ImageFormat } from "../../../shared/lib/exportTypes.js";
import { getImageAcceptAttribute } from "../../../shared/lib/fileValidation.js";
import useExportSingleFlight from "../../../shared/hooks/useExportSingleFlight.js";
import useImageFileInput from "../../../shared/hooks/useImageFileInput.js";
import usePerFormatExportFlag from "../../../shared/hooks/usePerFormatExportFlag.js";
import useResettableSettings from "../../../shared/hooks/useResettableSettings.js";
import {
  applyToneChain,
  buildToneChain,
  isNeutralChain,
  type ToneSettings,
} from "../lib/tonePass.js";

export type AdjustSettings = ToneSettings;

const DEFAULT_ADJUST_SETTINGS: AdjustSettings = {
  temperature: 0,
  brightness: 100,
  contrast: 100,
  saturation: 100,
  hue: 0,
};

/** A download name needs something to hang the extension on. */
const FALLBACK_EXPORT_NAME = "adjusted-image";

/**
 * One clamped tone pass over a 12 MP image measured ~430 ms here, so the render
 * runs on a settled value rather than on every `input` event of a drag. 150 ms is
 * the settle the live-preview renders already use.
 */
const RENDER_DEBOUNCE_MS = 150;

/** The preview is the toned image scaled down, never a second tone pass. */
const PREVIEW_MAX_SIDE = 1600;

function describeTone(settings: AdjustSettings): string {
  const parts: string[] = [];
  if (settings.temperature !== 0) {
    parts.push(
      `${settings.temperature > 0 ? "Warm" : "Cool"} ${settings.temperature > 0 ? "+" : ""}${settings.temperature}`,
    );
  }
  if (settings.brightness !== 100) parts.push(`Brightness ${settings.brightness} %`);
  if (settings.contrast !== 100) parts.push(`Contrast ${settings.contrast} %`);
  if (settings.saturation !== 100) {
    parts.push(`Saturation ${settings.saturation} %`);
  }
  if (settings.hue !== 0) parts.push(`Hue ${settings.hue} deg`);
  return parts.length ? parts.join(", ") : "Neutral";
}

export type ImageAdjustViewModel = ReturnType<typeof useImageAdjust>;
export type AdjustPreviewCardProps = ImageAdjustViewModel["previewCard"];
export type AdjustSettingsCardProps = ImageAdjustViewModel["settingsCard"];
export type AdjustExportCardProps = ImageAdjustViewModel["exportCard"];

export default function useImageAdjust() {
  const { exportingFormats, beginExport, endExport } = usePerFormatExportFlag();
  const [fileError, setFileError] = useState<string | null>(null);
  const [imageFilename, setImageFilename] = useState("");
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [sourceCanvas, setSourceCanvas] = useState<HTMLCanvasElement | null>(null);
  const [adjustedCanvas, setAdjustedCanvas] =
    useState<HTMLCanvasElement | null>(null);
  const [isAdjusting, setIsAdjusting] = useState(false);
  const { settings, updateSetting, resetSettings, isDirty } =
    useResettableSettings<AdjustSettings>(DEFAULT_ADJUST_SETTINGS);
  const flight = useExportSingleFlight();
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const chain = useMemo(() => buildToneChain(settings), [settings]);
  const neutral = useMemo(() => isNeutralChain(chain), [chain]);

  const hasImage = Boolean(imageSrc);
  const hasCanvas = Boolean(sourceCanvas);
  const isExporting = Object.values(exportingFormats).some(
    (flag) => flag === true,
  );
  const error = fileError;

  const fileInput = useImageFileInput({
    acceptPaste: true,
    onError: setFileError,
    onFileAccepted: (file) => {
      setAdjustedCanvas(null);
      setIsAdjusting(false);
      setImageFilename(file.name);
    },
    onImage: (_file, src) => {
      setImageSrc(src || null);
      if (src) {
        sourceToCanvas(src)
          .then(setSourceCanvas)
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
    setFileError(null);
    setImageFilename("");
    setImageSrc(null);
    setSourceCanvas(null);
    setAdjustedCanvas(null);
    setIsAdjusting(false);

    fileInput.clearInput();
  };

  useEffect(() => {
    const source = sourceCanvas;
    // No source means no picture on the page at all, and the two places that
    // clear the source — remove and re-pick — clear the result in the same act.
    if (!source) {
      return undefined;
    }

    const paintPreview = (output: HTMLCanvasElement): void => {
      const target = previewCanvasRef.current;
      if (!target) return;
      const preview =
        output.width <= PREVIEW_MAX_SIDE && output.height <= PREVIEW_MAX_SIDE
          ? output
          : resampleToSize(
              output,
              (PREVIEW_MAX_SIDE / Math.max(output.width, output.height)) *
                output.width,
              (PREVIEW_MAX_SIDE / Math.max(output.width, output.height)) *
                output.height,
            );
      target.width = preview.width;
      target.height = preview.height;
      const context = target.getContext("2d");
      if (context) {
        context.drawImage(preview, 0, 0);
      }
    };

    // Every slider at its default is the identity, so the untouched image is the
    // result: no pass, and no second copy of a 12 MP canvas.
    if (neutral) {
      setAdjustedCanvas(source);
      setIsAdjusting(false);
      paintPreview(source);
      return undefined;
    }

    setIsAdjusting(true);
    const timer = setTimeout(() => {
      const output = applyToneChain(source, chain);
      setAdjustedCanvas(output);
      setIsAdjusting(false);
      paintPreview(output);
    }, RENDER_DEBOUNCE_MS);

    // A newer value replaces this pass before it runs; nothing stale is painted.
    return () => clearTimeout(timer);
  }, [chain, neutral, sourceCanvas]);

  const handleExport = (format: string): void => {
    const canvas = adjustedCanvas;
    if (!canvas || isAdjusting) {
      return;
    }

    // The encode resolves in a callback, so `exportingFormats` cannot reject a
    // second click in the same task; the flight ref can.
    if (!flight.tryBegin(format)) return;

    beginExport(format);
    void (async () => {
      try {
        await downloadCanvas(
          canvas,
          imageFilename || FALLBACK_EXPORT_NAME,
          format as ImageFormat,
        );
      } catch (err) {
        setFileError(
          err instanceof Error ? err.message : "Export failed. Please try again.",
        );
      } finally {
        flight.end(format);
        endExport(format);
      }
    })();
  };

  const exportMetadata = useMemo<Array<[string, ReactNode]>>(
    () => [
      [
        "Status",
        !hasImage
          ? "Waiting"
          : isAdjusting || isExporting
            ? "Adjusting"
            : hasCanvas
              ? "Ready"
              : "Pending",
      ],
      ["Tone", describeTone(settings)],
      [
        "Output",
        adjustedCanvas
          ? `${adjustedCanvas.width} x ${adjustedCanvas.height}`
          : "-",
      ],
    ],
    [
      adjustedCanvas,
      hasCanvas,
      hasImage,
      isAdjusting,
      isExporting,
      settings,
    ],
  );

  return {
    error,
    exportCard: {
      disabled: !hasCanvas || isAdjusting,
      exportFormats: IMAGE_EXPORT_FORMATS,
      exportMetadata,
      exportingFormats,
      hasCanvas,
      hasImage,
      isAdjusting,
      onExport: handleExport,
    },
    previewCard: {
      fileInputRef: fileInput.inputRef,
      hasImage,
      imageFilename,
      inputAccept: getImageAcceptAttribute(),
      isAdjusting,
      onFileSelect: fileInput.selectFile,
      onImageInputChange: fileInput.onInputChange,
      onOpenImagePicker: fileInput.open,
      onRemoveImage: removeImage,
      previewCanvasRef,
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
