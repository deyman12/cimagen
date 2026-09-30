/**
 * PRE-MERGE FIXTURE — do not edit.
 *
 * Verbatim copy of the face-blur before/after slider implementation as it
 * stood at `9c58f80`, the commit Phase 34 replaced with
 * `src/shared/hooks/useBeforeAfterSlider.ts`. Source: `src/features/face-blur/hooks/useBeforeAfterSlider.ts`.
 * `tests/unit/slider-dedup.test.ts` replays these against the shared hook.
 */
import { useRef, useState } from "react";

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export type BeforeAfterSliderViewModel = ReturnType<typeof useBeforeAfterSlider>;

export default function useBeforeAfterSlider(initialPosition = 50) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);
  const [position, setPosition] = useState(initialPosition);

  const updateFromClientX = (clientX: number): void => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || !rect.width) return;

    setPosition(clamp(((clientX - rect.left) / rect.width) * 100, 0, 100));
  };

  const handlePointerDown = (
    event: React.PointerEvent<HTMLDivElement>,
  ): void => {
    draggingRef.current = true;
    updateFromClientX(event.clientX);
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  const handlePointerMove = (
    event: React.PointerEvent<HTMLDivElement>,
  ): void => {
    if (!draggingRef.current) return;
    updateFromClientX(event.clientX);
  };

  const stopDragging = (
    event?: React.PointerEvent<HTMLDivElement>,
  ): void => {
    draggingRef.current = false;
    event?.currentTarget?.releasePointerCapture?.(event.pointerId);
  };

  return {
    containerRef,
    position,
    sliderHandlers: {
      onPointerDown: handlePointerDown,
      onPointerMove: handlePointerMove,
      onPointerUp: stopDragging,
      onPointerCancel: stopDragging,
    },
  };
}
