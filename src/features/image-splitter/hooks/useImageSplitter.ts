import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useBeforeUnload } from "../../../shared/hooks/useBeforeUnload.js";
import useImageFileInput from "../../../shared/hooks/useImageFileInput.js";
import {
  downloadBlob,
  downloadCanvas,
  stripExtension,
} from "../../../shared/lib/exportImage.js";
import type { RenderTicket } from "../../../shared/lib/canvasUtils.js";
import useExportSingleFlight from "../../../shared/hooks/useExportSingleFlight.js";
import usePerFormatExportFlag from "../../../shared/hooks/usePerFormatExportFlag.js";
import type { ImageFormat } from "../../../shared/lib/exportTypes.js";
import { getImageAcceptAttribute } from "../../../shared/lib/fileValidation.js";
import {
  SPLIT_PRESETS,
  buildTilesZip,
  drawSplitPreview,
  renderTileCanvas,
  renderTilePreviewUrl,
  tileFilename,
  type SplitPreset,
  type TileRect,
} from "../lib/splitter.js";

export interface SplitterTileView {
  tile: TileRect;
  previewUrl: string;
}

export type ImageSplitterViewModel = ReturnType<typeof useImageSplitter>;
export type SplitterPreviewCardProps = ImageSplitterViewModel["previewCard"];
export type SplitterSettingsCardProps = ImageSplitterViewModel["settingsCard"];
export type SplitterExportCardProps = ImageSplitterViewModel["exportCard"];

export default function useImageSplitter() {
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [imageFilename, setImageFilename] = useState("");
  const [presetId, setPresetId] = useState("1x3");
  const [imageSize, setImageSize] = useState<{ width: number; height: number } | null>(null);
  const [tileViews, setTileViews] = useState<SplitterTileView[]>([]);
  const [isRendering, setIsRendering] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { exportingFormats, beginExport, endExport } = usePerFormatExportFlag();

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flight = useExportSingleFlight();

  const preset = useMemo<SplitPreset>(
    () =>
      SPLIT_PRESETS.find((entry) => entry.id === presetId) || SPLIT_PRESETS[0]!,
    [presetId],
  );

  const baseName = useMemo(
    () => (imageFilename ? stripExtension(imageFilename) : "image"),
    [imageFilename],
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
        const { width, height, tiles } = await drawSplitPreview(
          previewCanvasRef.current,
          imageSrc,
          preset,
        );
        if (!ticket.active) return;
        const views: SplitterTileView[] = [];
        for (const tile of tiles) {
          views.push({ tile, previewUrl: await renderTilePreviewUrl(imageSrc, tile) });
          if (!ticket.active) return;
        }
        setImageSize({ width, height });
        setTileViews(views);
      } catch (renderError) {
        console.error(renderError);
        setError(
          (renderError instanceof Error ? renderError.message : undefined) ||
            "Failed to render the split preview.",
        );
      } finally {
        if (ticket.active) setIsRendering(false);
      }
    },
    [imageSrc, preset],
  );

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (!imageSrc) {
      setIsRendering(false);
      setTileViews([]);
      setImageSize(null);
      return undefined;
    }
    setIsRendering(true);
    const ticket: RenderTicket = { active: true };
    debounceRef.current = setTimeout(() => {
      void renderPreview(ticket);
    }, 150);
    return () => {
      ticket.active = false;
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [imageSrc, renderPreview]);

  useEffect(() => {
    if (imageSrc) setIsDirty(true);
  }, [imageSrc, presetId]);
  useBeforeUnload(isDirty);

  const fileInput = useImageFileInput({
    acceptPaste: true,
    onError: setError,
    onFileAccepted: (file) => setImageFilename(file.name),
    onImage: (_file, src) => setImageSrc(src),
  });

  const removeImage = (): void => {
    setImageSrc(null);
    setImageFilename("");
    setError(null);
    fileInput.clearInput();
  };

  const handleExportZip = async (format: ImageFormat): Promise<void> => {
    if (!imageSrc || exportingFormats[format] || tileViews.length === 0) return;
    if (!flight.tryBegin(format)) return;
    beginExport(format);
    setError(null);
    try {
      const blob = await buildTilesZip(
        imageSrc,
        tileViews.map((view) => view.tile),
        baseName,
        preset.id,
        format,
      );
      downloadBlob(blob, `${baseName}_${preset.id}_tiles.zip`);
      setIsDirty(false);
    } catch (exportError) {
      console.error(exportError);
      setError(
        (exportError instanceof Error ? exportError.message : undefined) ||
          `Failed to build the ${format.toUpperCase()} tile archive.`,
      );
    } finally {
      flight.end(format);
      endExport(format);
    }
  };

  const handleDownloadTile = async (tile: TileRect): Promise<void> => {
    if (!imageSrc) return;
    const key = `tile-${tile.index}`;
    if (!flight.tryBegin(key)) return;
    setError(null);
    try {
      const canvas = await renderTileCanvas(imageSrc, tile);
      await downloadCanvas(canvas, tileFilename(baseName, preset.id, tile), "png");
    } catch (exportError) {
      console.error(exportError);
      setError(
        (exportError instanceof Error ? exportError.message : undefined) ||
          "Failed to export that tile.",
      );
    } finally {
      flight.end(key);
    }
  };

  return {
    exportCard: {
      disabled: !imageSrc || isRendering || tileViews.length === 0,
      exportMetadata: [
        ["Image", imageFilename || "-"],
        ["Layout", preset.label],
        ["Tiles", String(tileViews.length)],
        [
          "Image size",
          imageSize ? `${imageSize.width} × ${imageSize.height}` : "-",
        ],
      ] as Array<[string, string]>,
      exportingFormats,
      onExport: handleExportZip,
    },
    pageState: { error },
    previewCard: {
      fileInputRef: fileInput.inputRef,
      hasImage: Boolean(imageSrc),
      imageFilename,
      inputAccept: getImageAcceptAttribute(),
      isRendering,
      onDownloadTile: handleDownloadTile,
      onDragLeave: (event: React.DragEvent) => {
        event.preventDefault();
      },
      onDragOver: (event: React.DragEvent) => {
        event.preventDefault();
      },
      onDrop: (event: React.DragEvent) => {
        event.preventDefault();
        fileInput.selectFile(event.dataTransfer.files?.[0] || null);
      },
      onImageInputChange: fileInput.onInputChange,
      onOpenImagePicker: fileInput.open,
      onRemoveImage: removeImage,
      previewCanvasRef,
      tileViews,
      presetCols: preset.cols,
    },
    settingsCard: {
      activePresetId: presetId,
      onPresetChange: setPresetId,
      presets: SPLIT_PRESETS,
    },
  };
}
