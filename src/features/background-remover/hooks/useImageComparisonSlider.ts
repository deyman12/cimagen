import { useRef, useState } from "react";
import type React from "react";

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export type ImageComparisonSliderState = ReturnType<
  typeof useImageComparisonSlider
>;

export default function useImageComparisonSlider(initialPosition = 50) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);
  const [position, setPosition] = useState(initialPosition);

  const updateFromClientX = (clientX: number): void => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || !rect.width) return;

    const nextPosition = clamp(
      ((clientX - rect.left) / rect.width) * 100,
      0,
      100,
    );
    setPosition(nextPosition);
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>): void => {
    draggingRef.current = true;
    updateFromClientX(event.clientX);
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>): void => {
    if (!draggingRef.current) return;
    updateFromClientX(event.clientX);
  };

  const stopDragging = (event?: React.PointerEvent<HTMLDivElement>): void => {
    draggingRef.current = false;
    // NOTE: `if (event)` guard keeps the original optional-chain semantics
    // (`event?.currentTarget?.releasePointerCapture?.(event.pointerId)`),
    // which TS cannot narrow for the argument access.
    if (event) {
      event.currentTarget?.releasePointerCapture?.(event.pointerId);
    }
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
