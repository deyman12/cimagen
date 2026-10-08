import { useRef, type PointerEvent as ReactPointerEvent } from "react";
import { Trash2 } from "lucide-react";
import {
  moveManualRegion,
  resizeManualRegion,
} from "../lib/manualRegionGeometry.js";

/**
 * One draggable, resizable blur region in the DOM-% overlay (QR-1).
 *
 * DEC-Q4-3 sanctions this overlay shape explicitly: the boxes stay positioned
 * by percentage over the canvas, and dragging writes a normalized rect back
 * into the hook's state. The canvas pipeline is untouched — this component only
 * edits the `x/y/width/height` the existing blur already reads.
 *
 * Two gestures share the box: dragging the body moves it, dragging the corner
 * handle resizes it. A third (a plain click, no drag) toggles a detected face's
 * blur — the pre-QR-1 behaviour, kept via a movement threshold.
 */
export interface EditableRegionOverlayProps {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  kind: "detected" | "manual";
  active: boolean;
  label: string;
  focused: boolean;
  getBounds: () => DOMRect | null;
  onFocusChange: (id: string | null) => void;
  onEdit: (rect: { x: number; y: number; width: number; height: number }) => void;
  onToggle?: () => void;
  onRemove?: () => void;
}

/** Pixels of travel before a click becomes a drag (keeps toggle-on-click). */
const MOVE_THRESHOLD_PX = 4;

interface DragSession {
  mode: "move" | "resize";
  startX: number;
  startY: number;
  origin: { x: number; y: number; width: number; height: number };
  bounds: DOMRect;
  moved: boolean;
}

export default function EditableRegionOverlay({
  id,
  x,
  y,
  width,
  height,
  kind,
  active,
  label,
  focused,
  getBounds,
  onFocusChange,
  onEdit,
  onToggle,
  onRemove,
}: EditableRegionOverlayProps) {
  const dragRef = useRef<DragSession | null>(null);
  const hitPadding = kind === "manual" ? 8 : 10;

  // Called from within an event handler, never during render, so writing
  // dragRef here is safe (the same shape as the shared slider hook's
  // updateFromClientX).
  const startSession = (
    mode: "move" | "resize",
    event: ReactPointerEvent<HTMLElement>,
  ): void => {
    // The box sits inside the before/after slider's pointer surface; stopping
    // propagation here is what lets a drag move the region instead of the slider.
    event.stopPropagation();
    const bounds = getBounds();
    if (!bounds || !bounds.width || !bounds.height) {
      return;
    }

    dragRef.current = {
      mode,
      startX: event.clientX,
      startY: event.clientY,
      origin: { x, y, width, height },
      bounds,
      moved: false,
    };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  const onBodyDown = (event: ReactPointerEvent<HTMLElement>): void => {
    startSession("move", event);
  };

  const onHandleDown = (event: ReactPointerEvent<HTMLElement>): void => {
    startSession("resize", event);
  };

  const move = (event: ReactPointerEvent<HTMLElement>): void => {
    const session = dragRef.current;
    if (!session) {
      return;
    }

    const dxPx = event.clientX - session.startX;
    const dyPx = event.clientY - session.startY;
    if (!session.moved && Math.hypot(dxPx, dyPx) < MOVE_THRESHOLD_PX) {
      return;
    }
    session.moved = true;

    const dx = dxPx / session.bounds.width;
    const dy = dyPx / session.bounds.height;
    const next =
      session.mode === "resize"
        ? resizeManualRegion(session.origin, dx, dy)
        : moveManualRegion(session.origin, dx, dy);

    onEdit({
      x: next.x,
      y: next.y,
      width: next.width,
      height: next.height,
    });
  };

  const end = (event: ReactPointerEvent<HTMLElement>): void => {
    const session = dragRef.current;
    dragRef.current = null;
    event.currentTarget.releasePointerCapture?.(event.pointerId);
    event.stopPropagation();

    if (session && !session.moved && session.mode === "move") {
      onToggle?.();
    }
  };

  const accent = kind === "manual" ? "#a855f7" : active ? "#38bdf8" : "#ef4444";
  const fill =
    kind === "manual"
      ? "rgba(168, 85, 247, 0.16)"
      : active
        ? "rgba(56, 189, 248, 0.14)"
        : "rgba(239, 68, 68, 0.12)";

  return (
    <div
      role="button"
      tabIndex={0}
      title={
        kind === "manual"
          ? "Drag to move, corner to resize, Delete to remove"
          : "Click to toggle blur for this face"
      }
      aria-label={
        kind === "manual"
          ? `Manual blur area ${label}`
          : `Face ${label}, ${active ? "blurring" : "excluded"}`
      }
      onMouseEnter={() => onFocusChange(id)}
      onMouseLeave={() => onFocusChange(null)}
      onFocus={() => onFocusChange(id)}
      onBlur={() => onFocusChange(null)}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onToggle?.();
        } else if ((event.key === "Delete" || event.key === "Backspace") && kind === "manual") {
          event.preventDefault();
          onRemove?.();
        }
      }}
      onPointerDown={onBodyDown}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
      data-region-kind={kind}
      className="absolute cursor-move touch-none outline-none"
      style={{
        left: `calc(${x * 100}% - ${hitPadding}px)`,
        top: `calc(${y * 100}% - ${hitPadding}px)`,
        width: `calc(${width * 100}% + ${hitPadding * 2}px)`,
        height: `calc(${height * 100}% + ${hitPadding * 2}px)`,
        minWidth: `${hitPadding * 2 + 20}px`,
        minHeight: `${hitPadding * 2 + 20}px`,
        backgroundColor: "transparent",
        zIndex: focused ? 3 : 2,
      }}
    >
      <span
        className="absolute px-2 py-0.5 rounded-md text-[11px] font-semibold text-white select-none"
        style={{
          top: 0,
          left: `${hitPadding}px`,
          backgroundColor: accent,
        }}
      >
        {label}
      </span>

      <span
        className="absolute rounded-md border-2"
        style={{
          inset: `${hitPadding}px`,
          borderColor: accent,
          backgroundColor: fill,
          boxShadow: focused
            ? `0 0 0 3px ${kind === "manual" ? "rgba(168,85,247,0.25)" : active ? "rgba(56,189,248,0.25)" : "rgba(239,68,68,0.2)"}`
            : "none",
        }}
      />

      <span
        role="button"
        tabIndex={-1}
        aria-hidden="true"
        data-region-handle=""
        onPointerDown={onHandleDown}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
        className="absolute rounded-full border-2 cursor-nwse-resize"
        style={{
          right: `${hitPadding - 6}px`,
          bottom: `${hitPadding - 6}px`,
          width: 14,
          height: 14,
          borderColor: accent,
          backgroundColor: "#fff",
          touchAction: "none",
        }}
      />

      {kind === "manual" && (
        <button
          type="button"
          aria-label={`Remove manual blur area ${label}`}
          onPointerDown={(event) => event.stopPropagation()}
          onClick={(event) => {
            event.stopPropagation();
            onRemove?.();
          }}
          className="absolute flex items-center justify-center rounded-full text-white"
          style={{
            top: 0,
            right: `${hitPadding}px`,
            width: 20,
            height: 20,
            backgroundColor: accent,
          }}
        >
          <Trash2 size={12} />
        </button>
      )}
    </div>
  );
}
