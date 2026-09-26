/**
 * Pokémon Card renderer
 * date: 2026-03-20 - 4:38 PM
 * @github.com/motebaya
 */

/** Image resize methods for card generation. */
export const ResizeMethod = {
  /** Smart crop with border color detection and padding */
  AUTO: "auto",
  /** Simple stretch/scale to fit target dimensions */
  SCALE: "scale",
  /** Center crop maintaining aspect ratio */
  CROP: "crop",
} as const;

export type ResizeMethodValue = (typeof ResizeMethod)[keyof typeof ResizeMethod];

/** An [r, g, b] triple; always three defined channels for real pixel data. */
type RgbColor = [number, number, number];
/** A `[width, height]` or `[x, y]` pair from the template JSON. */
type Size2 = [number, number];

/** Text layout configuration shared by the title and description blocks. */
export interface CardTextConfig {
  fontsize: number;
  max_size: number;
  cordinate: Size2;
  center: boolean;
  max_line?: number;
  space_line?: number;
}

/** Image block configuration inside a template. */
export interface CardImageConfig {
  cordinate: Size2;
  size: Size2;
}

/** Per-template configuration object. */
export interface CardTemplateConfig {
  title: CardTextConfig;
  image: CardImageConfig;
  desc: CardTextConfig;
}

/** A single card template as loaded from `template.json`. */
export interface CardTemplate {
  filename: string;
  config: CardTemplateConfig;
}

/** Border color detection result (one RGB triple per edge). */
interface BorderColors {
  top: RgbColor;
  right: RgbColor;
  bottom: RgbColor;
  left: RgbColor;
}

/**
 * Loads Pokémon card template configuration from JSON file.
 * Configuration includes template filenames and layout specifications for title, image, and description.
 */
export async function loadTemplateConfig(
  configPath: string,
): Promise<CardTemplate[]> {
  const response = await fetch(configPath);
  return (await response.json()) as CardTemplate[];
}

/**
 * Renders a complete Pokémon-style trading card with custom title, description, and image.
 * Supports 4 different card templates with configurable text layout and 3 image resize methods.
 */
export async function renderPokemonCard(
  title: string,
  description: string,
  image: string | HTMLImageElement,
  templateIndex: number,
  resizeMethod: ResizeMethodValue,
  templates: CardTemplate[],
  solidFontPath: string,
  descFontPath: string,
  assetsBasePath: string,
): Promise<HTMLCanvasElement> {
  // Load fonts
  const solidFont = new FontFace("PokemonSolid", `url(${solidFontPath})`);
  const descFont = new FontFace("PokemonDesc", `url(${descFontPath})`);
  await Promise.all([solidFont.load(), descFont.load()]);
  document.fonts.add(solidFont);
  document.fonts.add(descFont);

  // NOTE (behavior freeze): original indexed templates[templateIndex] with no
  // bounds check; templateIndex is constrained to 0..3 by the UI, so this holds.
  const template = templates[templateIndex]!;

  // Load template image
  const templateImg = new Image();
  await new Promise<void>((resolve, reject) => {
    templateImg.onload = () => resolve();
    templateImg.onerror = () => reject(new Error("Failed to load template"));
    templateImg.src = `${assetsBasePath}/${template.filename}`;
  });

  // Load user image
  let userImg: HTMLImageElement;
  if (typeof image === "string") {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("Failed to load user image"));
      img.src = image;
    });
    userImg = img;
  } else {
    userImg = image;
  }

  // Process image based on resize method
  const targetSize = template.config.image.size;
  // NOTE (behavior freeze): if `resizeMethod` matches none of the three cases
  // `processedImage` stays undefined and the drawImage below throws, exactly as
  // the original did. Preserved rather than defaulting.
  let processedImage: HTMLCanvasElement | undefined;

  if (resizeMethod === ResizeMethod.AUTO) {
    processedImage = await smartAutoCropAndScale(userImg, targetSize);
  } else if (resizeMethod === ResizeMethod.SCALE) {
    processedImage = scaleImage(userImg, targetSize);
  } else if (resizeMethod === ResizeMethod.CROP) {
    processedImage = cropImage(userImg, targetSize);
  }

  // Create final canvas
  const canvas = document.createElement("canvas");
  canvas.width = templateImg.width;
  canvas.height = templateImg.height;
  // NOTE: browsers always return a 2D context for a real canvas element.
  const ctx = canvas.getContext("2d")!;

  // Draw template
  ctx.drawImage(templateImg, 0, 0);

  // Draw processed image
  const imgCoord = template.config.image.cordinate;
  ctx.drawImage(processedImage!, imgCoord[0], imgCoord[1]);

  // Draw title
  drawText(
    ctx,
    title,
    template.config.title,
    solidFontPath,
    canvas.width,
    "PokemonSolid",
  );

  // Draw description
  drawText(
    ctx,
    description,
    template.config.desc,
    descFontPath,
    canvas.width,
    "PokemonDesc",
  );

  return canvas;
}

