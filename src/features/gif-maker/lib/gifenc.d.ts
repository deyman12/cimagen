/**
 * Ambient minimal interface for `gifenc`, which ships no `.d.ts`.
 * Declares only the encoder surface the GIF maker uses (playbook:
 * minimal local interfaces for untyped modules); runtime behavior is
 * the library's own.
 */
declare module "gifenc" {
  export type GifPalette = number[][];

  export interface GifWriteFrameOptions {
    palette?: GifPalette;
    delay?: number;
    repeat?: number;
    first?: boolean;
    transparent?: boolean;
    transparentIndex?: number;
    dispose?: number;
  }

  export interface GifEncoderInstance {
    writeFrame: (
      index: Uint8Array,
      width: number,
      height: number,
      opts?: GifWriteFrameOptions,
    ) => void;
    finish: () => void;
    bytes: () => Uint8Array;
    reset: () => void;
  }

  export function GIFEncoder(opts?: { auto?: boolean }): GifEncoderInstance;
  export function quantize(
    rgba: Uint8Array | Uint8ClampedArray,
    maxColors: number,
    opts?: { format?: string },
  ): GifPalette;
  export function applyPalette(
    rgba: Uint8Array | Uint8ClampedArray,
    palette: GifPalette,
    format?: string,
  ): Uint8Array;
}
