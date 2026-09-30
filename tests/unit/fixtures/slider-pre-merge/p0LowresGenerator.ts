/**
 * PRE-MERGE FIXTURE — do not edit.
 *
 * Verbatim copy of the lowres-generator before/after slider implementation as it
 * stood at `9c58f80`, the commit Phase 34 replaced with
 * `src/shared/hooks/useBeforeAfterSlider.ts`. Source: `src/features/lowres-generator/hooks/useBeforeAfterSlider.ts`.
 * `tests/unit/slider-dedup.test.ts` replays these against the shared hook.
 */
import { useRef, useState, type PointerEvent as ReactPointerEvent } from "react";

/** Public shape of the before/after slider view-model. */
export type BeforeAfterSliderViewModel = ReturnType<typeof useBeforeAfterSlider>;

export default function useBeforeAfterSlider(initialPosition = 50) {
  // The container is a plain <div> in the preview card; typed accordingly.
  const containerRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);
  const [position, setPosition] = useState<number>(initialPosition);

  const updateFromClientX = (clientX: number): void => {
    const rect = containerRef.current?.getBoundingClientRect();

    if (!rect || !rect.width) {
      return;
    }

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
      onPointerDown: (event: ReactPointerEvent<HTMLElement>) => {
        draggingRef.current = true;
        updateFromClientX(event.clientX);
        event.currentTarget.setPointerCapture?.(event.pointerId);
      },
      onPointerMove: (event: ReactPointerEvent<HTMLElement>) => {
        if (!draggingRef.current) {
          return;
        }

        updateFromClientX(event.clientX);
      },
      onPointerUp: (event: ReactPointerEvent<HTMLElement>) => {
        draggingRef.current = false;
        event.currentTarget.releasePointerCapture?.(event.pointerId);
      },
      onPointerCancel: (event: ReactPointerEvent<HTMLElement>) => {
        draggingRef.current = false;
        event.currentTarget.releasePointerCapture?.(event.pointerId);
      },
    },
  };
}