/**
 * Scales image to exact target dimensions without maintaining aspect ratio.
 */
function scaleImage(img: HTMLImageElement, targetSize: Size2): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = targetSize[0];
  canvas.height = targetSize[1];
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(img, 0, 0, targetSize[0], targetSize[1]);
  return canvas;
}

/**
 * Crops image to target dimensions using center crop technique.
 * Scales image proportionally to cover target area, then crops from center.
 */
function cropImage(img: HTMLImageElement, targetSize: Size2): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;

  // Resize to fit
  const minSize = Math.min(img.width, img.height);
  const maxTarget = Math.max(targetSize[0], targetSize[1]);
  const scale = maxTarget / minSize;

  const scaledWidth = img.width * scale;
  const scaledHeight = img.height * scale;

  // Center crop
  const x = scaledWidth / 2 - targetSize[0] / 2;
  const y = scaledHeight / 2 - targetSize[1] / 2;

  canvas.width = targetSize[0];
  canvas.height = targetSize[1];

  const tempCanvas = document.createElement("canvas");
  tempCanvas.width = scaledWidth;
  tempCanvas.height = scaledHeight;
  const tempCtx = tempCanvas.getContext("2d")!;
  tempCtx.drawImage(img, 0, 0, scaledWidth, scaledHeight);

  ctx.drawImage(tempCanvas, -x, -y);
  return canvas;
}

/**
 * Smart auto-crop and scale with border color detection.
 * Analyzes border pixels to determine dominant colors, creates padded background with those colors,
 * then scales and centers the image. Prevents distortion while filling target dimensions.
 */
