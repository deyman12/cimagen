import { useEffect, useRef, useState } from "react";
import { useBeforeUnload } from "../../../shared/hooks/useBeforeUnload.js";
import {
  createCanvas,
  drawCanvasSurface,
  loadImageElement,
} from "../../../shared/lib/canvasUtils.js";
import {
  downloadCanvas,
  stripExtension,
} from "../../../shared/lib/exportImage.js";
import useExportSingleFlight from "../../../shared/hooks/useExportSingleFlight.js";
import useImageFileInput from "../../../shared/hooks/useImageFileInput.js";
import useResettableSettings from "../../../shared/hooks/useResettableSettings.js";
import usePerFormatExportFlag from "../../../shared/hooks/usePerFormatExportFlag.js";
import type { ImageFormat } from "../../../shared/lib/exportTypes.js";
import { getImageAcceptAttribute } from "../../../shared/lib/fileValidation.js";
import {
  DEFAULT_BACKGROUND_REMOVAL_SETTINGS,
  getDefaultTier,
  getModelsForTier,
  removeBackground,
  type BackgroundRemovalPreview,
} from "../../background-remover/index.js";
import {
  DEFAULT_BACKGROUND_BLUR_SETTINGS,
  renderBackgroundBlur,
} from "../lib/backgroundBlur.js";

export type BackgroundBlurViewModel = ReturnType<typeof useBackgroundBlur>;
export type BackgroundBlurPreviewCardProps =
  BackgroundBlurViewModel["previewCard"];
export type BackgroundBlurSettingsCardProps =
  BackgroundBlurViewModel["settingsCard"];
export type BackgroundBlurExportCardProps =
  BackgroundBlurViewModel["exportCard"];

// The subject cut-out uses the background remover's own default tier and
// model — the balanced DeepLab entry — resolved from its registry, so
// the two tools can never drift onto different models.
const BLUR_MODEL = getModelsForTier(getDefaultTier())[0];

export default function useBackgroundBlur() {
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [fileName, setFileName] = useState("");
  const {
    settings,
    updateSetting,
    resetSettings,
    isDirty: settingsDirty,
  } = useResettableSettings(DEFAULT_BACKGROUND_BLUR_SETTINGS);
  const { blurStrength, dim } = settings;
  const [result, setResult] = useState<BackgroundRemovalPreview | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { exportingFormats, beginExport, endExport } = usePerFormatExportFlag();

  const resultCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const resultRef = useRef<BackgroundRemovalPreview | null>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const flight = useExportSingleFlight();

  useBeforeUnload(isDirty);

  const fileInput = useImageFileInput({
    acceptPaste: true,
    onError: setError,
    onFileAccepted: (file) => setFileName(file.name),
    onImage: (_file, src) => {
      setImageSrc(src);
      setResult(null);
      resultRef.current = null;
    },
  });

  // Segmentation runs once per image; the blur composite below re-runs
  // locally whenever a slider moves, so tuning the effect never pays for
  // a second model run.
  useEffect(() => {
    if (!imageSrc || !BLUR_MODEL) {
      setResult(null);
      resultRef.current = null;
      imageRef.current = null;
      setIsProcessing(false);
      return undefined;
    }
    setIsProcessing(true);
    let active = true;
    const timer = setTimeout(async () => {
      setError(null);
      try {
        const image = await loadImageElement(imageSrc);
        imageRef.current = image;
        const preview = await removeBackground(image, {
          ...DEFAULT_BACKGROUND_REMOVAL_SETTINGS,
          modelId: BLUR_MODEL.id,
          backgroundMode: "transparent",
        });
        if (!active) return;
        resultRef.current = preview;
        setResult(preview);
      } catch (processingError) {
        console.error(processingError);
        if (active) {
          setError(
            (processingError as Error).message ||
              "Failed to segment the subject.",
          );
        }
      } finally {
        if (active) setIsProcessing(false);
      }
    }, 180);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [imageSrc]);

  useEffect(() => {
    const preview = result;
    const canvas = resultCanvasRef.current;
    const image = imageRef.current;
    if (!preview || !canvas || !image) return;
    try {
      const original = createCanvas(image.naturalWidth, image.naturalHeight);
      original.getContext("2d")?.drawImage(image, 0, 0);
      const composed = createCanvas(image.naturalWidth, image.naturalHeight);
      renderBackgroundBlur(composed, original, preview.canvas, settings);
      drawCanvasSurface(canvas, composed);
    } catch (composeError) {
      console.error(composeError);
      setError(
        (composeError as Error).message || "Failed to compose the preview.",
      );
    }
  }, [result, settings]);

  useEffect(() => {
    if (imageSrc) setIsDirty(true);
  }, [imageSrc, blurStrength, dim]);

  const removeImage = (): void => {
    setImageSrc(null);
    setFileName("");
    setResult(null);
    resultRef.current = null;
    imageRef.current = null;
    setError(null);
    fileInput.clearInput();
  };

  const baseName = stripExtension(fileName) || "photo";

  const handleExport = async (format: ImageFormat): Promise<void> => {
    const preview = resultRef.current;
    if (!preview || exportingFormats[format]) return;
    if (!flight.tryBegin(format)) return;
    beginExport(format);
    setError(null);
    try {
      const image = imageRef.current;
      if (!image) return;
      const original = createCanvas(image.naturalWidth, image.naturalHeight);
      original.getContext("2d")?.drawImage(image, 0, 0);
      const composed = createCanvas(image.naturalWidth, image.naturalHeight);
      renderBackgroundBlur(composed, original, preview.canvas, settings);
      await downloadCanvas(
        composed,
        `${baseName}_background-blur`,
        format,
        format === "webp" ? 0.9 : 0.92,
      );
      setIsDirty(false);
    } catch (exportError) {
      console.error(exportError);
      setError(
        (exportError instanceof Error ? exportError.message : undefined) ||
          `Failed to export ${format.toUpperCase()} image.`,
      );
    } finally {
      flight.end(format);
      endExport(format);
    }
  };

  return {
    exportCard: {
      disabled: !result || isProcessing,
      exportMetadata: [
        [
          "Output",
          imageRef.current
            ? `${imageRef.current.naturalWidth} × ${imageRef.current.naturalHeight}px`
            : "-",
        ],
        ["Blur", `${blurStrength}%`],
        ["Dim", `${dim}%`],
        ["Model", result?.model ?? "-"],
      ] as Array<[string, string]>,
      exportingFormats,
      onExport: handleExport,
    },
    pageState: { error },
    previewCard: {
      fileInputRef: fileInput.inputRef,
      fileName,
      hasImage: Boolean(imageSrc),
      inputAccept: getImageAcceptAttribute(),
      isProcessing,
      modelLabel: result?.model || null,
      onDropFile: fileInput.selectFile,
      onImageInputChange: fileInput.onInputChange,
      onOpenImagePicker: fileInput.open,
      onRemoveImage: removeImage,
      resultCanvasRef,
    },
    settingsCard: {
      blurStrength,
      canResetSettings: settingsDirty,
      dim,
      onBlurStrengthChange: (value: number) =>
        updateSetting("blurStrength", value),
      onDimChange: (value: number) => updateSetting("dim", value),
      onResetSettings: resetSettings,
    },
  };
}
