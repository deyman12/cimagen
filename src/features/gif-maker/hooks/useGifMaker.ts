import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useBeforeUnload } from "../../../shared/hooks/useBeforeUnload.js";
import { downloadBlob, stripExtension } from "../../../shared/lib/exportImage.js";
import type { RenderTicket } from "../../../shared/lib/canvasUtils.js";
import { loadImageElement } from "../../../shared/lib/canvasUtils.js";
import useExportSingleFlight from "../../../shared/hooks/useExportSingleFlight.js";
import useImageFileInput from "../../../shared/hooks/useImageFileInput.js";
import {
  getImageAcceptAttribute,
  validateImageFiles,
} from "../../../shared/lib/fileValidation.js";
import {
  GIF_SIZE_OPTIONS,
  MAX_GIF_FRAMES,
  drawGifFrame,
  encodeGif,
  gifOutputSize,
  type GifFramePixels,
} from "../lib/gifMaker.js";

export interface GifFrameItem {
  id: number;
  src: string;
  filename: string;
}

export type GifMakerViewModel = ReturnType<typeof useGifMaker>;
export type GifPreviewCardProps = GifMakerViewModel["previewCard"];
export type GifSettingsCardProps = GifMakerViewModel["settingsCard"];
export type GifExportCardProps = GifMakerViewModel["exportCard"];

