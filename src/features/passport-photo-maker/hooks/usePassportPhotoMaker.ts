import { useEffect, useMemo, useRef, useState } from "react";
import { useBeforeUnload } from "../../../shared/hooks/useBeforeUnload.js";
import {
  downloadCanvas,
  stripExtension,
} from "../../../shared/lib/exportImage.js";
import {
  drawCanvasSurface,
  loadImageElement,
  resampleToSize,
} from "../../../shared/lib/canvasUtils.js";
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
  DEFAULT_PASSPORT_SETTINGS,
  PASSPORT_BACKGROUNDS,
  PASSPORT_SIZES,
  cropImageToAspect,
  cropRectForAspect,
  getPassportBackground,
  getPassportSize,
  passportPixels,
  planPrintSheet,
  renderPrintSheet,
  type CropRect,
} from "../lib/passportPhoto.js";

export type PassportPhotoMakerViewModel = ReturnType<
  typeof usePassportPhotoMaker
>;
export type PassportPreviewCardProps =
  PassportPhotoMakerViewModel["previewCard"];
export type PassportSettingsCardProps =
  PassportPhotoMakerViewModel["settingsCard"];
export type PassportExportCardProps =
  PassportPhotoMakerViewModel["exportCard"];

// The background run uses the background remover's own default tier and
// model — the balanced DeepLab entry — resolved from its registry, so the
// two tools can never drift onto different models.
const PASSPORT_MODEL = getModelsForTier(getDefaultTier())[0];

