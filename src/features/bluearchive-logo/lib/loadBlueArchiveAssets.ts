/**
 * Halo/cross bitmap loader for the Blue Archive logo (formerly
 * src/utils/bluearchive-logo/loadBlueArchiveAssets.js; URLs and behavior
 * unchanged — the `/images/...` paths are runtime public-asset references).
 */

const BASE = import.meta.env.BASE_URL;

/** Decored result of the one-shot asset preload. */
export type BlueArchiveAssets = {
  halo: HTMLImageElement;
  cross: HTMLImageElement;
};

let assetsPromise: Promise<BlueArchiveAssets> | null = null;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () =>
      reject(new Error(`Failed to load image asset: ${src}`));
    image.src = src;
  });
}

export function loadBlueArchiveAssets(): Promise<BlueArchiveAssets> {
  if (!assetsPromise) {
    assetsPromise = Promise.all([
      loadImage(`${BASE}images/bluearchive-logo/halo.png`),
      loadImage(`${BASE}images/bluearchive-logo/cross.png`),
    ]).then(([halo, cross]) => ({ halo, cross }));
  }

  return assetsPromise;
}
