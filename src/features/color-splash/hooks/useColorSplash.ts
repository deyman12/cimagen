import { useCallback, useEffect, useRef, useState } from "react";
import { useBeforeUnload } from "../../../shared/hooks/useBeforeUnload.js";
import {
  downloadCanvas,
  stripExtension,
} from "../../../shared/lib/exportImage.js";
import {
  loadImageElement,
  type RenderTicket,
} from "../../../shared/lib/canvasUtils.js";
import useExportSingleFlight from "../../../shared/hooks/useExportSingleFlight.js";
import useImageFileInput from "../../../shared/hooks/useImageFileInput.js";
import useResettableSettings from "../../../shared/hooks/useResettableSettings.js";
import usePerFormatExportFlag from "../../../shared/hooks/usePerFormatExportFlag.js";
import type { ImageFormat } from "../../../shared/lib/exportTypes.js";
import { getImageAcceptAttribute } from "../../../shared/lib/fileValidation.js";
import {
  DEFAULT_COLOR_SPLASH_SETTINGS,
  renderColorSplash,
  sampleImageColor,
} from "../lib/colorSplash.js";

export type ColorSplashViewModel = ReturnType<typeof useColorSplash>;
export type ColorSplashPreviewCardProps = ColorSplashViewModel["previewCard"];
export type ColorSplashSettingsCardProps =
  ColorSplashViewModel["settingsCard"];
export type ColorSplashExportCardProps = ColorSplashViewModel["exportCard"];

/** The preview never paints wider than this; the export always can. */
const PREVIEW_MAX_WIDTH = 1280;

export default function useColorSplash() {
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
  } = useResettableSettings(DEFAULT_COLOR_SPLASH_SETTINGS);
  const { targetColor, hueTolerance, saturationFloor } = settings;
  const [isRendering, setIsRendering] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { exportingFormats, beginExport, endExport } = usePerFormatExportFlag();

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const exportCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const flight = useExportSingleFlight();

  useBeforeUnload(isDirty);

  const fileInput = useImageFileInput({
    acceptPaste: true,
    onError: setError,
    onFileAccepted: (file) => setFileName(file.name),
    onImage: (_file, src) => {
      setImageSrc(src);
      setImageSize(null);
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

  const renderPreview = useCallback(
    async (ticket: RenderTicket) => {
      if (!previewCanvasRef.current || !imageSrc) {
        if (ticket.active) setIsRendering(false);
        return;
      }
      setError(null);
      try {
        const image = await loadImageElement(imageSrc);
        if (!ticket.active) return;
        renderColorSplash(
          previewCanvasRef.current,
          image,
          settings,
          PREVIEW_MAX_WIDTH,
        );
      } catch (renderError) {
        console.error(renderError);
        setError(
          (renderError instanceof Error ? renderError.message : undefined) ||
            "Failed to render the preview.",
        );
      } finally {
        if (ticket.active) setIsRendering(false);
      }
    },
    [imageSrc, settings],
  );

  useEffect(() => {
    if (!imageSrc) {
      setIsRendering(false);
      return undefined;
    }
    setIsRendering(true);
    const ticket: RenderTicket = { active: true };
    const timer = setTimeout(() => {
      void renderPreview(ticket);
    }, 60);
    return () => {
      ticket.active = false;
      clearTimeout(timer);
    };
  }, [imageSrc, renderPreview]);

  useEffect(() => {
    if (imageSrc) setIsDirty(true);
  }, [imageSrc, targetColor, hueTolerance, saturationFloor]);

  const removeImage = (): void => {
    setImageSrc(null);
    setFileName("");
    setImageSize(null);
    setError(null);
    fileInput.clearInput();
  };

  /** Click-to-sample: a click on the preview sets the target colour. */
  const handleSampleAt = (fractionX: number, fractionY: number): void => {
    if (!imageSrc) return;
    void loadImageElement(imageSrc)
      .then((image) => {
        updateSetting("targetColor", sampleImageColor(image, fractionX, fractionY));
      })
      .catch(() => undefined);
  };

  const baseName = stripExtension(fileName) || "image";

  const handleExport = async (format: ImageFormat): Promise<void> => {
    const exportCanvas = exportCanvasRef.current;
    if (!imageSrc || exportingFormats[format] || !exportCanvas) return;
    if (!flight.tryBegin(format)) return;
    beginExport(format);
    setError(null);
    try {
      const image = await loadImageElement(imageSrc);
      renderColorSplash(exportCanvas, image, settings);
      await downloadCanvas(
        exportCanvas,
        `${baseName}_color-splash`,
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
      disabled: !imageSrc || isRendering,
      exportMetadata: [
        ["Image", imageSize ? `${imageSize.width} × ${imageSize.height}` : "-"],
        ["Target", targetColor.toUpperCase()],
        ["Tolerance", `±${hueTolerance}°`],
        ["Saturation floor", `${saturationFloor}%`],
      ] as Array<[string, string]>,
      exportingFormats,
      onExport: handleExport,
    },
    hiddenExportCanvasRef: exportCanvasRef,
    pageState: { error },
    previewCard: {
      fileInputRef: fileInput.inputRef,
      fileName,
      hasImage: Boolean(imageSrc),
      inputAccept: getImageAcceptAttribute(),
      isRendering,
      onDropFile: fileInput.selectFile,
      onImageInputChange: fileInput.onInputChange,
      onOpenImagePicker: fileInput.open,
      onRemoveImage: removeImage,
      onSampleAt: handleSampleAt,
      previewCanvasRef,
    },
    settingsCard: {
      canResetSettings: settingsDirty,
      hueTolerance,
      saturationFloor,
      targetColor,
      onHueToleranceChange: (value: number) =>
        updateSetting("hueTolerance", value),
      onResetSettings: resetSettings,
      onSaturationFloorChange: (value: number) =>
        updateSetting("saturationFloor", value),
      onTargetColorChange: (value: string) =>
        updateSetting("targetColor", value),
    },
  };
}
