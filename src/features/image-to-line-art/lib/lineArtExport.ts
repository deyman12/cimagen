import type { ImageSource } from "../../../shared/lib/canvasUtils.js";
import {
  createLineArt,
  renderLineArtCanvas,
  type LineArtProcessorOptions,
} from "./lineArtProcessor.js";

/** Export options: processor options plus render/scale fields carried from settings. */
export type LineArtExportOptions = LineArtProcessorOptions & {
  background?: string;
  customBackground?: string;
  invert?: boolean;
  outputScale?: number;
};

export async function createLineArtExportCanvas(
  source: ImageSource,
  options: LineArtExportOptions = {},
): Promise<HTMLCanvasElement> {
  const lineArt = await createLineArt(source, {
    ...options,
    maxDimension: Number.POSITIVE_INFINITY,
  });

  return renderLineArtCanvas(lineArt, {
    background: options.background,
    customBackground: options.customBackground,
    invert: options.invert,
    scale: options.outputScale,
  });
}
