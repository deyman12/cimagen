import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useBeforeUnload } from "../../../shared/hooks/useBeforeUnload.js";
import useImageFileInput from "../../../shared/hooks/useImageFileInput.js";
import {
  downloadCanvas,
  stripExtension,
} from "../../../shared/lib/exportImage.js";
import type { RenderTicket } from "../../../shared/lib/canvasUtils.js";
import { loadImageElement } from "../../../shared/lib/canvasUtils.js";
import useExportSingleFlight from "../../../shared/hooks/useExportSingleFlight.js";
import usePerFormatExportFlag from "../../../shared/hooks/usePerFormatExportFlag.js";
import type { ImageFormat } from "../../../shared/lib/exportTypes.js";
import { getImageAcceptAttribute } from "../../../shared/lib/fileValidation.js";
import {
  REDACT_STYLES,
  drawRegionOutlines,
  isUsableRegion,
  regionFromPoints,
  renderRedacted,
  type RedactRegion,
  type RedactStyle,
} from "../lib/redactRenderer.js";

export type RedactBrushViewModel = ReturnType<typeof useRedactBrush>;
export type RedactPreviewCardProps = RedactBrushViewModel["previewCard"];
export type RedactSettingsCardProps = RedactBrushViewModel["settingsCard"];
export type RedactExportCardProps = RedactBrushViewModel["exportCard"];

interface DraftRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export default function useRedactBrush() {
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [imageFilename, setImageFilename] = useState("");
  const [regions, setRegions] = useState<RedactRegion[]>([]);
  const [activeStyle, setActiveStyle] = useState<RedactStyle>("pixelate");
  const [strength, setStrength] = useState(10);
  const [solidColor, setSolidColor] = useState("#000000");
  const [draft, setDraft] = useState<DraftRect | null>(null);
  const [imageSize, setImageSize] = useState<{ width: number; height: number } | null>(null);
  const [isRendering, setIsRendering] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { exportingFormats, beginExport, endExport } = usePerFormatExportFlag();

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const exportCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);
  const nextRegionIdRef = useRef(1);
  const flight = useExportSingleFlight();

  useBeforeUnload(isDirty);

  const options = useMemo(
    () => ({ strength, solidColor }),
    [strength, solidColor],
  );

  const renderPreview = useCallback(
    async (ticket: RenderTicket) => {
      if (!previewCanvasRef.current || !imageSrc) {
        if (ticket.active) setIsRendering(false);
        return;
      }
      setError(null);
      try {
        if (!ticket.active) return;
        await renderRedacted(previewCanvasRef.current, imageSrc, regions, options);
        if (!ticket.active) return;
        const image = await loadImageElement(imageSrc);
        setImageSize({ width: image.naturalWidth, height: image.naturalHeight });
      } catch (renderError) {
        console.error(renderError);
        setError(
          (renderError instanceof Error ? renderError.message : undefined) ||
            "Failed to render the redacted preview.",
        );
      } finally {
        if (ticket.active) setIsRendering(false);
      }
    },
    [imageSrc, regions, options],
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

  // The overlay holds only outlines, so a drag redraws it synchronously
  // without touching the painted preview underneath.
  useEffect(() => {
    const overlay = overlayCanvasRef.current;
    if (!overlay || !imageSize) return;
    overlay.width = imageSize.width;
    overlay.height = imageSize.height;
    const context = overlay.getContext("2d");
    if (!context) return;
    context.clearRect(0, 0, overlay.width, overlay.height);
    drawRegionOutlines(context, regions, draft);
  }, [regions, draft, imageSize]);

  useEffect(() => {
    if (imageSrc) setIsDirty(true);
  }, [imageSrc, regions]);

  const fileInput = useImageFileInput({
    acceptPaste: true,
    onError: setError,
    onFileAccepted: (file) => setImageFilename(file.name),
    onImage: (_file, src) => {
      setRegions([]);
      setImageSrc(src);
    },
  });

  const removeImage = (): void => {
    setImageSrc(null);
    setImageFilename("");
    setRegions([]);
    setError(null);
    fileInput.clearInput();
  };

  const onDragStart = (x: number, y: number): void => {
    dragStartRef.current = { x, y };
    setDraft({ x, y, width: 0, height: 0 });
  };

  const onDragMove = (x: number, y: number): void => {
    const start = dragStartRef.current;
    if (!start) return;
    setDraft(regionFromPoints(start.x, start.y, x, y));
  };

  const onDragEnd = (): void => {
    const start = dragStartRef.current;
    dragStartRef.current = null;
    if (!start || !draft) {
      setDraft(null);
      return;
    }
    if (isUsableRegion(draft)) {
      const region: RedactRegion = {
        id: nextRegionIdRef.current,
        ...draft,
        style: activeStyle,
      };
      nextRegionIdRef.current += 1;
      setRegions((current) => [...current, region]);
    }
    setDraft(null);
  };

  const handleExport = async (format: ImageFormat): Promise<void> => {
    const exportCanvas = exportCanvasRef.current;
    if (!imageSrc || exportingFormats[format] || !exportCanvas) return;
    if (!flight.tryBegin(format)) return;
    beginExport(format);
    setError(null);
    try {
      await renderRedacted(exportCanvas, imageSrc, regions, options);
      const base = imageFilename ? stripExtension(imageFilename) : "image";
      await downloadCanvas(
        exportCanvas,
        `redacted_${base}`,
        format,
        format === "webp" ? 0.9 : 0.92,
      );
      setIsDirty(false);
    } catch (exportError) {
      console.error(exportError);
      setError(
        (exportError instanceof Error ? exportError.message : undefined) ||
          `Failed to export ${format.toUpperCase()} redacted image.`,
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
        ["Image", imageFilename || "-"],
        ["Regions", String(regions.length)],
        ["Style", REDACT_STYLES.find((s) => s.id === activeStyle)?.label || "-"],
        ["Strength", String(strength)],
      ] as Array<[string, string]>,
      exportingFormats,
      onExport: handleExport,
    },
    hiddenExportCanvasRef: exportCanvasRef,
    pageState: { error },
    previewCard: {
      fileInputRef: fileInput.inputRef,
      hasImage: Boolean(imageSrc),
      imageFilename,
      inputAccept: getImageAcceptAttribute(),
      isRendering,
      onDragEnd,
      onDragMove,
      onDragStart,
      onImageInputChange: fileInput.onInputChange,
      onOpenImagePicker: fileInput.open,
      onRemoveImage: removeImage,
      overlayCanvasRef,
      previewCanvasRef,
      regionCount: regions.length,
    },
    settingsCard: {
      activeStyle,
      onClearRegions: () => setRegions([]),
      onSolidColorChange: setSolidColor,
      onStrengthChange: setStrength,
      onStyleChange: setActiveStyle,
      onUndoRegion: () => setRegions((current) => current.slice(0, -1)),
      regionCount: regions.length,
      solidColor,
      strength,
      styles: REDACT_STYLES,
    },
  };
}
