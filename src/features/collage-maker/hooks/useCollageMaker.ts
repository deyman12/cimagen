import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useBeforeUnload } from "../../../shared/hooks/useBeforeUnload.js";
import { downloadCanvas } from "../../../shared/lib/exportImage.js";
import type { RenderTicket } from "../../../shared/lib/canvasUtils.js";
import useExportSingleFlight from "../../../shared/hooks/useExportSingleFlight.js";
import usePerFormatExportFlag from "../../../shared/hooks/usePerFormatExportFlag.js";
import type { ImageFormat } from "../../../shared/lib/exportTypes.js";
import {
  getImageAcceptAttribute,
  validateImageFiles,
} from "../../../shared/lib/fileValidation.js";
import {
  COLLAGE_LAYOUTS,
  MAX_COLLAGE_IMAGES,
  collageSize,
  renderCollage,
  type CollageLayoutId,
} from "../lib/collageRenderer.js";

export interface CollageImageItem {
  id: number;
  src: string;
  filename: string;
}

export type CollageMakerViewModel = ReturnType<typeof useCollageMaker>;
export type CollagePreviewCardProps = CollageMakerViewModel["previewCard"];
export type CollageSettingsCardProps = CollageMakerViewModel["settingsCard"];
export type CollageExportCardProps = CollageMakerViewModel["exportCard"];

const CELL_SIZE = 600;

export default function useCollageMaker() {
  const [images, setImages] = useState<CollageImageItem[]>([]);
  const [layout, setLayout] = useState<CollageLayoutId>("grid");
  const [gap, setGap] = useState(12);
  const [background, setBackground] = useState("#111827");
  const [isRendering, setIsRendering] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { exportingFormats, beginExport, endExport } = usePerFormatExportFlag();

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const exportCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const nextIdRef = useRef(1);
  const flight = useExportSingleFlight();

  useBeforeUnload(isDirty);

  const options = useMemo(
    () => ({ layout, gap, background, cellSize: CELL_SIZE }),
    [layout, gap, background],
  );

  const outputSize = useMemo(
    () => (images.length > 0 ? collageSize(images.length, options) : null),
    [images.length, options],
  );

  const addFiles = useCallback(
    async (files: FileList | File[] | null) => {
      if (!files || files.length === 0) return;
      const list = Array.from(files);
      const validation = validateImageFiles(list);
      if (!validation.valid) {
        setError(validation.errors[0] || "One of those files is not a usable image.");
        return;
      }
      setError(null);
      try {
        const room = MAX_COLLAGE_IMAGES - images.length;
        if (room <= 0) {
          setError(`A collage holds at most ${MAX_COLLAGE_IMAGES} images.`);
          return;
        }
        const accepted = list.slice(0, room);
        // Like the watermark tool's multi-file queue, this picker reads by
        // hand: the shared reader serves the single-file hook, which has no
        // shape for an appending multi-file queue.
        const items: CollageImageItem[] = [];
        for (const file of accepted) {
          const src = await new Promise<string | null>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = (event) => {
              const result = event.target?.result;
              resolve(typeof result === "string" ? result : null);
            };
            reader.onerror = () =>
              reject(new Error(`Failed to read ${file.name}`));
            reader.readAsDataURL(file);
          });
          if (!src) continue;
          items.push({ id: nextIdRef.current, src, filename: file.name });
          nextIdRef.current += 1;
        }
        if (items.length > 0) setImages((current) => [...current, ...items]);
        if (list.length > accepted.length) {
          setError(
            `Only the first ${room} image${room === 1 ? "" : "s"} fit — a collage holds at most ${MAX_COLLAGE_IMAGES}.`,
          );
        }
      } catch (readError) {
        console.error(readError);
        setError("Failed to read one of those files. Please try again.");
      }
    },
    [images.length],
  );

  const removeImage = (id: number): void => {
    setImages((current) => current.filter((item) => item.id !== id));
  };

  const clearImages = (): void => {
    setImages([]);
    setError(null);
  };

  const renderPreview = useCallback(
    async (ticket: RenderTicket) => {
      if (!previewCanvasRef.current || images.length === 0) {
        if (ticket.active) setIsRendering(false);
        return;
      }
      setError(null);
      try {
        if (!ticket.active) return;
        await renderCollage(
          previewCanvasRef.current,
          images.map((item) => item.src),
          options,
        );
      } catch (renderError) {
        console.error(renderError);
        setError(
          (renderError instanceof Error ? renderError.message : undefined) ||
            "Failed to render the collage preview.",
        );
      } finally {
        if (ticket.active) setIsRendering(false);
      }
    },
    [images, options],
  );

  useEffect(() => {
    if (images.length === 0) {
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
  }, [images, renderPreview]);

  useEffect(() => {
    if (images.length > 0) setIsDirty(true);
  }, [images, layout, gap, background]);

  const handleExport = async (format: ImageFormat): Promise<void> => {
    const exportCanvas = exportCanvasRef.current;
    if (images.length === 0 || exportingFormats[format] || !exportCanvas) return;
    if (!flight.tryBegin(format)) return;
    beginExport(format);
    setError(null);
    try {
      await renderCollage(
        exportCanvas,
        images.map((item) => item.src),
        options,
      );
      await downloadCanvas(
        exportCanvas,
        `collage_${images.length}-photos`,
        format,
        format === "webp" ? 0.9 : 0.92,
      );
      setIsDirty(false);
    } catch (exportError) {
      console.error(exportError);
      setError(
        (exportError instanceof Error ? exportError.message : undefined) ||
          `Failed to export ${format.toUpperCase()} collage.`,
      );
    } finally {
      flight.end(format);
      endExport(format);
    }
  };

  return {
    exportCard: {
      disabled: images.length === 0 || isRendering,
      exportMetadata: [
        ["Images", String(images.length)],
        [
          "Layout",
          COLLAGE_LAYOUTS.find((entry) => entry.id === layout)?.label || "-",
        ],
        [
          "Canvas",
          outputSize ? `${outputSize.width} × ${outputSize.height}` : "-",
        ],
        ["Gap", `${gap}px`],
      ] as Array<[string, string]>,
      exportingFormats,
      onExport: handleExport,
    },
    hiddenExportCanvasRef: exportCanvasRef,
    pageState: { error },
    previewCard: {
      fileInputRef: inputRef,
      hasImages: images.length > 0,
      images,
      inputAccept: getImageAcceptAttribute(),
      isRendering,
      maxImages: MAX_COLLAGE_IMAGES,
      onAddFiles: addFiles,
      onImageInputChange: (event: React.ChangeEvent<HTMLInputElement>) => {
        void addFiles(event.target.files);
        event.target.value = "";
      },
      onOpenImagePicker: () => inputRef.current?.click(),
      onRemoveImage: removeImage,
      previewCanvasRef,
    },
    settingsCard: {
      background,
      gap,
      imageCount: images.length,
      layout,
      layouts: COLLAGE_LAYOUTS,
      onBackgroundChange: setBackground,
      onClearImages: clearImages,
      onGapChange: setGap,
      onLayoutChange: setLayout,
    },
  };
}
