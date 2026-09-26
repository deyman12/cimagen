/**
 * SEO metadata configuration for all pages
 */

/** One page's meta block (title/description/keywords/image). */
export type SeoPageMeta = {
  title: string;
  description: string;
  keywords: string;
  image: string;
};

// NOTE: `pages` is widened to Record<string, SeoPageMeta> because
// generateStructuredData (and shared/ui/SEO.tsx) index it with dynamic
// pageKey strings; the literal keys below are unchanged data.
export const seoConfig: {
  siteName: string;
  siteUrl: string;
  basePath: string;
  defaultImage: string;
  twitterHandle: string;
  pages: Record<string, SeoPageMeta>;
} = {
  siteName: "CimaGen - Professional Image Generator & Editor",
  siteUrl: "https://motebaya.github.io/cimagen",
  basePath: "/cimagen",
  defaultImage: "/cimagen/images/sample-thumbnail.webp",
  twitterHandle: "@cimagen",

  pages: {
    home: {
      title: "CimaGen - Free Online Image Generator & Editor Tools",
      description:
        "Create stunning images with our free online tools. Generate thumbnails, memes, logos, convert images to PDF, ICO, SVG, and more. Professional image editing made easy.",
      keywords:
        "image generator, online image editor, thumbnail creator, meme generator, image converter, PDF converter, ICO converter, SVG converter, OCR reader, image tools",
      image: "/cimagen/images/sample-thumbnail.webp",
    },

    thumbnailCreator: {
      title: "YouTube Thumbnail Creator - Free Online Tool | CimaGen",
      description:
        "Create eye-catching YouTube thumbnails instantly. Professional thumbnail maker with customizable text, colors, and effects. Download in high quality for free.",
      keywords:
        "youtube thumbnail creator, thumbnail maker, video thumbnail generator, custom thumbnails, youtube thumbnail design",
      image: "/cimagen/images/sample-thumbnail.webp",
    },

    statisticFrameCreator: {
      title: "Statistics Frame Creator - Add Stats to Images | CimaGen",
      description:
        "Add professional statistics frames to your images. Perfect for social media posts, presentations, and infographics. Customize colors, fonts, and layouts.",
      keywords:
        "statistics frame, data visualization, infographic creator, stats overlay, image statistics",
      image: "/cimagen/images/sample-statistic.webp",
    },

    duotoneCreator: {
      title: "Duotone Image Creator - Two-Tone Photo Effect | CimaGen",
      description:
        "Transform photos into stunning duotone images. Apply two-color effects with customizable color schemes. Create artistic duotone photos instantly.",
      keywords:
        "duotone creator, two tone effect, duotone filter, photo effects, color grading",
      image: "/cimagen/images/sample-duotone.webp",
    },

    metadataViewer: {
      title: "Image Metadata Viewer - EXIF Data Reader | CimaGen",
      description:
        "View and analyze image metadata and EXIF data. Extract camera settings, GPS location, timestamps, and technical details from photos.",
      keywords:
        "exif viewer, metadata reader, image information, photo data, camera settings",
      image: "/cimagen/images/sample-metadata.webp",
    },

    blackpinkCreator: {
      title: "BLACKPINK Logo Maker - K-pop Style Text Generator | CimaGen",
      description:
        "Create BLACKPINK-style logos and text designs. Generate K-pop inspired graphics with signature pink and black aesthetics.",
      keywords:
        "blackpink logo, kpop logo maker, blackpink text generator, kpop graphics, blackpink style",
      image: "/cimagen/images/sample-blackpink.webp",
    },

    wastedCreator: {
      title: "GTA Wasted Effect Generator - Meme Creator | CimaGen",
      description:
        'Add the iconic GTA "Wasted" effect to your images. Create viral memes with the classic Grand Theft Auto game over screen.',
      keywords:
        "wasted meme generator, gta wasted effect, game over meme, gta meme maker, wasted screen",
      image: "/cimagen/images/sample-wasted.webp",
    },

    phLogoCreator: {
      title: "PH Logo Style Generator - Orange Box Logo Maker | CimaGen",
      description:
        "Create logos in the iconic orange and black style. Generate professional-looking logos with customizable text and colors.",
      keywords:
        "ph logo maker, orange logo generator, logo creator, brand logo, custom logo design",
      image: "/cimagen/images/sample-phlogo.webp",
    },

    "bluearchive-logo": {
      title: "BlueArchive Logo Generator - Browser Wordmark Tool | CimaGen",
      description:
        "Generate Blue Archive style logos locally in the browser with editable text, transparent mode, and adjustable halo and cross placement.",
      keywords:
        "blue archive logo generator, blue archive wordmark, browser logo tool, anime logo generator, blue archive text logo",
      image: "/cimagen/images/sample_bluearchive_logo.svg",
    },

    paperWriterCreator: {
      title: "Handwritten Text Generator - Paper Note Creator | CimaGen",
      description:
        "Generate realistic handwritten text on paper. Create authentic-looking handwritten notes and messages digitally.",
      keywords:
        "handwriting generator, paper note creator, handwritten text, digital handwriting, note maker",
      image: "/cimagen/images/sample-handwritten.webp",
    },

    pokemonCardCreator: {
      title: "Pokemon Card Creator - Custom Trading Card Maker | CimaGen",
      description:
        "Design custom Pokemon trading cards. Create personalized Pokemon cards with custom stats, images, and abilities.",
      keywords:
        "pokemon card maker, custom pokemon cards, trading card creator, pokemon card generator, tcg creator",
      image: "/cimagen/images/sample-pokemoncard.webp",
    },

    icoConverter: {
      title: "Image to ICO Converter - Favicon Generator | CimaGen",
      description:
        "Convert images to ICO format for favicons and Windows icons. Generate multiple sizes (16x16 to 256x256) in one click.",
      keywords:
        "ico converter, favicon generator, image to ico, icon creator, favicon maker, windows icon",
      image: "/cimagen/images/sample-imagetoico.webp",
    },

    pdfConverter: {
      title: "Image to PDF Converter - Multi-Page PDF Creator | CimaGen",
      description:
        "Convert multiple images to PDF documents. Combine images into a single PDF with customizable page size, orientation, and layout.",
      keywords:
        "image to pdf, pdf converter, images to pdf, pdf creator, combine images pdf, multi-page pdf",
      image: "/cimagen/images/sample-imagetopdf.webp",
    },

    svgConverter: {
      title: "Image to SVG Converter - Vector Graphics Generator | CimaGen",
      description:
        "Convert raster images to scalable SVG vector graphics. Transform photos and logos into resolution-independent SVG format.",
      keywords:
        "image to svg, svg converter, vectorize image, raster to vector, svg generator, vector graphics",
      image: "/cimagen/images/sample-imagetosvg.webp",
    },

    lowResGenerator: {
      title:
        "Low Resolution Image Generator - Image Degradation Tool | CimaGen",
      description:
        "Simulate low-resolution images with realistic degradation effects. Create pixelated, compressed, and low-quality image versions.",
      keywords:
        "low resolution generator, image degradation, pixelate image, compress image, low quality image",
      image: "/cimagen/images/sample-lowress.webp",
    },

    ocrReader: {
      title: "Image OCR Reader - Extract Text from Images | CimaGen",
      description:
        "Extract text from images using advanced OCR technology. Convert image text to editable text in multiple languages.",
      keywords:
        "ocr reader, text extraction, image to text, ocr online, text recognition, image text reader",
      image: "/cimagen/images/sample-imageocr.webp",
    },

    appIconGenerator: {
      title: "App Icon Generator - Android & iOS Icons | CimaGen",
      description:
        "Generate professional Android and iOS app icons instantly. Create all required icon sizes with proper directory structure. Supports adaptive icons, badges, and custom backgrounds.",
      keywords:
        "app icon generator, android icon maker, ios icon creator, app icon design, adaptive icons, mobile app icons, icon generator",
      image: "/cimagen/images/sample-appicons.webp",
    },

    imageToAscii: {
      title: "Image to ASCII Converter - Browser ASCII Art Tool | CimaGen",
      description:
        "Convert images to ASCII art in the browser with live preview, custom character sets, brightness and contrast controls, and TXT or image export.",
      keywords:
        "image to ascii, ascii art generator, ascii converter, image to text art, browser ascii tool",
      image: "/cimagen/images/sample-thumbnail.webp",
    },

    imageToPixel: {
      title: "Image to Pixel Converter - Retro Pixel Art Generator | CimaGen",
      description:
        "Create retro pixel art from images with palette presets, dithering, outlines, grid overlay, nearest-neighbor scaling, and PNG or SVG export.",
      keywords:
        "image to pixel art, pixel art converter, retro pixel generator, dithering tool, palette presets",
      image: "/cimagen/images/sample-lowress.webp",
    },

    colorPaletteExtractor: {
      title: "Image Color Palette Extractor - Dominant Colors Tool | CimaGen",
      description:
        "Extract dominant colors from images, inspect HEX, RGB, and HSL values, and export clean palette data directly in your browser.",
      keywords:
        "color palette extractor, dominant colors, image palette generator, hex color extractor, image color picker",
      image: "/cimagen/images/sample-duotone.webp",
    },

    "image-to-emoji-mosaic": {
      title: "Image to Emoji Mosaic - Emoji Art Generator | CimaGen",
      description:
        "Convert images into emoji mosaics with custom emoji sets, matching strategies, live preview, text export, and rendered image downloads.",
      keywords:
        "image to emoji mosaic, emoji art generator, emoji converter, emoji grid maker, emoji image tool",
      image: "/cimagen/images/sample-duotone.webp",
    },

    "image-to-line-art": {
      title: "Image to Line Art - Edge Detection & Stencil Tool | CimaGen",
      description:
        "Convert photos into edge-based line art with Sobel, Laplacian, threshold modes, cleanup controls, and export-ready monochrome output.",
      keywords:
        "image to line art, edge detection, stencil generator, sketch filter, line art converter",
      image: "/cimagen/images/sample-wasted.webp",
    },

    "image-to-ansi-art": {
      title: "Image to ANSI Art - Terminal Art Generator | CimaGen",
      description:
        "Create terminal-ready ANSI art from images with truecolor, 256-color, grayscale, and half-block rendering modes plus copyable output.",
      keywords:
        "image to ansi art, terminal art generator, ansi converter, terminal image renderer, console art",
      image: "/cimagen/images/sample-lowress.webp",
    },

    "image-upscaler": {
      title: "Image Upscaler - Offline Resolution Enhancer | CimaGen",
      description:
        "Upscale images offline with fast classic interpolation or enhanced detail recovery modes optimized for browser preview and export.",
      keywords:
        "image upscaler, offline upscaler, resolution enhancer, lanczos upscale, browser image enhancement",
      image: "/cimagen/images/sample-thumbnail.webp",
    },

    "html-to-image": {
      title: "HTML to Image - Browser Screenshot Tool | CimaGen",
      description:
        "Turn pasted HTML or same-origin pages into exportable screenshots with viewport presets, padding, device frames, and browser-side capture.",
      keywords:
        "html to image, website screenshot, browser capture, html screenshot, dom to image",
      image: "/cimagen/images/sample-statistic.webp",
    },

    "face-blur": {
      title: "Face Blur Tool - Offline Face Privacy Editor | CimaGen",
      description:
        "Detect faces offline, blur or pixelate selected regions, and export privacy-safe images directly in your browser.",
      keywords:
        "face blur, blur faces offline, privacy photo editor, pixelate face, mosaic face",
      image: "/cimagen/images/sample-metadata.webp",
    },

    "advanced-cropper": {
      title:
        "Advanced Cropper - Shape & Aspect Ratio Image Crop Tool | CimaGen",
      description:
        "Crop images with preset aspect ratios, shaped masks, zoom, rotation, and export controls for social, marketplace, and creative workflows.",
      keywords:
        "advanced cropper, image crop tool, shape crop, aspect ratio crop, social media crop",
      image: "/cimagen/images/sample-imagetoico.webp",
    },

    "meme-generator": {
      title: "Meme Generator - Offline Meme Template Editor | CimaGen",
      description:
        "Create memes offline with classic templates, draggable caption layers, stickers, auto-fit text, and exportable meme images.",
      keywords:
        "meme generator, meme template editor, caption maker, offline meme creator, image meme maker",
      image: "/cimagen/images/sample-wasted.webp",
    },

    "watermark-tool": {
      title: "Image Watermark Tool - Batch Watermark Editor | CimaGen",
      description:
        "Add text, image, tiled, and template watermarks with layer controls, drag positioning, and batch ZIP export directly in your browser.",
      keywords:
        "watermark tool, batch watermark, image watermark editor, copyright stamp, text watermark",
      image: "/cimagen/images/sample-thumbnail.webp",
    },

    "background-remover": {
      title: "Background Remover - Offline Background Cutout Tool | CimaGen",
      description:
        "Remove image backgrounds offline, refine edges with feather controls, and export transparent or replaced-background images.",
      keywords:
        "background remover, transparent png, image cutout, background erase, offline background removal",
      image: "/cimagen/images/sample-duotone.webp",
    },
  },
};

/**
 * Generate structured data for SEO
 */
export function generateStructuredData(pageKey: string) {
  const page = seoConfig.pages[pageKey];
  if (!page) return null;

  return {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: page.title,
    description: page.description,
    url: `${seoConfig.siteUrl}${pageKey === "home" ? "" : `/${pageKey}`}`,
    applicationCategory: "MultimediaApplication",
    operatingSystem: "Any",
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "USD",
    },
    creator: {
      "@type": "Organization",
      name: "CimaGen",
      url: seoConfig.siteUrl,
    },
  };
}
