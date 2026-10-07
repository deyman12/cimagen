import { useEffect, useMemo, useRef, useState } from "react";
import { drawCanvasSurface } from "../../../shared/lib/canvasUtils.js";
import { downloadBlob, downloadCanvas } from "../../../shared/lib/exportImage.js";
import type { ImageFormat } from "../../../shared/lib/exportTypes.js";
import useExportSingleFlight from "../../../shared/hooks/useExportSingleFlight.js";
import useImageFileInput from "../../../shared/hooks/useImageFileInput.js";
import {
  fileTooLargeMessage,
  INVALID_IMAGE_MESSAGE,
  isValidImage,
  isValidSize,
} from "../../../shared/lib/fileValidation.js";
import type {
  WatermarkBackgroundPointerEvent,
  WatermarkSelectionGuides,
  WatermarkTransformEvent,
} from "../../../shared/ui/watermarkOverlayTypes.js";
import {
  createImageLayer,
  createTextLayer,
  getTimestamp,
  nudgeRangeInput,
  scaleCanvas,
} from "../lib/editorLayerUtils.js";
import { exportBatchWatermark } from "../lib/batchWatermark.js";
import {
  exportWatermarkedCanvas,
  renderWatermarkLayers,
} from "../lib/watermarkRenderer.js";
import { getWatermarkTemplateGroups } from "../lib/watermarkTemplates.js";
import type {
  WatermarkImageItem,
  WatermarkLayer,
  WatermarkRenderResult,
  WatermarkTemplate,
} from "../lib/watermarkTypes.js";

/** Best-effort message for an unknown thrown value. */
function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : "";
}

