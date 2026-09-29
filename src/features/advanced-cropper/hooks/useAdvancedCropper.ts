import { openFilePicker } from "../../../shared/lib/filePicker.js";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ChangeEvent, RefObject } from "react";
import { downloadCanvas } from "../../../shared/lib/exportImage.js";
import type { ImageFormat } from "../../../shared/lib/exportTypes.js";
import useExportSingleFlight from "../../../shared/hooks/useExportSingleFlight.js";
import {
  getImageAcceptAttribute,
  isValidImage,
  isValidSize,
} from "../../../shared/lib/fileValidation.js";
import {
  CROP_ASPECT_PRESETS,
  CROP_SHAPE_OPTIONS,
  DEFAULT_CROP_SETTINGS,
  EXPORT_FORMATS,
  PREVIEW_MAX_HEIGHT,
  PREVIEW_MAX_WIDTH,
  drawCanvasSurface,
  renderCropPreview,
  exportCroppedImage,
} from "../lib/index.js";
import { clamp, isNearlyEqual } from "../lib/cropMath.js";
import type {
  BooleanCropSettingKey,
  CropSettings,
} from "../lib/cropConstants.js";
import type { CropPreviewResult } from "../lib/cropRenderer.js";
import useCropInteractions from "./useCropInteractions.js";
import type { CropInteractionHandlers } from "./useCropInteractions.js";
import useCropZoom from "./useCropZoom.js";

function getTimestamp(): number {
  return Math.floor(Date.now() / 1000);
}

export type AdvancedCropperViewModel = ReturnType<typeof useAdvancedCropper>;
export type ImagePreviewCardProps = AdvancedCropperViewModel["previewCard"];
export type CropTypeCardProps = AdvancedCropperViewModel["cropTypeCard"];
export type CropSettingsCardProps = AdvancedCropperViewModel["settingsCard"];
export type ExportCardProps = AdvancedCropperViewModel["exportCard"];