export default function useGifMaker() {
  const [frames, setFrames] = useState<GifFrameItem[]>([]);
  const [delayMs, setDelayMs] = useState(300);
  const [sizeId, setSizeId] = useState("original");
  const [loop, setLoop] = useState(true);
  const [firstFrameSize, setFirstFrameSize] = useState<{
    width: number;
    height: number;
  } | null>(null);
  const [isRendering, setIsRendering] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const workCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const nextIdRef = useRef(1);
  const flight = useExportSingleFlight();

  useBeforeUnload(isDirty);

  const sizeOption =
    GIF_SIZE_OPTIONS.find((entry) => entry.id === sizeId) || GIF_SIZE_OPTIONS[0]!;
  const outputSize = useMemo(
    () =>
      firstFrameSize
        ? gifOutputSize(firstFrameSize.width, firstFrameSize.height, sizeOption.maxEdge)
        : null,
    [firstFrameSize, sizeOption],
  );

  const addItems = useCallback((items: GifFrameItem[]) => {
    if (items.length > 0) setFrames((current) => [...current, ...items]);
  }, []);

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
        const room = MAX_GIF_FRAMES - frames.length;
        if (room <= 0) {
          setError(`A GIF holds at most ${MAX_GIF_FRAMES} frames.`);
          return;
        }
        const accepted = list.slice(0, room);
        // Like the collage maker's queue, this picker reads by hand: the
        // shared reader serves the single-file hook, which has no shape
        // for an appending multi-file queue.
        const items: GifFrameItem[] = [];
        for (const file of accepted) {
          const src = await new Promise<string | null>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = (event) => {
              const result = event.target?.result;
              resolve(typeof result === "string" ? result : null);
            };
            reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
            reader.readAsDataURL(file);
          });
          if (!src) continue;
          items.push({ id: nextIdRef.current, src, filename: file.name });
          nextIdRef.current += 1;
        }
        addItems(items);
        if (list.length > accepted.length) {
          setError(
            `Only the first ${room} image${room === 1 ? "" : "s"} fit — a GIF holds at most ${MAX_GIF_FRAMES} frames.`,
          );
        }
      } catch (readError) {
        console.error(readError);
        setError("Failed to read one of those files. Please try again.");
      }
    },
    [frames.length, addItems],
  );

  // The queue above is multi-file, which the shared single-file hook
  // cannot serve; the hook's instance here is the paste door (and a
  // one-frame picker), adding a pasted image to the same queue.
  const frameFileInput = useImageFileInput({
    acceptPaste: true,
    onError: setError,
    onImage: (file, src) => {
      if (!src) return;
      if (frames.length >= MAX_GIF_FRAMES) {
        setError(`A GIF holds at most ${MAX_GIF_FRAMES} frames.`);
        return;
      }
      addItems([{ id: nextIdRef.current, src, filename: file.name }]);
      nextIdRef.current += 1;
    },
  });

  const removeFrame = (id: number): void => {
    setFrames((current) => current.filter((item) => item.id !== id));
  };

  const clearFrames = (): void => {
    setFrames([]);
    setError(null);
  };

  // Track the first frame's own size: it sets the GIF's shape.
  useEffect(() => {
    const first = frames[0];
    if (!first) {
      setFirstFrameSize(null);
      return undefined;
    }
    let active = true;
    loadImageElement(first.src)
      .then((image) => {
        if (active) {
          setFirstFrameSize({
            width: image.naturalWidth,
            height: image.naturalHeight,
          });
        }
      })
      .catch(() => {
        if (active) setFirstFrameSize(null);
      });
    return () => {
      active = false;
    };
  }, [frames]);

  const renderPreview = useCallback(
    async (ticket: RenderTicket) => {
      if (!previewCanvasRef.current || frames.length === 0 || !outputSize) {
        if (ticket.active) setIsRendering(false);
        return;
      }
      setError(null);
      try {
        if (!ticket.active) return;
        await drawGifFrame(previewCanvasRef.current, frames[0]!.src, outputSize);
      } catch (renderError) {
        console.error(renderError);
        setError(
          (renderError instanceof Error ? renderError.message : undefined) ||
            "Failed to render the GIF preview.",
        );
      } finally {
        if (ticket.active) setIsRendering(false);
      }
    },
    [frames, outputSize],
  );

  useEffect(() => {
    if (frames.length === 0 || !outputSize) {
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
  }, [frames, outputSize, renderPreview]);

  useEffect(() => {
    if (frames.length > 0) setIsDirty(true);
  }, [frames, delayMs, sizeId, loop]);

  const handleExport = async (): Promise<void> => {
    if (frames.length === 0 || isExporting || !outputSize) return;
    if (!flight.tryBegin("gif")) return;
    setIsExporting(true);
    setError(null);
    try {
      const workCanvas =
        workCanvasRef.current || document.createElement("canvas");
      const pixels: GifFramePixels[] = [];
      for (const frame of frames) {
        await drawGifFrame(workCanvas, frame.src, outputSize);
        const context = workCanvas.getContext("2d");
        if (!context) throw new Error("Unable to acquire 2D canvas context.");
        const imageData = context.getImageData(
          0,
          0,
          workCanvas.width,
          workCanvas.height,
        );
        pixels.push({
          data: imageData.data,
          width: imageData.width,
          height: imageData.height,
        });
      }
      const blob = await encodeGif(pixels, delayMs, loop);
      const base = frames[0] ? stripExtension(frames[0].filename) : "animation";
      downloadBlob(blob, `${base || "animation"}.gif`);
      setIsDirty(false);
    } catch (exportError) {
      console.error(exportError);
      setError(
        (exportError instanceof Error ? exportError.message : undefined) ||
          "Failed to encode the GIF.",
      );
    } finally {
      flight.end("gif");
      setIsExporting(false);
    }
  };

  return {
    exportCard: {
      disabled: frames.length === 0 || isRendering || isExporting,
      exportMetadata: [
        ["Frames", String(frames.length)],
        ["Frame delay", `${delayMs}ms`],
        [
          "Output size",
          outputSize ? `${outputSize.width} × ${outputSize.height}` : "-",
        ],
        ["Loop", loop ? "Forever" : "Play once"],
      ] as Array<[string, string]>,
      isExporting,
      onExport: handleExport,
    },
    pageState: { error },
    previewCard: {
      fileInputRef: inputRef,
      frames,
      hasFrames: frames.length > 0,
      inputAccept: getImageAcceptAttribute(),
      isRendering,
      maxFrames: MAX_GIF_FRAMES,
      onAddFiles: addFiles,
      onImageInputChange: (event: React.ChangeEvent<HTMLInputElement>) => {
        void addFiles(event.target.files);
        event.target.value = "";
      },
      onOpenImagePicker: () => inputRef.current?.click(),
      onRemoveFrame: removeFrame,
      pasteInputRef: frameFileInput.inputRef,
      onPasteInputChange: frameFileInput.onInputChange,
      previewCanvasRef,
    },
    settingsCard: {
      delayMs,
      frameCount: frames.length,
      loop,
      onClearFrames: clearFrames,
      onDelayChange: setDelayMs,
      onLoopChange: setLoop,
      onSizeChange: setSizeId,
      sizeId,
      sizes: GIF_SIZE_OPTIONS,
    },
  };
}
