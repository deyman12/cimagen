/**
 * Shared event/node shapes for `WatermarkSelectionOverlay`, which is consumed by
 * BOTH the meme-generator and watermark-tool slices. Only type-only exports.
 */

/** Structural subset of a Konva node the overlay hands to transform callbacks. */
export type KonvaTransformNode = {
  x: (value?: number) => number;
  y: (value?: number) => number;
  width: (value?: number) => number;
  height: (value?: number) => number;
  scaleX: (value?: number) => number;
  scaleY: (value?: number) => number;
  rotation: (value?: number) => number;
};

/** Center-alignment guides rendered as dashed lines over the selection box. */
export type WatermarkSelectionGuides = {
  vertical?: number | null;
  horizontal?: number | null;
} | null;

export type WatermarkTransformType =
  | "dragMove"
  | "dragEnd"
  | "transform"
  | "transformEnd";

export type WatermarkTransformEvent = {
  type: WatermarkTransformType;
  node: KonvaTransformNode;
};

export type WatermarkBackgroundPointerEvent = {
  stageX: number;
  stageY: number;
  clickedOnEmpty: boolean;
};
