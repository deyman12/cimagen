import { openFilePicker } from "../../../shared/lib/filePicker.js";
import { useEffect, useMemo, useRef, useState } from "react";
import { downloadCanvas } from "../../../shared/lib/exportImage.js";
import useExportSingleFlight from "../../../shared/hooks/useExportSingleFlight.js";
import type { ImageFormat } from "../../../shared/lib/exportTypes.js";
import {
  getImageAcceptAttribute,
  isValidImage,
  isValidSize,
} from "../../../shared/lib/fileValidation.js";
import type {
  WatermarkBackgroundPointerEvent,
  WatermarkTransformEvent,
} from "../../../shared/ui/watermarkOverlayTypes.js";
import {
  createDefaultTextLayer,
  createImageLayer,
  createStickerLayer,
  renderMeme,
  type MemeLayer,
  type MemeRenderResult,
} from "../lib/index.js";
import {
  createCustomTemplate,
  drawCanvas,
  getRangeFields,
  getTimestamp,
  type MemeTemplate,
} from "../lib/editorHelpers.js";
import {
  findHitBound,
  getDragPositionPatch,
  getTransformPatch,
} from "../lib/selectionUtils.js";

/** Best-effort message for an unknown thrown value (Promise/`catch`). */
function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : "";
}

export default function useMemeEditor() {
  const [customTemplate, setCustomTemplate] = useState<MemeTemplate | null>(
    null,
  );
  const [templateSrc, setTemplateSrc] = useState<string | null>(null);
  const [isRendering, setIsRendering] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rendered, setRendered] = useState<MemeRenderResult | null>(null);
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(null);
  const [selectionVisible, setSelectionVisible] = useState(false);
  const [layers, setLayers] = useState<MemeLayer[]>([]);
  const [previewMaxWidth, setPreviewMaxWidth] = useState(1120);

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewFrameRef = useRef<HTMLDivElement | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const templateImageInputRef = useRef<HTMLInputElement | null>(null);
  const layerImageInputRef = useRef<HTMLInputElement | null>(null);

  const selectedLayer = useMemo(
    () => layers.find((layer) => layer.id === selectedLayerId) || null,
    [layers, selectedLayerId],
  );

  const selectedBound = useMemo(
    () => rendered?.selectedBound || null,
    [rendered],
  );

  const rangeFields = useMemo(
    () => getRangeFields(selectedLayer),
    [selectedLayer],
  );

  useEffect(() => {
    if (!layers.length) {
      if (selectedLayerId) {
        setSelectedLayerId(null);
      }
      setSelectionVisible(false);
      return;
    }

    if (
      !selectedLayerId ||
      !layers.some((layer) => layer.id === selectedLayerId)
    ) {
      setSelectedLayerId(layers[layers.length - 1]?.id ?? null);
    }
  }, [layers, selectedLayerId]);

  useEffect(() => {
    if (!selectedLayerId) {
      setSelectionVisible(false);
      return;
    }

    if (selectedLayer?.lock) {
      setSelectionVisible(false);
      return;
    }

    setSelectionVisible(true);
  }, [selectedLayer, selectedLayerId]);

  useEffect(() => {
    const node = previewFrameRef.current;
    if (!node) {
      return undefined;
    }

    const updatePreviewWidth = () => {
      const nextWidth = Math.max(320, Math.floor(node.clientWidth));
      setPreviewMaxWidth((current) =>
        current === nextWidth ? current : nextWidth,
      );
    };

    updatePreviewWidth();

    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver(() => {
        updatePreviewWidth();
      });
      observer.observe(node);
      return () => observer.disconnect();
    }

    window.addEventListener("resize", updatePreviewWidth);
    return () => window.removeEventListener("resize", updatePreviewWidth);
  }, []);

  useEffect(() => {
    if (!templateSrc) {
      setRendered(null);
      setIsRendering(false);
      return undefined;
    }

    let active = true;
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }

    debounceRef.current = setTimeout(() => {
      setIsRendering(true);
      setError(null);

      renderMeme(templateSrc, layers, {
        maxPreviewWidth: previewMaxWidth,
        selectedLayerId,
        hideSelectedLayer: selectionVisible && !selectedLayer?.lock,
      })
        .then((result) => {
          if (!active) return;
          drawCanvas(previewCanvasRef.current, result.canvas);
          setRendered(result);
        })
        .catch((renderError) => {
          console.error(renderError);
          if (active) {
            setError(messageOf(renderError) || "Failed to render meme preview.");
          }
        })
        .finally(() => {
          if (active) {
            setIsRendering(false);
          }
        });
    }, 120);

    return () => {
      active = false;
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
      }
    };
  }, [
    templateSrc,
    layers,
    previewMaxWidth,
    selectedLayerId,
    selectedLayer?.lock,
    selectionVisible,
  ]);

  const updateLayer = (layerId: string, patch: Partial<MemeLayer>): void => {
    setLayers((current) =>
      current.map((layer) =>
        layer.id === layerId ? ({ ...layer, ...patch } as MemeLayer) : layer,
      ),
    );
  };

  const selectTemplate = (src: string): void => {
    setError(null);
    setTemplateSrc(src);
  };

  const selectLayer = (layerId: string): void => {
    setSelectedLayerId(layerId);
  };

  const addTextLayer = (): void => {
    const layer = createDefaultTextLayer("NEW TEXT", 0.5);
    layer.fontSize = 48;
    setLayers((current) => [...current, layer]);
    setSelectedLayerId(layer.id);
    setSelectionVisible(true);
  };

  const addStickerLayer = (): void => {
    const layer = createStickerLayer("\u{1F525}");
    setLayers((current) => [...current, layer]);
    setSelectedLayerId(layer.id);
    setSelectionVisible(true);
  };

  const handleTemplateUpload = (file: File | null): void => {
    if (!file) return;

    if (!isValidImage(file)) {
      setError("Please select a valid image file for the template.");
      return;
    }

    if (!isValidSize(file, 20)) {
      setError("Template image is too large. Please use an image under 20MB.");
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      // NOTE (FileReader narrowing): readAsDataURL yields a string; empty
      // results fall back to `null` exactly as the original `|| null` did.
      const result = event.target?.result;
      const src = typeof result === "string" && result ? result : null;
      if (!src) {
        setError(`Failed to read ${file.name}.`);
        return;
      }

      setError(null);
      setCustomTemplate(createCustomTemplate(file, src));
      setTemplateSrc(src);
    };
    reader.onerror = () => {
      setError(`Failed to read ${file.name}.`);
    };
    reader.readAsDataURL(file);
  };

  const handleLayerImage = (file: File | null): void => {
    if (!file) return;

    if (!isValidImage(file)) {
      setError("Please select a valid image file for the layer.");
      return;
    }

    if (!isValidSize(file, 15)) {
      setError("Layer image is too large. Please use an image under 15MB.");
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const result = event.target?.result;
      const src = typeof result === "string" ? result : null;
      const layer = createImageLayer(src, file.name);
      setError(null);
      setLayers((current) => [...current, layer]);
      setSelectedLayerId(layer.id);
      setSelectionVisible(true);
    };
    reader.onerror = () => {
      setError(`Failed to read ${file.name}.`);
    };
    reader.readAsDataURL(file);
  };

  const openTemplateImagePicker = (): void => {
    openFilePicker(templateImageInputRef.current);
  };

  const openLayerImagePicker = (): void => {
    openFilePicker(layerImageInputRef.current);
  };

  const handleTemplateInputChange = (
    event: React.ChangeEvent<HTMLInputElement>,
  ): void => {
    const file = event.target.files?.[0] || null;
    handleTemplateUpload(file);
    event.target.value = "";
  };

  const handleLayerInputChange = (
    event: React.ChangeEvent<HTMLInputElement>,
  ): void => {
    const file = event.target.files?.[0] || null;
    handleLayerImage(file);
    event.target.value = "";
  };

  const removeLayer = (layerId: string): void => {
    setLayers((current) => current.filter((layer) => layer.id !== layerId));
    if (selectedLayerId === layerId) {
      setSelectionVisible(false);
      setSelectedLayerId(null);
    }
  };

  const toggleLayerLock = (layerId: string): void => {
    const target = layers.find((layer) => layer.id === layerId);
    if (!target) return;
    updateLayer(layerId, { lock: !target.lock });
  };

  const handlePreviewPointerDown = ({
    stageX,
    stageY,
    clickedOnEmpty,
  }: WatermarkBackgroundPointerEvent): void => {
    const hit = findHitBound(rendered?.bounds, stageX, stageY);

    if (hit) {
      const hitLayer = layers.find((layer) => layer.id === hit.id) || null;
      setSelectedLayerId(hit.id ?? null);
      setSelectionVisible(!hitLayer?.lock);
      return;
    }

    if (!rendered?.bounds?.length || clickedOnEmpty) {
      setSelectionVisible(false);
    }
  };

  const handleSelectionTransform = ({
    type,
    node,
  }: WatermarkTransformEvent): void => {
    if (
      !selectedLayer ||
      !selectedBound ||
      selectedLayer.lock ||
      !rendered?.canvas
    ) {
      return;
    }

    if (type === "dragEnd") {
      updateLayer(
        selectedLayer.id,
        getDragPositionPatch(node, rendered.canvas),
      );
      return;
    }

    if (type === "transformEnd") {
      updateLayer(
        selectedLayer.id,
        getTransformPatch(node, selectedBound, selectedLayer, rendered.canvas),
      );
      node.scaleX(1);
      node.scaleY(1);
      node.rotation(0);
    }
  };

  const flight = useExportSingleFlight();

  const handleExport = async (format: ImageFormat): Promise<void> => {
    if (!templateSrc || isExporting) return;
    // `isExporting` is one lock for the whole toolbar, so the ref key is
    // global too: the formats stay mutually exclusive, as they already are.
    if (!flight.tryBegin()) return;

    setIsExporting(true);
    setError(null);

    try {
      const result = await renderMeme(templateSrc, layers);
      await downloadCanvas(
        result.exportCanvas,
        `meme_${getTimestamp()}`,
        format,
        format === "webp" ? 0.92 : 0.95,
      );
    } catch (exportError) {
      console.error(exportError);
      setError(messageOf(exportError) || "Failed to export meme.");
    } finally {
      flight.end();
      setIsExporting(false);
    }
  };

  const inputAccept = getImageAcceptAttribute();
  const hasTemplate = Boolean(templateSrc);

  return {
    error,
    hasTemplate,
    preview: {
      hasTemplate,
      previewCanvasRef,
      previewFrameRef,
      rendered,
      selectedBound,
      selectedLayerLocked: Boolean(selectedLayer?.lock),
      selectedPreview: rendered?.selectedLayerCanvas || null,
      selectionVisible,
      isRendering,
      onSelectionTransform: handleSelectionTransform,
      onPreviewPointerDown: handlePreviewPointerDown,
    },
    templateGallery: {
      customTemplate,
      selectedTemplateSrc: templateSrc,
      inputAccept,
      templateImageInputRef,
      onTemplateInputChange: handleTemplateInputChange,
      onOpenTemplateImagePicker: openTemplateImagePicker,
      onSelectTemplate: selectTemplate,
    },
    toolbar: {
      inputAccept,
      layerImageInputRef,
      isExporting,
      onAddTextLayer: addTextLayer,
      onAddStickerLayer: addStickerLayer,
      onExport: handleExport,
      onLayerInputChange: handleLayerInputChange,
      onOpenLayerImagePicker: openLayerImagePicker,
    },
    layersPanel: {
      layers,
      selectedLayer,
      selectedLayerId,
      rangeFields,
      onRemoveLayer: removeLayer,
      onSelectLayer: selectLayer,
      onToggleLayerLock: toggleLayerLock,
      onUpdateLayer: updateLayer,
    },
  };
}

/** Full view-model bag returned by `useMemeEditor`. */
export type MemeGeneratorViewModel = ReturnType<typeof useMemeEditor>;

/** Per-view prop bags derived from the view model (spread into each section). */
export type MemePreviewSectionProps = MemeGeneratorViewModel["preview"];
export type MemeTemplateGalleryProps =
  MemeGeneratorViewModel["templateGallery"];
export type MemeToolbarProps = MemeGeneratorViewModel["toolbar"];
export type MemeLayersPanelProps = MemeGeneratorViewModel["layersPanel"];
