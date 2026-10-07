import {
  drawSpacedText,
  widestSpacedWidth,
  wrapTextToWidth,
} from "../../../shared/lib/canvasUtils.js";
import { getRotatedBound, type MemeBound } from "./previewScaling.js";
import type { MemeLayer } from "./layerFactories.js";

function fitFontSize(
  context: CanvasRenderingContext2D,
  layer: MemeLayer,
  canvasWidth: number,
): number {
  if (!layer.autoSize) {
    // NOTE (behavior freeze): the original returned `layer.fontSize` verbatim;
    // text/sticker layers always define it, so the cast preserves the (never
    // hit) `undefined` path exactly rather than substituting a default.
    return layer.fontSize as number;
  }

  let size = layer.fontSize || 54;

  while (size > 14) {
    context.font = `${layer.fontWeight || 700} ${size}px ${layer.fontFamily || "Impact"}`;
    const lines = wrapTextToWidth(
      context,
      layer.text || "",
      canvasWidth * (layer.maxWidth || 0.88),
      layer.letterSpacing || 0,
    );
    const widest = widestSpacedWidth(
      context,
      lines,
      layer.letterSpacing || 0,
    );

    if (widest <= canvasWidth * (layer.maxWidth || 0.88)) {
      break;
    }

    size -= 2;
  }

  return size;
}

function getTextAnchorX(align: string, widest: number): number {
  if (align === "left") {
    return -widest / 2;
  }

  if (align === "right") {
    return widest / 2;
  }

  return 0;
}

export function drawTextLayer(
  context: CanvasRenderingContext2D,
  layer: MemeLayer,
  canvasWidth: number,
  canvasHeight: number,
): MemeBound | null {
  if (!layer.text?.trim()) {
    return null;
  }

  const baseFontSize = fitFontSize(context, layer, canvasWidth);
  const fontSize = Math.max(12, baseFontSize * (layer.scale || 1));
  const centerX = (layer.x ?? 0.5) * canvasWidth;
  const centerY = (layer.y ?? 0.5) * canvasHeight;
  const letterSpacing = layer.letterSpacing || 0;

  context.save();
  context.font = `${layer.fontWeight || 700} ${fontSize}px ${layer.fontFamily || "Impact"}`;
  context.textBaseline = "top";
  context.fillStyle = layer.color || "#ffffff";
  context.strokeStyle = layer.strokeColor || "#000000";
  context.lineWidth = layer.strokeWidth || 0;
  context.lineJoin = "round";
  context.shadowColor = layer.shadowColor || "transparent";
  context.shadowBlur = layer.shadowBlur || 0;
  context.shadowOffsetX = layer.shadowOffsetX || 0;
  context.shadowOffsetY = layer.shadowOffsetY || 0;
  context.globalAlpha = layer.opacity ?? 1;

  const lines = wrapTextToWidth(
    context,
    layer.text || "",
    canvasWidth * (layer.maxWidth || 0.88),
    letterSpacing,
  );
  const lineHeight = fontSize * (layer.lineHeight || 1.05);
  const widest = widestSpacedWidth(context, lines, letterSpacing);
  const boxPadding = layer.backgroundPadding || 0;
  const totalHeight = lines.length * lineHeight;
  const originY = -totalHeight / 2;

  context.translate(centerX, centerY);
  context.rotate(((layer.rotation || 0) * Math.PI) / 180);

  if (layer.backgroundColor && layer.backgroundColor !== "rgba(0,0,0,0)") {
    const boxWidth = widest + boxPadding * 2;
    const boxHeight = totalHeight + boxPadding * 2;
    const radius = layer.backgroundRadius || 0;
    const boxX = -widest / 2 - boxPadding;
    const boxY = originY - boxPadding;
    context.fillStyle = layer.backgroundColor;
    context.beginPath();
    context.moveTo(boxX + radius, boxY);
    context.arcTo(
      boxX + boxWidth,
      boxY,
      boxX + boxWidth,
      boxY + boxHeight,
      radius,
    );
    context.arcTo(
      boxX + boxWidth,
      boxY + boxHeight,
      boxX,
      boxY + boxHeight,
      radius,
    );
    context.arcTo(boxX, boxY + boxHeight, boxX, boxY, radius);
    context.arcTo(boxX, boxY, boxX + boxWidth, boxY, radius);
    context.closePath();
    context.fill();
    context.fillStyle = layer.color || "#ffffff";
  }

  lines.forEach((line, index) => {
    drawSpacedText(
      context,
      line,
      getTextAnchorX(layer.align || "center", widest),
      originY + index * lineHeight,
      letterSpacing,
      layer.align || "center",
    );
  });

  context.restore();
  return getRotatedBound(
    centerX,
    centerY,
    widest + boxPadding * 2,
    totalHeight + boxPadding * 2,
    layer.rotation || 0,
  );
}
