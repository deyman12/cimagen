/**
 * Low-level canvas drawing helpers for the watermark drawers (formerly
 * src/utils/watermark/graphicsUtils.js — behavior unchanged, types added).
 */

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function roundedRect(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  context.beginPath();
  context.moveTo(x + radius, y);
  context.arcTo(x + width, y, x + width, y + height, radius);
  context.arcTo(x + width, y + height, x, y + height, radius);
  context.arcTo(x, y + height, x, y, radius);
  context.arcTo(x, y, x + width, y, radius);
  context.closePath();
}

export function fitText(
  context: CanvasRenderingContext2D,
  text: string,
  fontFamily: string,
  weight: number | string,
  targetWidth: number,
  startSize: number,
): number {
  let size = startSize;
  while (size > 10) {
    context.font = `${weight} ${size}px ${fontFamily}`;
    if (context.measureText(text).width <= targetWidth) {
      break;
    }
    size -= 1;
  }
  return size;
}

export function createSeed(text = ""): number {
  return [...text].reduce(
    (total, character) => total + character.charCodeAt(0),
    0,
  );
}

export function noise(seed: number, x: number, y: number): number {
  const value = Math.sin(seed * 12.9898 + x * 78.233 + y * 37.719) * 43758.5453;
  return value - Math.floor(value);
}

export function drawStar(
  context: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  outerRadius: number,
  innerRadius: number,
  fill: string,
): void {
  context.save();
  context.fillStyle = fill;
  context.beginPath();
  for (let index = 0; index < 10; index += 1) {
    const angle = (Math.PI / 5) * index - Math.PI / 2;
    const radius = index % 2 === 0 ? outerRadius : innerRadius;
    const x = centerX + Math.cos(angle) * radius;
    const y = centerY + Math.sin(angle) * radius;
    if (index === 0) {
      context.moveTo(x, y);
    } else {
      context.lineTo(x, y);
    }
  }
  context.closePath();
  context.fill();
  context.restore();
}

export function createLinearGradient(
  context: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  colors: string[],
): CanvasGradient {
  const gradient = context.createLinearGradient(x1, y1, x2, y2);
  const lastIndex = Math.max(colors.length - 1, 1);
  colors.forEach((color, index) => {
    gradient.addColorStop(index / lastIndex, color);
  });
  return gradient;
}

export function createRadialGradient(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  stops: Array<[number, string]>,
): CanvasGradient {
  const gradient = context.createRadialGradient(
    x,
    y,
    radius * 0.1,
    x,
    y,
    radius,
  );
  stops.forEach(([position, color]) => gradient.addColorStop(position, color));
  return gradient;
}
