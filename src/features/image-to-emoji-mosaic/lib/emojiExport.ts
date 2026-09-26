import { downloadBlob, downloadCanvas } from "../../../shared/lib/exportImage.js";
import type { ImageFormat } from "../../../shared/lib/exportTypes.js";
import { getTimestamp } from "./emojiHelpers.js";
import {
  createEmojiMosaicJson,
  renderEmojiMosaicCanvas,
} from "./emojiMosaicRenderer.js";
import type { EmojiMosaicResult, RenderEmojiMosaicOptions } from "./emojiTypes.js";

export function downloadEmojiText(mosaic: EmojiMosaicResult): void {
  downloadBlob(
    new Blob([mosaic.text], { type: "text/plain;charset=utf-8" }),
    `emoji_mosaic_${getTimestamp()}.txt`,
  );
}

export function downloadEmojiJson(mosaic: EmojiMosaicResult): void {
  downloadBlob(
    new Blob([createEmojiMosaicJson(mosaic)], {
      type: "application/json;charset=utf-8",
    }),
    `emoji_mosaic_${getTimestamp()}.json`,
  );
}

export async function downloadEmojiImage(
  mosaic: EmojiMosaicResult,
  options: RenderEmojiMosaicOptions = {},
  format: ImageFormat = "png",
): Promise<void> {
  const canvas = renderEmojiMosaicCanvas(mosaic, options);
  await downloadCanvas(
    canvas,
    `emoji_mosaic_${getTimestamp()}`,
    format,
    format === "webp" ? 0.9 : 0.92,
  );
}