export default function useAdvancedCropper() {
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [imageFilename, setImageFilename] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const flight = useExportSingleFlight();
  const [previewInfo, setPreviewInfo] = useState<CropPreviewResult | null>(
    null,
  );
  const [settings, setSettings] = useState<CropSettings>(
    DEFAULT_CROP_SETTINGS,
  );
  const [previewWidth, setPreviewWidth] = useState<number>(PREVIEW_MAX_WIDTH);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewFrameRef = useRef<HTMLDivElement | null>(null);

  const selectedAspect = useMemo(
    () =>
      CROP_ASPECT_PRESETS.find((preset) => preset.key === settings.aspectKey) ||
      // NOTE: the square preset (index 1) always exists; `!` preserves the
      // original unguarded assumption under noUncheckedIndexedAccess.
      CROP_ASPECT_PRESETS[1]!,
    [settings.aspectKey],
  );

  const { setZoom, adjustZoom } = useCropZoom(setSettings);

  useEffect(() => {
    const node = previewFrameRef.current;
    if (!node) {
      return undefined;
    }

    const updateWidth = () => {
      const nextWidth = Math.min(
        PREVIEW_MAX_WIDTH,
        Math.max(320, Math.floor(node.clientWidth)),
      );
      setPreviewWidth((current) =>
        current === nextWidth ? current : nextWidth,
      );
    };

    updateWidth();

    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver(updateWidth);
      observer.observe(node);
      return () => observer.disconnect();
    }

    window.addEventListener("resize", updateWidth);
    return () => window.removeEventListener("resize", updateWidth);
  }, []);

  useEffect(() => {
    if (!imageSrc) {
      setPreviewInfo(null);
      setIsProcessing(false);
      return undefined;
    }

    let active = true;

    const render = async () => {
      setIsProcessing(true);
      setError(null);

      try {
        const preview = await renderCropPreview(imageSrc, {
          previewWidth,
          previewHeight: PREVIEW_MAX_HEIGHT,
          aspectRatio: selectedAspect.ratio,
          shape: settings.shape,
          zoom: settings.zoom,
          rotation: settings.rotation,
          offsetX: settings.offsetX,
          offsetY: settings.offsetY,
          flipX: settings.flipX,
          flipY: settings.flipY,
          polygonSides: settings.polygonSides,
          showGrid: settings.showGrid,
          showSafeArea: settings.showSafeArea,
          transparentBackground: settings.transparentBackground,
          backgroundColor: settings.backgroundColor,
          previewBackgroundColor: "#f8fafc",
        });

        if (!active) return;
        drawCanvasSurface(previewCanvasRef.current, preview.canvas);
        setPreviewInfo(preview);

        if (
          !isNearlyEqual(preview.appliedOffsets.offsetX, settings.offsetX) ||
          !isNearlyEqual(preview.appliedOffsets.offsetY, settings.offsetY)
        ) {
          setSettings((current) => {
            if (
              isNearlyEqual(current.offsetX, preview.appliedOffsets.offsetX) &&
              isNearlyEqual(current.offsetY, preview.appliedOffsets.offsetY)
            ) {
              return current;
            }

            return {
              ...current,
              offsetX: preview.appliedOffsets.offsetX,
              offsetY: preview.appliedOffsets.offsetY,
            };
          });
        }
      } catch (renderError) {
        console.error(renderError);
        if (active) {
          setError(
            renderError instanceof Error && renderError.message
              ? renderError.message
              : "Failed to render crop preview.",
          );
        }
      } finally {
        if (active) {
          setIsProcessing(false);
        }
      }
    };

    render();

    return () => {
      active = false;
    };
  }, [imageSrc, previewWidth, selectedAspect.ratio, settings]);

  const updateSetting = <K extends keyof CropSettings>(
    key: K,
    value: CropSettings[K],
  ): void => {
    if (key === "zoom") {
      // NOTE: key is narrowed to "zoom" above, but `value` keeps the generic
      // type; the cast is provably sound (CropSettings["zoom"] is number).
      setZoom(value as CropSettings["zoom"]);
      return;
    }

    setSettings(
      (current) => ({ ...current, [key]: value }) as CropSettings,
    );
  };

  const toggleSetting = <K extends BooleanCropSettingKey>(key: K): void => {
    setSettings(
      (current) => ({ ...current, [key]: !current[key] }) as CropSettings,
    );
  };

  const updateOffsets = (offsetXDelta: number, offsetYDelta: number): void => {
    setSettings((current) => ({
      ...current,
      offsetX: clamp(
        current.offsetX + offsetXDelta,
        -(previewInfo?.offsetLimits?.offsetX ?? Infinity),
        previewInfo?.offsetLimits?.offsetX ?? Infinity,
      ),
      offsetY: clamp(
        current.offsetY + offsetYDelta,
        -(previewInfo?.offsetLimits?.offsetY ?? Infinity),
        previewInfo?.offsetLimits?.offsetY ?? Infinity,
      ),
    }));
  };

  const interactionHandlers = useCropInteractions({
    previewCanvasRef,
    previewInfo,
    adjustZoom,
    updateOffsets,
  });

  const handleFileSelect = (file: File | null): void => {
    if (!file) return;

    if (!isValidImage(file)) {
      setError("Please select a valid image file (PNG, JPG, or WEBP).");
      return;
    }

    if (!isValidSize(file, 20)) {
      setError("Image is too large. Please use an image under 20MB.");
      return;
    }

    setError(null);
    setImageFilename(file.name);

    const reader = new FileReader();
    reader.onload = (event) => {
      const result = event.target?.result;
      // NOTE: readAsDataURL yields a string (or null on empty); original used
      // `event.target?.result || null`, which for a real data URL is identical.
      setImageSrc(typeof result === "string" ? result || null : null);
    };
    reader.onerror = () => {
      setError("Failed to read the file. Please try again.");
    };
    reader.readAsDataURL(file);
  };

  const handleFileInputChange = (
    event: ChangeEvent<HTMLInputElement>,
  ): void => {
    handleFileSelect(event.target.files?.[0] || null);
    event.target.value = "";
  };

  const removeImage = (): void => {
    setImageSrc(null);
    setImageFilename("");
    setPreviewInfo(null);
    setError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const centerImage = (): void => {
    setSettings((current) => ({ ...current, offsetX: 0, offsetY: 0 }));
  };

  const resetTransforms = (): void => {
    setSettings((current) => ({
      ...current,
      zoom: 1,
      rotation: 0,
      offsetX: 0,
      offsetY: 0,
      flipX: false,
      flipY: false,
    }));
  };

  const handleExport = async (format: ImageFormat): Promise<void> => {
    if (!imageSrc || isExporting) return;
    // `isExporting` is state; a second click in the same task still reads false
    // and would start a second full-resolution crop (B13).
    if (!flight.tryBegin()) return;

    setIsExporting(true);
    setError(null);

    try {
      const canvas = await exportCroppedImage(imageSrc, {
        aspectRatio: selectedAspect.ratio,
        shape: settings.shape,
        zoom: settings.zoom,
        rotation: settings.rotation,
        offsetX: settings.offsetX,
        offsetY: settings.offsetY,
        flipX: settings.flipX,
        flipY: settings.flipY,
        polygonSides: settings.polygonSides,
        transparentBackground: settings.transparentBackground,
        backgroundColor: settings.backgroundColor,
        outputWidth: settings.outputWidth,
        scaleMultiplier: settings.scaleMultiplier,
      });
      await downloadCanvas(
        canvas,
        `crop_${getTimestamp()}`,
        format,
        format === "webp" ? 0.92 : 0.95,
      );
    } catch (exportError) {
      console.error(exportError);
      setError(
        exportError instanceof Error && exportError.message
          ? exportError.message
          : "Failed to export cropped image.",
      );
    } finally {
      flight.end();
      setIsExporting(false);
    }
  };

  const openImagePicker = (): void => {
    openFilePicker(fileInputRef.current);
  };

  const previewCard: {
    fileInputRef: RefObject<HTMLInputElement | null>;
    imageFilename: string;
    imageSrc: string | null;
    inputAccept: string;
    isProcessing: boolean;
    previewCanvasRef: RefObject<HTMLCanvasElement | null>;
    previewFrameRef: RefObject<HTMLDivElement | null>;
    onFileInputChange: (event: ChangeEvent<HTMLInputElement>) => void;
    onFileSelect: (file: File | null) => void;
    onOpenImagePicker: () => void;
    onRemoveImage: () => void;
    interactionHandlers: CropInteractionHandlers;
  } = {
    fileInputRef,
    imageFilename,
    imageSrc,
    inputAccept: getImageAcceptAttribute(),
    isProcessing,
    previewCanvasRef,
    previewFrameRef,
    onFileInputChange: handleFileInputChange,
    onFileSelect: handleFileSelect,
    onOpenImagePicker: openImagePicker,
    onRemoveImage: removeImage,
    interactionHandlers,
  };

  return {
    error,
    previewCard,
    cropTypeCard: {
      presets: CROP_ASPECT_PRESETS,
      selectedAspectKey: settings.aspectKey,
      onSelectAspect: (aspectKey: string) =>
        updateSetting("aspectKey", aspectKey),
    },
    settingsCard: {
      hasImage: Boolean(imageSrc),
      settings,
      shapeOptions: CROP_SHAPE_OPTIONS,
      onUpdateSetting: updateSetting,
      onToggleSetting: toggleSetting,
      onCenterImage: centerImage,
      onResetTransforms: resetTransforms,
    },
    exportCard: {
      exportFormats: EXPORT_FORMATS,
      hasImage: Boolean(imageSrc),
      isExporting,
      onExport: handleExport,
    },
  };
}