export default function usePassportPhotoMaker() {
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [fileName, setFileName] = useState("");
  const [imageSize, setImageSize] = useState<{
    width: number;
    height: number;
  } | null>(null);
  const {
    settings,
    updateSetting,
    resetSettings,
    isDirty: settingsDirty,
  } = useResettableSettings(DEFAULT_PASSPORT_SETTINGS);
  const { sizeId, backgroundId, positionX, positionY } = settings;
  const [result, setResult] = useState<BackgroundRemovalPreview | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isExportingSheet, setIsExportingSheet] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { exportingFormats, beginExport, endExport } = usePerFormatExportFlag();

  const resultCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const resultRef = useRef<BackgroundRemovalPreview | null>(null);
  const flight = useExportSingleFlight();

  useBeforeUnload(isDirty);

  const fileInput = useImageFileInput({
    acceptPaste: true,
    onError: setError,
    onFileAccepted: (file) => setFileName(file.name),
    onImage: (_file, src) => {
      setImageSrc(src);
      setImageSize(null);
      setResult(null);
      resultRef.current = null;
      if (src) {
        void loadImageElement(src)
          .then((image) =>
            setImageSize({
              width: image.naturalWidth,
              height: image.naturalHeight,
            }),
          )
          .catch(() => setImageSize(null));
      }
    },
  });

  const size = getPassportSize(sizeId);
  const background = getPassportBackground(backgroundId);
  const outputPixels = useMemo(() => passportPixels(size), [size]);
  const sheetPlan = useMemo(
    () => planPrintSheet(outputPixels.width, outputPixels.height),
    [outputPixels],
  );

  const cropRect: CropRect | null = useMemo(
    () =>
      imageSize
        ? cropRectForAspect(
            imageSize.width,
            imageSize.height,
            size.widthCm,
            size.heightCm,
            positionX / 100,
            positionY / 100,
          )
        : null,
    [imageSize, size, positionX, positionY],
  );

  useEffect(() => {
    if (!imageSrc || !PASSPORT_MODEL) {
      setResult(null);
      resultRef.current = null;
      setIsProcessing(false);
      return undefined;
    }
    setIsProcessing(true);
    let active = true;
    const timer = setTimeout(async () => {
      setError(null);
      try {
        const image = await loadImageElement(imageSrc);
        const cropped = cropImageToAspect(
          image,
          size,
          positionX / 100,
          positionY / 100,
        );
        const preview = await removeBackground(cropped, {
          ...DEFAULT_BACKGROUND_REMOVAL_SETTINGS,
          modelId: PASSPORT_MODEL.id,
          backgroundMode: "color",
          backgroundColor: background.value,
        });
        if (!active) return;
        resultRef.current = preview;
        setResult(preview);
        drawCanvasSurface(resultCanvasRef.current, preview.canvas);
      } catch (processingError) {
        console.error(processingError);
        if (active) {
          setError(
            (processingError as Error).message ||
              "Failed to replace the background.",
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
  }, [imageSrc, size, background, positionX, positionY]);

  useEffect(() => {
    if (imageSrc) setIsDirty(true);
  }, [imageSrc, sizeId, backgroundId, positionX, positionY]);

  const removeImage = (): void => {
    setImageSrc(null);
    setFileName("");
    setImageSize(null);
    setResult(null);
    resultRef.current = null;
    setError(null);
    fileInput.clearInput();
  };

  const baseName = stripExtension(fileName) || "photo";

  /** The finished photo at the preset's exact print size. */
  const finalPhoto = (): HTMLCanvasElement | null => {
    const preview = resultRef.current;
    if (!preview) return null;
    return resampleToSize(
      preview.canvas,
      outputPixels.width,
      outputPixels.height,
    );
  };

  const handleExport = async (format: ImageFormat): Promise<void> => {
    if (!resultRef.current || exportingFormats[format]) return;
    if (!flight.tryBegin(format)) return;
    beginExport(format);
    setError(null);
    try {
      const photo = finalPhoto();
      if (!photo) return;
      await downloadCanvas(
        photo,
        `${baseName}_pasfoto_${size.id}`,
        format,
        format === "webp" ? 0.9 : 0.92,
      );
      setIsDirty(false);
    } catch (exportError) {
      console.error(exportError);
      setError(
        (exportError instanceof Error ? exportError.message : undefined) ||
          `Failed to export ${format.toUpperCase()} photo.`,
      );
    } finally {
      flight.end(format);
      endExport(format);
    }
  };

  const handleExportSheet = async (): Promise<void> => {
    if (!resultRef.current || isExportingSheet) return;
    if (!flight.tryBegin("sheet")) return;
    setIsExportingSheet(true);
    setError(null);
    try {
      const photo = finalPhoto();
      if (!photo) return;
      const sheet = renderPrintSheet(photo);
      await downloadCanvas(
        sheet,
        `${baseName}_pasfoto_${size.id}_sheet-4r`,
        "png",
      );
      setIsDirty(false);
    } catch (exportError) {
      console.error(exportError);
      setError(
        (exportError instanceof Error ? exportError.message : undefined) ||
          "Failed to export the print sheet.",
      );
    } finally {
      flight.end("sheet");
      setIsExportingSheet(false);
    }
  };

  return {
    exportCard: {
      disabled: !result || isProcessing,
      exportMetadata: [
        ["Size", size.label],
        ["Output", `${outputPixels.width} × ${outputPixels.height}px`],
        ["Background", background.label],
        ["Sheet", `${sheetPlan.copies} copies on 4R`],
      ] as Array<[string, string]>,
      exportingFormats,
      isExportingSheet,
      onExport: handleExport,
      onExportSheet: handleExportSheet,
    },
    pageState: { error },
    previewCard: {
      cropRect,
      fileInputRef: fileInput.inputRef,
      fileName,
      hasImage: Boolean(imageSrc),
      imageSize,
      imageSrc,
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
      backgroundId,
      backgrounds: PASSPORT_BACKGROUNDS,
      canResetSettings: settingsDirty,
      outputLabel: `${outputPixels.width} × ${outputPixels.height}px at 300 DPI`,
      positionX,
      positionY,
      sizeId,
      sizes: PASSPORT_SIZES,
      onBackgroundChange: (value: string) => updateSetting("backgroundId", value),
      onPositionXChange: (value: number) => updateSetting("positionX", value),
      onPositionYChange: (value: number) => updateSetting("positionY", value),
      onResetSettings: resetSettings,
      onSizeChange: (value: string) => updateSetting("sizeId", value),
    },
  };
}
