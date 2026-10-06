import { useCallback, useEffect, useRef, useState } from "react";
import { useEditHistory } from "../../../shared/hooks/useEditHistory.js";
import { useBeforeUnload } from "../../../shared/hooks/useBeforeUnload.js";
import useImageFileInput from "../../../shared/hooks/useImageFileInput.js";
import { downloadCanvas } from "../../../shared/lib/exportImage.js";
import type { RenderTicket } from "../../../shared/lib/canvasUtils.js";
import useExportSingleFlight from "../../../shared/hooks/useExportSingleFlight.js";
import usePerFormatExportFlag from "../../../shared/hooks/usePerFormatExportFlag.js";
import type { ImageFormat } from "../../../shared/lib/exportTypes.js";
import {
  loadTemplateConfig,
  renderPokemonCard,
  ResizeMethod,
  type CardTemplate,
  type ResizeMethodValue,
} from "../lib/pokemonCardRenderer.js";
import { getImageAcceptAttribute } from "../../../shared/lib/fileValidation.js";

/** Persisted card settings captured per history entry. */
export type PokemonCardHistoryState = {
  title: string;
  description: string;
  templateIndex: number;
  resizeMethod: ResizeMethodValue;
};

/** One localStorage edit-history record (see shared `useEditHistory`). */
export type PokemonCardHistoryEntry = {
  id: string;
  timestamp: number;
  state: PokemonCardHistoryState;
  preview: string | null;
};

export type PokemonCardCreatorViewModel = ReturnType<typeof usePokemonCardCreator>;
export type PokemonCardPreviewCardProps = PokemonCardCreatorViewModel["previewCard"];
export type PokemonCardSettingsCardProps = PokemonCardCreatorViewModel["settingsCard"];
export type PokemonCardExportCardProps = PokemonCardCreatorViewModel["exportCard"];
export type PokemonCardHistoryPanelProps = PokemonCardCreatorViewModel["historyPanel"];

