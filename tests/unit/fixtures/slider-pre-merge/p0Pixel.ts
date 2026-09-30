/**
 * PRE-MERGE FIXTURE — do not edit.
 *
 * Verbatim copy of the image-to-pixel before/after slider implementation as it
 * stood at `9c58f80`, the commit Phase 34 replaced with
 * `src/shared/hooks/useBeforeAfterSlider.ts`. Source: `src/features/image-to-pixel/hooks/usePixelPreview.ts`.
 * `tests/unit/slider-dedup.test.ts` replays these against the shared hook.
 */
import { useRef, useState } from "react";

export default function useBeforeAfterSlider(initialPosition = 50) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);
  const [position, setPosition] = useState(initialPosition);

  const updateFromClientX = (clientX: number): void => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || !rect.width) return;

    const nextPosition = Math.min(
      100,
      Math.max(0, ((clientX - rect.left) / rect.width) * 100),
    );
    setPosition(nextPosition);
  };

  return {
    containerRef,
    position,
    sliderHandlers: {
      onPointerDown: (event: React.PointerEvent<HTMLDivElement>) => {
        draggingRef.current = true;
        updateFromClientX(event.clientX);
        event.currentTarget.setPointerCapture?.(event.pointerId);
      },
      onPointerMove: (event: React.PointerEvent<HTMLDivElement>) => {
        if (!draggingRef.current) return;
        updateFromClientX(event.clientX);
      },
      onPointerUp: (event: React.PointerEvent<HTMLDivElement>) => {
        draggingRef.current = false;
        event.currentTarget.releasePointerCapture?.(event.pointerId);
      },
      onPointerCancel: (event: React.PointerEvent<HTMLDivElement>) => {
        draggingRef.current = false;
        event.currentTarget.releasePointerCapture?.(event.pointerId);
      },
    },
  };
}