async function smartAutoCropAndScale(
  img: HTMLImageElement,
  targetSize: Size2,
): Promise<HTMLCanvasElement> {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;

  // Get border colors
  const tempCanvas = document.createElement("canvas");
  tempCanvas.width = img.width;
  tempCanvas.height = img.height;
  const tempCtx = tempCanvas.getContext("2d")!;
  tempCtx.drawImage(img, 0, 0);

  const borderColors = getBorderColors(tempCanvas);

  // Calculate scaled size
  const minTarget = Math.min(targetSize[0], targetSize[1]);
  let scaledSize = patternResCustom(img.width, img.height, targetSize[0]);

  while (Math.min(scaledSize[0], scaledSize[1]) >= minTarget) {
    scaledSize = patternResCustom(img.width, img.height, scaledSize[0] - 1);
  }

  // Create background with border colors
  canvas.width = targetSize[0];
  canvas.height = targetSize[1];

  const spaceWidth = Math.floor((canvas.width - scaledSize[0]) / 2);
  const spaceHeight = Math.floor((canvas.height - scaledSize[1]) / 2);

  // Fill borders
  const imgData = ctx.createImageData(canvas.width, canvas.height);
  const data = imgData.data;

  for (let y = 0; y < canvas.height; y++) {
    for (let x = 0; x < canvas.width; x++) {
      const idx = (y * canvas.width + x) * 4;
      let color: RgbColor;

      if (x < spaceWidth) color = borderColors.left;
      else if (x >= canvas.width - spaceWidth) color = borderColors.right;
      else if (y < spaceHeight) color = borderColors.top;
      else if (y >= canvas.height - spaceHeight) color = borderColors.bottom;
      else color = [0, 0, 0];

      data[idx] = color[0];
      data[idx + 1] = color[1];
      data[idx + 2] = color[2];
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(imgData, 0, 0);

  // Draw scaled image
  const pasteX = Math.floor((canvas.width - scaledSize[0]) / 2);
  const pasteY = Math.floor((canvas.height - scaledSize[1]) / 2);
  ctx.drawImage(img, pasteX, pasteY, scaledSize[0], scaledSize[1]);

  return canvas;
}

/**
 * Extracts dominant border colors from all four edges of an image.
 * Samples pixels along each edge and returns the most frequently occurring color per edge.
 */
function getBorderColors(canvas: HTMLCanvasElement): BorderColors {
  const ctx = canvas.getContext("2d")!;
  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = imgData.data;

  const getPixel = (x: number, y: number): RgbColor => {
    const idx = (y * canvas.width + x) * 4;
    // NOTE: getImageData channels are always defined; `?? 0` keeps the
    // Uint8ClampedArray-equivalent value for the noUncheckedIndexedAccess union.
    return [data[idx] ?? 0, data[idx + 1] ?? 0, data[idx + 2] ?? 0];
  };

  const getMostCommon = (pixels: RgbColor[]): RgbColor => {
    const counts: Record<string, number> = {};
    let maxCount = 0;
    let maxColor: RgbColor = [0, 0, 0];

    for (const pixel of pixels) {
      const key = pixel.join(",");
      const count = (counts[key] ?? 0) + 1;
      counts[key] = count;
      if (count > maxCount) {
        maxCount = count;
        maxColor = pixel;
      }
    }
    return maxColor;
  };

  const top: RgbColor[] = [];
  const right: RgbColor[] = [];
  const bottom: RgbColor[] = [];
  const left: RgbColor[] = [];

  for (let x = 0; x < canvas.width - 1; x++) {
    top.push(getPixel(x, 0));
    bottom.push(getPixel(x, canvas.height - 1));
  }

  for (let y = 0; y < canvas.height - 1; y++) {
    left.push(getPixel(0, y));
    right.push(getPixel(canvas.width - 1, y));
  }

  return {
    top: getMostCommon(top),
    right: getMostCommon(right),
    bottom: getMostCommon(bottom),
    left: getMostCommon(left),
  };
}

/**
 * Calculates proportional resize dimensions maintaining aspect ratio.
 * Used for smart scaling where one dimension is fixed and the other scales proportionally.
 */
function patternResCustom(x: number, y: number, res: number): Size2 {
  if (x === y) {
    return [res, res];
  } else if (x > y) {
    return [res, Math.floor(y / (x / res))];
  } else {
    return [Math.floor(x / (y / res)), res];
  }
}

/**
 * Renders text on canvas with automatic line wrapping and optional centering.
 * Wraps text to fit within maxWidth, respects max line count, and applies spacing between lines.
 */
function drawText(
  ctx: CanvasRenderingContext2D,
  text: string,
  config: CardTextConfig,
  fontPath: string,
  canvasWidth: number,
  fontFamily: string,
): void {
  // `fontPath` is unused but kept for API parity with the original renderer.
  void fontPath;
  ctx.font = `${config.fontsize}px ${fontFamily}`;
  ctx.fillStyle = "#000000";
  ctx.textBaseline = "top";

  const lines = wrapText(ctx, text, config.max_size);
  const maxLines = config.max_line || lines.length;
  const linesToDraw = lines.slice(0, maxLines);

  let y = config.cordinate[1];
  const spaceLine = config.space_line || 1;

  for (const line of linesToDraw) {
    let x = config.cordinate[0];

    if (config.center) {
      const metrics = ctx.measureText(line);
      x = canvasWidth / 2 - metrics.width / 2;
    }

    ctx.fillText(line, x, y);
    y += spaceLine;
  }
}

/**
 * Wraps text to fit within a maximum width by measuring character-by-character.
 * Breaks into new line when adding the next character would exceed maxWidth.
 */
function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const lines: string[] = [];
  let currentLine = "";

  for (const char of text) {
    const testLine = currentLine + char;
    const metrics = ctx.measureText(testLine);

    if (metrics.width < maxWidth) {
      currentLine = testLine;
    } else {
      if (currentLine) {
        lines.push(currentLine);
      }
      currentLine = char;
    }
  }

  if (currentLine) {
    lines.push(currentLine);
  }

  return lines;
}