export default function usePokemonCardCreator() {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [imageFilename, setImageFilename] = useState("");
  const [templateIndex, setTemplateIndex] = useState(0);
  const [resizeMethod, setResizeMethod] = useState<ResizeMethodValue>(
    ResizeMethod.AUTO,
  );
  const [templates, setTemplates] = useState<CardTemplate[]>([]);
  const [isRendering, setIsRendering] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const {
    exportingFormats,
    beginExport,
    endExport,
  } = usePerFormatExportFlag();
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const exportCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const { history, saveEntry, deleteEntry, clearHistory, storageWarning } =
    useEditHistory("pokemoncard");
  useBeforeUnload(isDirty);

  useEffect(() => {
    loadTemplateConfig(`${import.meta.env.BASE_URL}images/pocard/template.json`)
      .then(setTemplates)
      .catch((err) => {
        console.error(err);
        setError("Failed to load card templates.");
      });
  }, []);

  const renderCanvases = useCallback(async (ticket: RenderTicket) => {
    if (
      !title.trim() ||
      !description.trim() ||
      !imageSrc ||
      !templates.length ||
      !previewCanvasRef.current ||
      !exportCanvasRef.current
    ) {
      if (ticket.active) setIsRendering(false);
      return;
    }
    setError(null);
    try {
      const solidFontPath = `${import.meta.env.BASE_URL}fonts/pocard/solid.ttf`;
      const descFontPath = `${import.meta.env.BASE_URL}fonts/pocard/desc.ttf`;
      const assetsBasePath = `${import.meta.env.BASE_URL}images/pocard`;
      const canvas = await renderPokemonCard(
        title,
        description,
        imageSrc,
        templateIndex,
        resizeMethod,
        templates,
        solidFontPath,
        descFontPath,
        assetsBasePath,
      );
      if (!ticket.active) return;
      // NOTE (behavior freeze): refs are guaranteed non-null by the guard above
      // and browsers always return a 2D context; the extra `return` keeps the
      // original control flow while satisfying strict null checks.
      [previewCanvasRef.current, exportCanvasRef.current].forEach((target) => {
        if (!target) return;
        const ctx = target.getContext("2d");
        if (!ctx) return;
        target.width = canvas.width;
        target.height = canvas.height;
        ctx.clearRect(0, 0, target.width, target.height);
        ctx.drawImage(canvas, 0, 0);
      });
    } catch (err) {
      console.error(err);
      setError("Failed to generate card. Please try again.");
    } finally {
      if (ticket.active) setIsRendering(false);
    }
  }, [title, description, imageSrc, templateIndex, resizeMethod, templates]);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (!title.trim() || !description.trim() || !imageSrc || !templates.length) {
      setIsRendering(false);
      return undefined;
    }
    // The card's name is the title, so this flag is what keeps
    // `pokemon_card_SQUIRTLE.png` from arriving with PIKACHU's pixels (PG-35) —
    // it has to be raised when the title changes, not when the timer fires.
    setIsRendering(true);
    const ticket: RenderTicket = { active: true };
    debounceRef.current = setTimeout(() => {
      void renderCanvases(ticket);
    }, 220);
    return () => {
      ticket.active = false;
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [
    renderCanvases,
    title,
    description,
    imageSrc,
    templateIndex,
    resizeMethod,
    templates,
  ]);

  useEffect(() => {
    if (title || description || imageSrc) setIsDirty(true);
  }, [title, description, imageSrc, templateIndex, resizeMethod]);

  const fileInput = useImageFileInput({
      acceptPaste: true,
    onError: setError,
    onFileAccepted: (file) => setImageFilename(file.name),
    onImage: (_file, src) => setImageSrc(src),
  });
  const fileInputRef = fileInput.inputRef;

  const removeImage = (): void => {
    setImageSrc(null);
    setImageFilename("");
    fileInput.clearInput();
  };

  const flight = useExportSingleFlight();

  const handleExport = async (format: ImageFormat): Promise<void> => {
    const exportCanvas = exportCanvasRef.current;
    if (
      !title.trim() ||
      !description.trim() ||
      !imageSrc ||
      exportingFormats[format] ||
      !exportCanvas
    )
      return;
    // The per-format state flag only commits after this handler returns, so a
    // same-task second click still reads `undefined` (B13).
    if (!flight.tryBegin(format)) return;
    beginExport(format);
    setError(null);
    try {
      await downloadCanvas(
        exportCanvas,
        `pokemon_card_${title.replace(/\s+/g, "_")}`,
        format,
        format === "webp" ? 0.9 : 0.92,
      );
      saveEntry(
        {
          title,
          description:
            description.slice(0, 50) + (description.length > 50 ? "..." : ""),
          templateIndex,
          resizeMethod,
        },
        exportCanvas.toDataURL("image/webp", 0.2),
      );
      setIsDirty(false);
    } catch (exportError) {
      console.error(exportError);
      // NOTE (behavior freeze): original read `exportError.message` directly;
      // non-Error throws had no message and fell through to the fallback.
      const message =
        exportError instanceof Error ? exportError.message : undefined;
      setError(message || `Failed to export ${format.toUpperCase()} card.`);
    } finally {
      flight.end(format);
      endExport(format);
    }
  };

  const handleRestore = (entry: PokemonCardHistoryEntry): void => {
    setTitle(entry.state.title || "");
    setDescription(entry.state.description || "");
    setTemplateIndex(entry.state.templateIndex || 0);
    setResizeMethod(entry.state.resizeMethod || ResizeMethod.AUTO);
  };

  return {
    exportCanvasRef,
    exportCard: {
      disabled:
        !title.trim() ||
        !description.trim() ||
        !imageSrc ||
        !templates.length ||
        isRendering,
      exportMetadata: [
        ["Template", `${templateIndex + 1}`],
        ["Resize", resizeMethod],
        ["Title", title || "-"],
        ["Image", imageFilename || "-"],
      ] as Array<[string, string]>,
      exportingFormats,
      onExport: handleExport,
    },
    historyPanel: {
      // NOTE: `useEditHistory` is an untyped shared hook; cast its loose
      // `history` to the slice's entry shape for consumers.
      history: history as PokemonCardHistoryEntry[],
      storageWarning,
      onClear: clearHistory,
      onDelete: deleteEntry,
      onRestore: handleRestore,
    },
    pageState: { error },
    previewCard: {
      fileInputRef,
      hasContent: Boolean(title.trim() && description.trim() && imageSrc),
      imageFilename,
      imageSrc,
      inputAccept: getImageAcceptAttribute(),
      isDragging,
      isRendering,
      onImageInputChange: fileInput.onInputChange,
      onDragLeave: (event: React.DragEvent) => {
        event.preventDefault();
        setIsDragging(false);
      },
      onDragOver: (event: React.DragEvent) => {
        event.preventDefault();
        setIsDragging(true);
      },
      onDrop: (event: React.DragEvent) => {
        event.preventDefault();
        setIsDragging(false);
        fileInput.selectFile(event.dataTransfer.files?.[0] || null);
      },
      onOpenImagePicker: fileInput.open,
      onRemoveImage: removeImage,
      previewCanvasRef,
    },
    settingsCard: {
      description,
      onDescriptionChange: setDescription,
      onResizeMethodChange: setResizeMethod,
      onTemplateIndexChange: setTemplateIndex,
      onTitleChange: setTitle,
      resizeMethod,
      templates,
      title,
      templateIndex,
    },
  };
}
