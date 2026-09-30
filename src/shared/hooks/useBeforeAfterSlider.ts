import { useRef, useState, type PointerEvent as ReactPointerEvent } from "react";

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * The before/after reveal slider: percentage position plus the pointer wiring a
 * preview container can spread straight onto its element.
 *
 * Six features used to carry their own copy of this (background-remover,
 * face-blur, image-to-line-art, image-to-pixel, image-upscaler,
 * lowres-generator). They differed only in spelling — `clamp()` vs inline
 * `Math.min/max`, one shared exit handler vs two closures, type annotations —
 * except for the release call: three copies wrote `event.currentTarget.…` and
 * threw on a nullish event or target, three no-opped. This is the no-op shape,
 * which behaves like all six on every input React actually dispatches.
 */
export default function useBeforeAfterSlider(initialPosition = 50) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);
  const [position, setPosition] = useState<number>(initialPosition);

  const updateFromClientX = (clientX: number): void => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || !rect.width) return;

    setPosition(clamp(((clientX - rect.left) / rect.width) * 100, 0, 100));
  };

  const handlePointerDown = (
    event: ReactPointerEvent<HTMLElement>,
  ): void => {
    draggingRef.current = true;
    updateFromClientX(event.clientX);
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  const handlePointerMove = (
    event: ReactPointerEvent<HTMLElement>,
  ): void => {
    if (!draggingRef.current) return;
    updateFromClientX(event.clientX);
  };

  const stopDragging = (
    event?: ReactPointerEvent<HTMLElement>,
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

export type BeforeAfterSliderViewModel = ReturnType<typeof useBeforeAfterSlider>;
