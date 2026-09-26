import { useEffect, useMemo, useRef } from "react";
import type {
  MouseEvent as ReactMouseEvent,
  RefObject,
  TouchEvent as ReactTouchEvent,
  WheelEvent as ReactWheelEvent,
} from "react";
import {
  getPinchZoomDelta,
  getTouchDistance,
  normalizeOffsetDelta,
} from "../lib/cropMath.js";
import { WHEEL_ZOOM_STEP } from "../lib/cropConstants.js";
import type { CropPreviewResult } from "../lib/cropRenderer.js";

/** Handlers spread onto the preview <div>. */
export interface CropInteractionHandlers {
  onMouseDown: (event: ReactMouseEvent<HTMLDivElement>) => void;
  onMouseMove: (event: ReactMouseEvent<HTMLDivElement>) => void;
  onMouseUp: () => void;
  onMouseLeave: () => void;
  onTouchStart: (event: ReactTouchEvent<HTMLDivElement>) => void;
  onTouchMove: (event: ReactTouchEvent<HTMLDivElement>) => void;
  onTouchEnd: (event: ReactTouchEvent<HTMLDivElement>) => void;
  // NOTE (latent no-op preserved from the original): wheel zoom is wired via a
  // native addEventListener("wheel"), so the hook never returns onWheel. The
  // page still passes interactionHandlers.onWheel to <div onWheel>; it stays
  // undefined at runtime. Kept as an optional field to avoid changing UX.
  onWheel?: (event: ReactWheelEvent<HTMLDivElement>) => void;
}

interface UseCropInteractionsParams {
  previewCanvasRef: RefObject<HTMLCanvasElement | null>;
  previewInfo: CropPreviewResult | null;
  adjustZoom: (delta: number) => void;
  updateOffsets: (offsetXDelta: number, offsetYDelta: number) => void;
}

export default function useCropInteractions({
  previewCanvasRef,
  previewInfo,
  adjustZoom,
  updateOffsets,
}: UseCropInteractionsParams): CropInteractionHandlers {
  const dragStateRef = useRef<{ x: number; y: number } | null>(null);
  const pinchStateRef = useRef<{ distance: number } | null>(null);

  const applyDrag = (deltaX: number, deltaY: number): void => {
    const rect = previewCanvasRef.current?.getBoundingClientRect();
    const nextOffset = normalizeOffsetDelta(deltaX, deltaY, rect);
    updateOffsets(nextOffset.offsetX, nextOffset.offsetY);
  };

  const clearInteraction = (): void => {
    dragStateRef.current = null;
    pinchStateRef.current = null;
  };

  useEffect(() => {
    const target = previewCanvasRef.current;

    if (!target || !previewInfo) {
      return undefined;
    }

    const handleWheel = (event: WheelEvent): void => {
      event.preventDefault();

      const direction = event.deltaY > 0 ? 1 : -1;
      const intensity = Math.min(
        1.4,
        Math.max(0.5, Math.abs(event.deltaY) / 120),
      );

      adjustZoom(direction * WHEEL_ZOOM_STEP * intensity);
    };

    target.addEventListener("wheel", handleWheel, { passive: false });

    return () => {
      target.removeEventListener("wheel", handleWheel);
    };
  }, [adjustZoom, previewCanvasRef, previewInfo]);

  const handlers = useMemo<CropInteractionHandlers>(
    () => ({
      onMouseDown: (event) => {
        if (!previewInfo) return;
        dragStateRef.current = { x: event.clientX, y: event.clientY };
      },
      onMouseMove: (event) => {
        if (!dragStateRef.current || !previewInfo) return;

        const deltaX = event.clientX - dragStateRef.current.x;
        const deltaY = event.clientY - dragStateRef.current.y;
        dragStateRef.current = { x: event.clientX, y: event.clientY };
        applyDrag(deltaX, deltaY);
      },
      onMouseUp: clearInteraction,
      onMouseLeave: clearInteraction,
      onTouchStart: (event) => {
        if (!previewInfo) return;

        if (event.touches.length === 2) {
          pinchStateRef.current = {
            distance: getTouchDistance(event.touches),
          };
          dragStateRef.current = null;
          return;
        }

        if (event.touches.length === 1) {
          // NOTE: index read is guarded by the preceding length check.
          const touch = event.touches[0]!;
          dragStateRef.current = { x: touch.clientX, y: touch.clientY };
        }
      },
      onTouchMove: (event) => {
        if (!previewInfo) return;

        if (event.touches.length === 2) {
          event.preventDefault();
          const nextDistance = getTouchDistance(event.touches);
          if (pinchStateRef.current?.distance) {
            adjustZoom(
              getPinchZoomDelta(nextDistance - pinchStateRef.current.distance),
            );
          }
          pinchStateRef.current = { distance: nextDistance };
          dragStateRef.current = null;
          return;
        }

        if (event.touches.length === 1 && dragStateRef.current) {
          event.preventDefault();
          const nextTouch = event.touches[0]!;
          const deltaX = nextTouch.clientX - dragStateRef.current.x;
          const deltaY = nextTouch.clientY - dragStateRef.current.y;
          dragStateRef.current = { x: nextTouch.clientX, y: nextTouch.clientY };
          applyDrag(deltaX, deltaY);
        }
      },
      onTouchEnd: (event) => {
        if (event.touches.length === 1) {
          // NOTE: index read is guarded by the preceding length check.
          const touch = event.touches[0]!;
          dragStateRef.current = { x: touch.clientX, y: touch.clientY };
          pinchStateRef.current = null;
          return;
        }

        clearInteraction();
      },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [previewInfo, updateOffsets],
  );

  return handlers;
}
