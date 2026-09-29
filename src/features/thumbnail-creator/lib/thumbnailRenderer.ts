/**
 * Thumbnail canvas renderer (formerly src/utils/thumbnailRenderer.js — algorithm
 * unchanged). Port of createimg.py: 800x400 canvas, Space Grotesk, word-wrapped
 * centered text. The exported `renderThumbnail` keeps the original positional
 * (canvas, text, bgColor) signature because the source never used a destructured
 * options object; per the "mirror the JS params exactly" rule no options interface
 * is introduced. The optional 4th `scale` argument (B8-2) is an additive preview
 * knob, not a restyle of the positional signature.
 */
import { loadFont } from "../../../shared/lib/fontLoader.js";

const BASE = import.meta.env.BASE_URL;
const WIDTH = 800;
const HEIGHT = 400;
const TEXT_COLOR = "#94a3b8";
const FONT_SIZE = 48;
/** Preview upscale cap: 2x is already beyond what the CSS box can resolve. */
const MAX_RENDER_SCALE = 2;

/**
 * Wraps text into lines of approximately `maxChars` characters per line, breaking
 * on word boundaries. Mimics Python's textwrap.wrap(text, width=22).
 */
function wrapText(text: string, maxChars = 22): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let currentLine = "";

  for (const word of words) {
    if (currentLine.length === 0) {
      currentLine = word;
    } else if ((currentLine + " " + word).length <= maxChars) {
      currentLine += " " + word;
    } else {
      lines.push(currentLine);
      currentLine = word;
    }
  }
  if (currentLine.length > 0) {
    lines.push(currentLine);
  }

  return lines;
}

/**
 * Renders a thumbnail image with centered text on a colored background.
 * Resolves once drawing is complete.
 *
 * `scale` only multiplies the canvas backing store; every drawing value stays in
 * the 800x400 logical space, so a caller that renders the preview at device
 * pixel ratio gets sharp text while the exported canvas (scale 1) stays
 * bit-for-bit the size the export card advertises.
 */
export async function renderThumbnail(
  canvas: HTMLCanvasElement,
  text: string,
  bgColor: string,
  scale = 1,
): Promise<void> {
  await loadFont("SpaceGrotesk", `${BASE}fonts/SpaceGrotesk-Regular.ttf`);

  const ratio = Math.min(Math.max(scale, 1), MAX_RENDER_SCALE);
  canvas.width = Math.round(WIDTH * ratio);
  canvas.height = Math.round(HEIGHT * ratio);

  // NOTE: `!` encodes that a 2d context is always available in target browsers;
  // the original JS assumed non-null (throwing if absent), so no new guard is added.
  const ctx = canvas.getContext("2d")!;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);

  // Fill background
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  if (!text || text.trim().length === 0) return;

  // Set font
  ctx.font = `${FONT_SIZE}px SpaceGrotesk`;
  ctx.fillStyle = TEXT_COLOR;
  ctx.textAlign = "center";
  ctx.textBaseline = "top";

  // Wrap text (match Python textwrap.wrap(text, width=22))
  const lines = wrapText(text, 22);

  // Measure total text height
  const lineHeight = FONT_SIZE * 1.25;
  const totalHeight = lines.length * lineHeight;

  // Center vertically
  let y = (HEIGHT - totalHeight) / 2;

  // Draw each line centered
  for (const line of lines) {
    ctx.fillText(line, WIDTH / 2, y);
    y += lineHeight;
  }
}

export { WIDTH, HEIGHT };
