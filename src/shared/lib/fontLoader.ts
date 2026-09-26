/**
 * Font loading utilities (formerly src/utils/fontLoader.js — behavior unchanged).
 */

const fontsLoaded: Record<string, FontFace> = {};

/**
 * Loads a font using the FontFace API and adds it to the document.
 * Caches loaded fonts by family name to prevent redundant loading.
 */
export async function loadFont(name: string, url: string): Promise<FontFace> {
  if (fontsLoaded[name]) return fontsLoaded[name];

  const font = new FontFace(name, `url(${url})`);
  const loaded = await font.load();
  document.fonts.add(loaded);
  fontsLoaded[name] = loaded;
  return loaded;
}

/** Preloads the shared brand/UI fonts in parallel. */
export async function loadAllFonts(): Promise<void> {
  const BASE = import.meta.env.BASE_URL;
  await Promise.all([
    loadFont("SpaceGrotesk", `${BASE}fonts/SpaceGrotesk-Regular.ttf`),
    loadFont("HelveticaLTStd", `${BASE}fonts/HelveticaLTStd-Comp.otf`),
    loadFont("DMSansBrand", `${BASE}fonts/DMSans_18pt-SemiBold.ttf`),
    loadFont("DatatypeHero", `${BASE}fonts/Datatype_SemiExpanded-Bold.ttf`),
    loadFont("InkfreeBrand", `${BASE}fonts/Inkfree.ttf`),
  ]);
}
