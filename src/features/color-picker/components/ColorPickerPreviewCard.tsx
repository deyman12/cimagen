import { useEffect, useRef, useState } from "react";
import { ImageIcon } from "lucide-react";
import { HIDDEN_INPUT_STYLE } from "../../../shared/lib/hiddenInputStyle.js";
import type { ColorPickerPreviewCardProps } from "../hooks/useColorPicker.js";

/** Display size of the loupe, and how many source pixels it spans. */
const LOUPE_SIZE = 120;
const LOUPE_SPAN = 15;

interface HoverPoint {
  x: number;
  y: number;
}

export default function ColorPickerPreviewCard({
  currentColor,
  fileInputRef,
  fileName,
  hasImage,
  imageSize,
  imageSrc,
  inputAccept,
  onDropFile,
  onImageInputChange,
  onOpenImagePicker,
  onSampleAt,
}: ColorPickerPreviewCardProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const loupeRef = useRef<HTMLCanvasElement | null>(null);
  const [hover, setHover] = useState<HoverPoint | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !imageSrc) return;
    const image = new Image();
    image.onload = () => {
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      canvas.getContext("2d")?.drawImage(image, 0, 0);
    };
    image.src = imageSrc;
  }, [imageSrc]);

  useEffect(() => {
    const loupe = loupeRef.current;
    const main = canvasRef.current;
    if (!loupe || !main || !hover || !imageSize) return;
    const context = loupe.getContext("2d");
    if (!context) return;
    const spanX = Math.min(LOUPE_SPAN, imageSize.width);
    const spanY = Math.min(LOUPE_SPAN, imageSize.height);
    const sx = Math.min(
      Math.max(hover.x - Math.floor(spanX / 2), 0),
      imageSize.width - spanX,
    );
    const sy = Math.min(
      Math.max(hover.y - Math.floor(spanY / 2), 0),
      imageSize.height - spanY,
    );
    context.imageSmoothingEnabled = false;
    context.clearRect(0, 0, LOUPE_SIZE, LOUPE_SIZE);
    context.drawImage(
      main,
      sx,
      sy,
      spanX,
      spanY,
      0,
      0,
      LOUPE_SIZE,
      LOUPE_SIZE,
    );
    // Centre cell outline: the exact pixel the readout names.
    const cellWidth = LOUPE_SIZE / spanX;
    const cellHeight = LOUPE_SIZE / spanY;
    context.strokeStyle = "rgba(255, 255, 255, 0.95)";
    context.lineWidth = 2;
    context.strokeRect(
      (hover.x - sx) * cellWidth,
      (hover.y - sy) * cellHeight,
      cellWidth,
      cellHeight,
    );
  }, [hover, imageSize]);

  const coordsFromEvent = (
    event: React.PointerEvent,
  ): HoverPoint | null => {
    const canvas = canvasRef.current;
    if (!canvas || !imageSize) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    const x = Math.floor(
      ((event.clientX - rect.left) / rect.width) * imageSize.width,
    );
    const y = Math.floor(
      ((event.clientY - rect.top) / rect.height) * imageSize.height,
    );
    return {
      x: Math.max(0, Math.min(imageSize.width - 1, x)),
      y: Math.max(0, Math.min(imageSize.height - 1, y)),
    };
  };

  return (
    <div
      className="rounded-xl border overflow-hidden relative"
      style={{
        borderColor: "var(--border-color)",
        boxShadow: "var(--card-shadow)",
        backgroundColor: "var(--card-bg)",
      }}
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        onDropFile(event.dataTransfer.files?.[0] || null);
      }}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept={inputAccept}
        style={HIDDEN_INPUT_STYLE}
        tabIndex={-1}
        aria-hidden="true"
        onChange={onImageInputChange}
      />

      <div
        className="flex items-center justify-between px-4 py-3 border-b"
        style={{ borderColor: "var(--border-color)" }}
      >
        <span
          className="text-sm font-medium"
          style={{ color: "var(--text-secondary)" }}
        >
          {hasImage ? fileName : "color-picker"}
        </span>
      </div>

      {hasImage && imageSrc ? (
        <div
          className="p-4"
          style={{ backgroundColor: "var(--bg-tertiary)" }}
        >
          <div className="relative w-fit max-w-full mx-auto">
            <canvas
              ref={canvasRef}
              role="img"
              aria-label="Image being sampled. Click or drag to pick the colour under the pointer."
              className="block max-w-full max-h-[520px] w-auto h-auto cursor-crosshair touch-none"
              onPointerDown={(event) => {
                event.currentTarget.setPointerCapture(event.pointerId);
                const point = coordsFromEvent(event);
                if (point) {
                  setHover(point);
                  onSampleAt(point.x, point.y, false);
                }
              }}
              onPointerMove={(event) => {
                const point = coordsFromEvent(event);
                setHover(point);
                if (point && (event.buttons & 1) === 1) {
                  onSampleAt(point.x, point.y, false);
                }
              }}
              onPointerUp={(event) => {
                const point = coordsFromEvent(event);
                if (point) onSampleAt(point.x, point.y, true);
              }}
              onPointerLeave={() => setHover(null)}
            />
            {currentColor && imageSize && (
              <div
                aria-hidden="true"
                className="absolute rounded-full pointer-events-none"
                style={{
                  width: 14,
                  height: 14,
                  left: `${((currentColor.x + 0.5) / imageSize.width) * 100}%`,
                  top: `${((currentColor.y + 0.5) / imageSize.height) * 100}%`,
                  transform: "translate(-50%, -50%)",
                  border: "2px solid #ffffff",
                  boxShadow: "0 0 0 1px rgba(15, 23, 42, 0.55)",
                }}
              />
            )}
            {hover && imageSize && (
              <canvas
                ref={loupeRef}
                width={LOUPE_SIZE}
                height={LOUPE_SIZE}
                aria-hidden="true"
                className="absolute rounded-full pointer-events-none"
                style={{
                  left: `${((hover.x + 0.5) / imageSize.width) * 100}%`,
                  top: `${((hover.y + 0.5) / imageSize.height) * 100}%`,
                  transform: "translate(16px, -50%)",
                  border: "2px solid var(--border-color)",
                  boxShadow: "var(--card-shadow)",
                  backgroundColor: "var(--card-bg)",
                }}
              />
            )}
          </div>
          <p
            className="text-xs text-center mt-3 m-0"
            style={{ color: "var(--text-tertiary)" }}
          >
            Click or drag on the image to sample the colour under the pointer.
          </p>
        </div>
      ) : (
        <button
          type="button"
          onClick={onOpenImagePicker}
          className="w-full flex flex-col items-center justify-center py-24 border-none cursor-pointer"
          style={{ backgroundColor: "var(--bg-tertiary)", color: "inherit" }}
        >
          <ImageIcon
            size={48}
            style={{ color: "var(--text-tertiary)" }}
            className="mb-3 opacity-40"
          />
          <p className="text-sm m-0" style={{ color: "var(--text-tertiary)" }}>
            Upload an image to pick colors from it
          </p>
        </button>
      )}
    </div>
  );
}