export default function useWatermarkEditor() {
  const [imageItems, setImageItems] = useState<WatermarkImageItem[]>([]);
  const [activeImageId, setActiveImageId] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isRendering, setIsRendering] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  // One guard shared by `exportSingle` and `exportBatch`: the panel disables
  // both buttons while either runs, so they are mutually exclusive by design.
  const flight = useExportSingleFlight();
  const [rendered, setRendered] = useState<WatermarkRenderResult | null>(null);
  const [showGrid, setShowGrid] = useState(false);
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(null);
  const [selectionVisible, setSelectionVisible] = useState(true);
  const [guides, setGuides] = useState<WatermarkSelectionGuides>(null);
  const [previewMaxDimension, setPreviewMaxDimension] = useState(980);
  const [format, setFormat] = useState<ImageFormat>("png");
  const [quality, setQuality] = useState(0.92);
  const [scaleMultiplier, setScaleMultiplier] = useState(1);
  const [filePrefix, setFilePrefix] = useState("watermark");
  const [layers, setLayers] = useState<WatermarkLayer[]>([createTextLayer()]);

  const imageInputRef = useRef<HTMLInputElement | null>(null);
  // A second input for the "Add images" button, so append-vs-replace is decided
  // by which picker the user opened rather than by a flag that outlives a
  // cancelled dialog.
  const appendImageInputRef = useRef<HTMLInputElement | null>(null);
  const previewAreaRef = useRef<HTMLDivElement | null>(null);
  const baseCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const watermarkCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewStripRef = useRef<HTMLDivElement | null>(null);
  const stripDragRef = useRef<{
    startX: number;
    startScrollLeft: number;
  } | null>(null);

  const imageSrc = useMemo(
    () =>
      (
        imageItems.find((item) => item.id === activeImageId) ||
        imageItems[0] ||
        null
      )?.src ?? null,
    [imageItems, activeImageId],
  );
  const imageFilename = useMemo(
    () =>
      (
        imageItems.find((item) => item.id === activeImageId) ||
        imageItems[0] ||
        null
      )?.name ?? "",
    [imageItems, activeImageId],
  );

  const selectedLayer = useMemo(
    () =>
      layers.find((layer) => layer.id === selectedLayerId) || layers[0] || null,
    [layers, selectedLayerId],
  );
  const templateGroups = useMemo(() => getWatermarkTemplateGroups(), []);

  const selectedBound = useMemo(
    () =>
      rendered?.bounds?.find((bound) => bound.id === selectedLayer?.id) || null,
    [rendered, selectedLayer],
  );

  useEffect(() => {
    const first = layers[0];
    if (!selectedLayerId && first) {
      setSelectedLayerId(first.id);
    }
  }, [layers, selectedLayerId]);

  useEffect(() => {
    if (selectedLayerId) {
      setSelectionVisible(true);
    }
  }, [selectedLayerId]);

  useEffect(() => {
    const handlePointerDownOutside = (event: MouseEvent) => {
      if (!previewAreaRef.current?.contains(event.target as Node)) {
        setSelectionVisible(false);
      }
    };

    window.addEventListener("mousedown", handlePointerDownOutside);
    return () =>
      window.removeEventListener("mousedown", handlePointerDownOutside);
  }, []);

  useEffect(() => {
    const node = previewAreaRef.current;

    if (!node) {
      return undefined;
    }

    const updatePreviewMaxDimension = () => {
      const nextDimension = Math.max(280, Math.floor(node.clientWidth - 24));

      setPreviewMaxDimension((current) =>
        current === nextDimension ? current : nextDimension,
      );
    };

    updatePreviewMaxDimension();

    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver(updatePreviewMaxDimension);
      observer.observe(node);
      return () => observer.disconnect();
    }

    window.addEventListener("resize", updatePreviewMaxDimension);
    return () =>
      window.removeEventListener("resize", updatePreviewMaxDimension);
  }, []);

  useEffect(() => {
    if (!imageSrc) {
      setRendered(null);
      return;
    }

    let active = true;
    setIsRendering(true);
    setError(null);

    renderWatermarkLayers(imageSrc, layers, {
      previewMaxDimension,
      selectedLayerId,
      hideSelectedLayer: selectionVisible,
      showGrid,
    })
      .then((result) => {
        if (!active) return;
        drawCanvasSurface(baseCanvasRef.current, result.baseLayer);
        drawCanvasSurface(watermarkCanvasRef.current, result.watermarkLayer);
        setRendered(result);
      })
      .catch((renderError) => {
        console.error(renderError);
        if (active) {
          setError(
            messageOf(renderError) || "Failed to render watermark preview.",
          );
        }
      })
      .finally(() => {
        if (active) setIsRendering(false);
      });

    return () => {
      active = false;
    };
  }, [
    imageSrc,
    layers,
    previewMaxDimension,
    selectedLayerId,
    selectionVisible,
    showGrid,
  ]);

  const updateLayer = (layerId: string, patch: Partial<WatermarkLayer>): void => {
    setLayers((current) =>
      current.map((layer) =>
        layer.id === layerId
          ? ({ ...layer, ...patch } as WatermarkLayer)
          : layer,
      ),
    );
  };

  const handleBaseImages = (
    files: File[],
    mode: "replace" | "append" = "replace",
  ): void => {
    const validFiles = files.filter(Boolean);
    if (!validFiles.length) return;
    for (const file of validFiles) {
      if (!isValidImage(file)) {
        setError(INVALID_IMAGE_MESSAGE);
        return;
      }
      if (!isValidSize(file, 20)) {
        setError(fileTooLargeMessage(20));
        return;
      }
    }

    setError(null);
    Promise.all(
      validFiles.map(
        (file) =>
          new Promise<WatermarkImageItem>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = (event) => {
              // NOTE (FileReader narrowing): readAsDataURL yields a string.
              const result = event.target?.result;
              resolve({
                id: `image-${Math.random().toString(36).slice(2, 9)}`,
                src: typeof result === "string" ? result : "",
                name: file.name,
                size: file.size,
                file,
              });
            };
            reader.onerror = () =>
              reject(new Error(`Failed to read ${file.name}`));
            reader.readAsDataURL(file);
          }),
      ),
    )
      .then((items) => {
        // "Add images" means add: the button carries a Plus icon and the card
        // below it counts `N uploaded images`, so replacing the queue there
        // silently discarded work the user had already uploaded. The preview's
        // own picker still replaces — that is how a batch gets set.
        if (mode === "append") {
          setImageItems((current) => [...current, ...items]);
          setActiveImageId((current) => current ?? items[0]?.id ?? null);
          return;
        }
        setImageItems(items);
        setActiveImageId(items[0]?.id || null);
      })
      .catch((readError) =>
        setError(messageOf(readError) || "Failed to read selected image files."),
      );
  };

  // IN-03 item 2b: this used to be a hand-rolled `FileReader` with no MIME check,
  // no size bound and no `onerror`, while the queue beside it checked both.
  // `reports/85 §6` measured that delta and §7 ruled it class A — the extra
  // acceptance was a missing check, not a different product.
  //
  // Only the base-image queue stays outside the shared hook: `handleBaseImages`
  // is multi-file (`multiple`, plus replace-vs-append), which a single-image
  // chooser cannot serve. That is why `isValidImage` lives there and did not
  // live here — reading the page rather than the hook hides that split.
  const watermarkFileInput = useImageFileInput({
      acceptPaste: true,
    onError: setError,
    // no `selectedLayer` guard: an image layer is standalone; requiring one made
    // the upload a silent no-op after every layer was deleted.
    onImage: (_file, src) => {
      const nextLayer = createImageLayer(src);
      setLayers((current) => [...current, nextLayer]);
      setSelectedLayerId(nextLayer.id);
    },
  });

  const handlePreviewPointerDown = ({
    stageX,
    stageY,
    clickedOnEmpty,
  }: WatermarkBackgroundPointerEvent): void => {
    if (!rendered?.bounds?.length) {
      setSelectionVisible(false);
      return;
    }

    const hit = [...rendered.bounds]
      .reverse()
      .find(
        (bound) =>
          stageX >= bound.x &&
          stageX <= bound.x + bound.width &&
          stageY >= bound.y &&
          stageY <= bound.y + bound.height,
      );

    if (hit) {
      setSelectedLayerId(hit.id);
      setSelectionVisible(true);
      return;
    }

    if (clickedOnEmpty) {
      setSelectionVisible(false);
    }
  };

  const handleSelectionTransform = ({
    type,
    node,
  }: WatermarkTransformEvent): void => {
    if (!selectedLayer || !rendered?.selectedBound || selectedLayer.lock) {
      return;
    }

    const baseBound = rendered.selectedBound;

    if (type === "dragMove" || type === "dragEnd") {
      const nextCenterX = node.x() + node.width() / 2;
      const nextCenterY = node.y() + node.height() / 2;
      const nextGuides: { vertical?: number; horizontal?: number } = {};
      const centerX = rendered.baseLayer.width / 2;
      const centerY = rendered.baseLayer.height / 2;
      let normalizedX = nextCenterX / rendered.baseLayer.width;
      let normalizedY = nextCenterY / rendered.baseLayer.height;

      if (Math.abs(nextCenterX - centerX) < 14) {
        normalizedX = 0.5;
        nextGuides.vertical = centerX;
      }
      if (Math.abs(nextCenterY - centerY) < 14) {
        normalizedY = 0.5;
        nextGuides.horizontal = centerY;
      }

      setGuides(Object.keys(nextGuides).length ? nextGuides : null);

      if (type === "dragEnd") {
        updateLayer(selectedLayer.id, { x: normalizedX, y: normalizedY });
        setGuides(null);
      }
      return;
    }

    if (type === "transform" || type === "transformEnd") {
      const scaleX = node.scaleX();
      const scaleY = node.scaleY();
      const nextScale = Math.max(
        0.1,
        (selectedLayer.scale || 1) * Math.max(scaleX, scaleY),
      );
      const nextRotation = (selectedLayer.rotation || 0) + node.rotation();
      const nextCenterX = node.x() + (baseBound.width * scaleX) / 2;
      const nextCenterY = node.y() + (baseBound.height * scaleY) / 2;
      if (type === "transformEnd") {
        updateLayer(selectedLayer.id, {
          scale: nextScale,
          rotation: nextRotation,
          x: nextCenterX / rendered.baseLayer.width,
          y: nextCenterY / rendered.baseLayer.height,
        });
        setGuides(null);
        node.scaleX(1);
        node.scaleY(1);
        node.rotation(0);
      }
    }
  };

  const applyTemplate = (template: WatermarkTemplate): void => {
    const layer = createTextLayer(template);
    setLayers((current) => [...current, layer]);
    setSelectedLayerId(layer.id);
    setSelectionVisible(true);
  };

  const handleStripWheel = (
    event: React.WheelEvent<HTMLDivElement>,
  ): void => {
    if (!previewStripRef.current) return;
    event.preventDefault();
    event.stopPropagation();
    previewStripRef.current.scrollLeft +=
      Math.abs(event.deltaY) > Math.abs(event.deltaX)
        ? event.deltaY
        : event.deltaX;
  };

  const handleStripPointerDown = (
    event: React.MouseEvent<HTMLDivElement>,
  ): void => {
    if (!previewStripRef.current) return;
    stripDragRef.current = {
      startX: event.clientX,
      startScrollLeft: previewStripRef.current.scrollLeft,
    };
    previewStripRef.current.style.cursor = "grabbing";
  };

  const handleStripPointerMove = (
    event: React.MouseEvent<HTMLDivElement>,
  ): void => {
    if (!stripDragRef.current || !previewStripRef.current) return;
    const deltaX = event.clientX - stripDragRef.current.startX;
    previewStripRef.current.scrollLeft =
      stripDragRef.current.startScrollLeft - deltaX;
  };

  const handleStripPointerUp = (): void => {
    stripDragRef.current = null;
    if (previewStripRef.current) {
      previewStripRef.current.style.cursor = "grab";
    }
  };

  const handleRangeWheel = (
    event: React.WheelEvent<HTMLDivElement>,
  ): void => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement) || target.type !== "range") {
      return;
    }
    event.preventDefault();
    nudgeRangeInput(target, event.deltaY < 0 ? 1 : -1);
  };

  const duplicateLayer = (): void => {
    if (!selectedLayer) return;
    const duplicate: WatermarkLayer = {
      ...selectedLayer,
      id: `layer-${Math.random().toString(36).slice(2, 9)}`,
      x: Math.min(0.95, (selectedLayer.x || 0.5) + 0.04),
      y: Math.min(0.95, (selectedLayer.y || 0.5) + 0.04),
    };
    setLayers((current) => [...current, duplicate]);
    setSelectedLayerId(duplicate.id);
    setSelectionVisible(true);
  };

  const exportSingle = async (): Promise<void> => {
    if (!imageSrc) return;
    // `isExporting` was set here but never read, so nothing rejected a second
    // click while this full-resolution re-encode was running (B13).
    if (!flight.tryBegin()) return;
    setIsExporting(true);
    try {
      const base = await exportWatermarkedCanvas(imageSrc, layers);
      await downloadCanvas(
        scaleCanvas(base, scaleMultiplier),
        `${filePrefix}_${getTimestamp()}`,
        format,
        quality,
      );
    } catch (exportError) {
      console.error(exportError);
      setError(messageOf(exportError) || "Failed to export watermarked image.");
    } finally {
      flight.end();
      setIsExporting(false);
    }
  };

  const exportBatch = async (): Promise<void> => {
    if (!imageItems.length) return;
    // Same re-entry window as `exportSingle`, and this one re-runs the whole
    // batch pipeline before building the ZIP (B13).
    if (!flight.tryBegin()) return;
    setIsExporting(true);
    try {
      const blob = await exportBatchWatermark(
        imageItems.map((item) => item.file),
        layers,
        {
          format,
          quality,
          prefix: filePrefix,
          scale: scaleMultiplier,
        },
      );
      downloadBlob(blob, `${filePrefix}_${getTimestamp()}.zip`);
    } catch (exportError) {
      console.error(exportError);
      setError(
        messageOf(exportError) || "Failed to export batch watermark ZIP.",
      );
    } finally {
      flight.end();
      setIsExporting(false);
    }
  };

  return {
    imageItems,
    activeImageId,
    isDragging,
    setIsDragging,
    error,
    isRendering,
    isExporting,
    rendered,
    showGrid,
    setShowGrid,
    selectedLayerId,
    setSelectedLayerId,
    selectionVisible,
    guides,
    format,
    setFormat,
    quality,
    setQuality,
    scaleMultiplier,
    setScaleMultiplier,
    filePrefix,
    setFilePrefix,
    layers,
    setLayers,
    imageInputRef,
    appendImageInputRef,
    // Aliased rather than handed over as `watermarkFileInput.inputRef`: the page
    // puts these in JSX, and the ref-in-render rule reads a member expression
    // there. background-remover's `backgroundInputRef` set the same shape.
    watermarkInputRef: watermarkFileInput.inputRef,
    onWatermarkInputChange: watermarkFileInput.onInputChange,
    onOpenWatermarkPicker: watermarkFileInput.open,
    previewAreaRef,
    baseCanvasRef,
    watermarkCanvasRef,
    previewStripRef,
    imageSrc,
    imageFilename,
    selectedLayer,
    templateGroups,
    selectedBound,
    updateLayer,
    handleBaseImages,
    handlePreviewPointerDown,
    handleSelectionTransform,
    applyTemplate,
    handleStripWheel,
    handleStripPointerDown,
    handleStripPointerMove,
    handleStripPointerUp,
    handleRangeWheel,
    duplicateLayer,
    exportSingle,
    exportBatch,
    setActiveImageId,
  };
}

/** Full view-model bag returned by `useWatermarkEditor`. */
export type WatermarkToolViewModel = ReturnType<typeof useWatermarkEditor>;
