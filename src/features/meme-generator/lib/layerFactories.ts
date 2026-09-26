export type MemeLayerType = "text" | "sticker" | "image";

/**
 * A single meme layer (text, sticker or image). Field set mirrors the runtime
 * object bag produced by the factories and mutated by `updateLayer`; the index
 * signature preserves the original permissive key/value shape while named
 * properties stay typed for reads.
 */
export type MemeLayer = {
  id: string;
  type: MemeLayerType;
  x: number;
  y: number;
  imageSrc?: string | null;
  fileName?: string;
  text?: string;
  maxWidth?: number;
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: number | string;
  letterSpacing?: number;
  lineHeight?: number;
  color?: string;
  strokeColor?: string;
  strokeWidth?: number;
  shadowColor?: string;
  shadowBlur?: number;
  shadowOffsetX?: number;
  shadowOffsetY?: number;
  align?: string;
  autoSize?: boolean;
  backgroundColor?: string;
  backgroundPadding?: number;
  backgroundRadius?: number;
  rotation?: number;
  scale?: number;
  baseWidth?: number;
  opacity?: number;
  lock?: boolean;
  hidden?: boolean;
  [key: string]: string | number | boolean | null | undefined;
};

function createLayerId(): string {
  return `layer-${Math.random().toString(36).slice(2, 9)}`;
}

export function createDefaultTextLayer(
  text = "NEW TEXT",
  y = 0.5,
): MemeLayer {
  return {
    id: createLayerId(),
    type: "text",
    text,
    x: 0.5,
    y,
    maxWidth: 0.82,
    fontFamily: "Impact",
    fontSize: 56,
    fontWeight: 700,
    letterSpacing: 0,
    lineHeight: 1.05,
    color: "#ffffff",
    strokeColor: "#000000",
    strokeWidth: 6,
    shadowColor: "rgba(0,0,0,0.45)",
    shadowBlur: 0,
    shadowOffsetX: 0,
    shadowOffsetY: 0,
    align: "center",
    autoSize: true,
    backgroundColor: "rgba(0,0,0,0)",
    backgroundPadding: 0,
    backgroundRadius: 0,
    rotation: 0,
    scale: 1,
    opacity: 1,
    lock: false,
    hidden: false,
  };
}

export function createStickerLayer(emoji = "\u{1F525}"): MemeLayer {
  return {
    id: createLayerId(),
    type: "sticker",
    text: emoji,
    x: 0.7,
    y: 0.32,
    maxWidth: 0.4,
    fontFamily: '"Apple Color Emoji", "Segoe UI Emoji", sans-serif',
    fontSize: 72,
    fontWeight: 400,
    letterSpacing: 0,
    lineHeight: 1,
    color: "#ffffff",
    strokeColor: "#000000",
    strokeWidth: 0,
    shadowColor: "rgba(0,0,0,0.18)",
    shadowBlur: 8,
    shadowOffsetX: 0,
    shadowOffsetY: 6,
    align: "center",
    autoSize: false,
    backgroundColor: "rgba(0,0,0,0)",
    backgroundPadding: 0,
    backgroundRadius: 0,
    rotation: 0,
    scale: 1,
    opacity: 1,
    lock: false,
    hidden: false,
  };
}

export function createImageLayer(
  src: string | null,
  fileName = "",
): MemeLayer {
  return {
    id: createLayerId(),
    type: "image",
    imageSrc: src,
    fileName,
    x: 0.5,
    y: 0.5,
    scale: 1,
    rotation: 0,
    opacity: 1,
    baseWidth: 0.28,
    shadowColor: "rgba(0,0,0,0.18)",
    shadowBlur: 8,
    shadowOffsetX: 0,
    shadowOffsetY: 4,
    lock: false,
    hidden: false,
  };
}
