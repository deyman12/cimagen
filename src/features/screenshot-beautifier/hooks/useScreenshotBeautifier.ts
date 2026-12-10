import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useBeforeUnload } from "../../../shared/hooks/useBeforeUnload.js";
import { downloadCanvas } from "../../../shared/lib/exportImage.js";
import {
  loadImageElement,
  type RenderTicket,
} from "../../../shared/lib/canvasUtils.js";
import useExportSingleFlight from "../../../shared/hooks/useExportSingleFlight.js";
import useImageFileInput from "../../../shared/hooks/useImageFileInput.js";
import usePerFormatExportFlag from "../../../shared/hooks/usePerFormatExportFlag.js";
import type { ImageFormat } from "../../../shared/lib/exportTypes.js";
import { getImageAcceptAttribute } from "../../../shared/lib/fileValidation.js";
import {
  BACKDROP_GRADIENTS,
  beautifiedSize,
  getBackdropGradient,
  renderScreenshot,
  type BackdropMode,
  type BeautifyOptions,
} from "../lib/screenshotRenderer.js";

export type ScreenshotBeautifierViewModel = ReturnType<
  typeof useScreenshotBeautifier
>;
export type ScreenshotPreviewCardProps =
  ScreenshotBeautifierViewModel["previewCard"];
export type ScreenshotSettingsCardProps =
  ScreenshotBeautifierViewModel["settingsCard"];
export type ScreenshotExportCardProps =
  ScreenshotBeautifierViewModel["exportCard"];

/** The preview never paints wider than this; the export always can. */
const PREVIEW_MAX_WIDTH = 1280;

export default function useScreenshotBeautifier() {
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [fileName, setFileName] = useState("");
  const [imageSize, setImageSize] = useState<{
    width: number;
    height: number;
  } | null>(null);
  const [backdropMode, setBackdropMode] = useState<BackdropMode>("gradient");
  const [backdropColor, setBackdropColor] = useState("#4c6ef5");
  const [gradientId, setGradientId] = useState("indigo");
  const [padding, setPadding] = useState(80);
  const [radius, setRadius] = useState(20);
  const [shadow, setShadow] = useState(40);
  const [exportScale, setExportScale] = useState(1);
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

  const baseOptions = useMemo(
    () => ({
      backdropMode,
      backdropColor,
      gradientId,
      padding,
      radius,
      shadow,
    }),
    [backdropMode, backdropColor, gradientId, padding, radius, shadow],
  );

  const outputSize = useMemo(
    () =>
      imageSize
        ? beautifiedSize(imageSize.width, imageSize.height, {
            padding,
            scale: exportScale,
          })
        : null,
    [imageSize, padding, exportScale],
  );

  const renderPreview = useCallback(
    async (ticket: RenderTicket) => {
      if (!previewCanvasRef.current || !imageSrc || !imageSize) {
        if (ticket.active) setIsRendering(false);
        return;
      }
      setError(null);
      try {
        if (!ticket.active) return;
        const fullWidth = beautifiedSize(imageSize.width, imageSize.height, {
          padding,
          scale: 1,
        }).width;
        const previewScale = Math.min(1, PREVIEW_MAX_WIDTH / fullWidth);
        await renderScreenshot(previewCanvasRef.current, imageSrc, {
          ...baseOptions,
          scale: previewScale,
        });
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
    [imageSrc, imageSize, baseOptions, padding],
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
  }, [imageSrc, baseOptions, exportScale]);

  const removeImage = (): void => {
    setImageSrc(null);
    setFileName("");
    setImageSize(null);
    setError(null);
    fileInput.clearInput();
  };

  const handleExport = async (format: ImageFormat): Promise<void> => {
    const exportCanvas = exportCanvasRef.current;
    if (!imageSrc || exportingFormats[format] || !exportCanvas) return;
    if (!flight.tryBegin(format)) return;
    beginExport(format);
    setError(null);
    try {
      const options: BeautifyOptions = { ...baseOptions, scale: exportScale };
      await renderScreenshot(exportCanvas, imageSrc, options);
      await downloadCanvas(
        exportCanvas,
        "beautified-screenshot",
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
        [
          "Output",
          outputSize ? `${outputSize.width} × ${outputSize.height}` : "-",
        ],
        [
          "Backdrop",
          backdropMode === "gradient"
            ? getBackdropGradient(gradientId).label
            : "Solid",
        ],
        ["Scale", `${exportScale}x`],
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
      previewCanvasRef,
    },
    settingsCard: {
      backdropColor,
      backdropMode,
      exportScale,
      gradientId,
      gradients: BACKDROP_GRADIENTS,
      hasImage: Boolean(imageSrc),
      padding,
      radius,
      shadow,
      onBackdropColorChange: setBackdropColor,
      onBackdropModeChange: setBackdropMode,
      onExportScaleChange: setExportScale,
      onGradientChange: setGradientId,
      onPaddingChange: setPadding,
      onRadiusChange: setRadius,
      onRemoveImage: removeImage,
      onShadowChange: setShadow,
    },
  };
}
