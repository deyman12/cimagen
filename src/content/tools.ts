import type { ToolDefinition } from "../shared/types/toolTypes.js";

const BASE = import.meta.env.BASE_URL;

// The catalog keeps the 8-key ToolDefinition contract from toolTypes.ts
// (id, category, title, description, thumbnail, href, icon, tags). `category` is
// one of the five labels in TOOL_CATEGORY_ORDER and is what groups the homepage
// catalogue; the order of this array is the authored (unshuffled) display order.
export const tools: ToolDefinition[] = [
  {
    id: "thumbnail",
    category: "Create",
    title: "Thumbnail Generator",
    description:
      "Generate thumbnail images with centered text and colored backgrounds. Perfect for blog posts, social media, and content previews.",
    thumbnail: `${BASE}images/sample_thumbnail_creator.webp`,
    href: "/thumbnail-creator",
    icon: "image",
    tags: ["thumbnail", "youtube", "cover", "social", "text", "generator"],
  },
  {
    id: "statistic-frame",
    category: "Create",
    title: "Statistic Frame Generator",
    description:
      "Create statistic overlay frames on background images with customizable text. Great for sharing achievement milestones.",
    thumbnail: `${BASE}images/sample_statistic_frame.webp`,
    href: "/statistic-frame-creator",
    icon: "barChart3",
    tags: [
      "statistics",
      "frame",
      "overlay",
      "milestone",
      "achievement",
      "generator",
    ],
  },
  {
    id: "duotone",
    category: "Encode",
    title: "Duotone Generator",
    description:
      "Convert images into a Pink x Green duotone effect. Choose from multiple filter modes including Classic, Reverse, and combined variants.",
    thumbnail: `${BASE}images/sample_duotone.webp`,
    href: "/duotone-creator",
    icon: "palette",
    tags: ["duotone", "two tone", "color effect", "photo filter", "palette"],
  },
  {
    id: "metadata",
    category: "Read",
    title: "Metadata Viewer",
    description:
      "Extract and view EXIF metadata from images. Check GPS location, camera info, and download cleaned images without metadata.",
    thumbnail: `${BASE}images/sample_metadata_exif.webp`,
    href: "/metadata-viewer",
    icon: "info",
    tags: ["metadata", "exif", "gps", "camera", "viewer", "photo info"],
  },
  {
    id: "blackpink",
    category: "Create",
    title: "Blackpink Text",
    description:
      "Create pink text on black background with border effect. Perfect for stylish text graphics and social media posts.",
    thumbnail: `${BASE}images/sample_blackpink.webp`,
    href: "/blackpink-creator",
    icon: "heart",
    tags: ["text", "logo", "blackpink", "kpop", "graphic", "generator"],
  },
  {
    id: "wasted",
    category: "Create",
    title: "Wasted Generator",
    description:
      "Add GTA-style 'wasted' overlay to your images. Converts to grayscale and adds the iconic red text effect.",
    thumbnail: `${BASE}images/sample_wasted.webp`,
    href: "/wasted-creator",
    icon: "skull",
    tags: ["wasted", "gta", "meme", "overlay", "effect", "generator"],
  },
  {
    id: "phlogo",
    category: "Create",
    title: "P*or*n Hub Logo",
    description:
      "Create custom logo with white text, orange box, and rounded image. Parody generator for memes and jokes.",
    thumbnail: `${BASE}images/sample_phlogo.webp`,
    href: "/phlogo-creator",
    icon: "sparkles",
    tags: ["logo", "parody", "orange box", "meme", "brand", "generator"],
  },
  {
    id: "bluearchive-logo",
    category: "Create",
    title: "BlueArchive Logo Generator",
    description:
      "Generate the Blue Archive style wordmark locally with editable left and right text, transparent mode, and adjustable halo and cross positioning.",
    thumbnail: `${BASE}images/sample_bluearchive_logo.webp`,
    href: "/bluearchive-logo",
    icon: "sparkles",
    tags: ["blue archive", "logo", "wordmark", "anime", "generator", "canvas"],
  },
  {
    id: "paperwriter",
    category: "Create",
    title: "Paper Writer",
    description:
      "Convert text to handwritten-style paper pages. Automatically splits long text into multiple lined paper sheets.",
    thumbnail: `${BASE}images/sample_paperwritter.webp`,
    href: "/paperwriter-creator",
    icon: "fileText",
    tags: ["handwriting", "paper", "notes", "writer", "text", "generator"],
  },
  {
    id: "pokemoncard",
    category: "Create",
    title: "Pokemon Card",
    description:
      "Create custom Pokemon-style trading cards. Choose from 4 templates with smart image cropping and text layout.",
    thumbnail: `${BASE}images/sample_pokemoncard.webp`,
    href: "/pokemon-card-creator",
    icon: "creditCard",
    tags: ["pokemon", "card", "trading card", "tcg", "generator", "template"],
  },
  {
    id: "ico-converter",
    category: "Convert",
    title: "Image to ICO",
    description:
      "Convert images to .ico format with multiple sizes. Perfect for creating favicons with automatic square cropping.",
    thumbnail: `${BASE}images/sample_image_to_ico.webp`,
    href: "/ico-converter",
    icon: "fileImage",
    tags: ["ico", "favicon", "icon", "converter", "windows", "app icon"],
  },
  {
    id: "pdf-converter",
    category: "Convert",
    title: "Image to PDF",
    description:
      "Convert multiple images to a single PDF document. Drag to reorder, rotate pages, and customize layout settings.",
    thumbnail: `${BASE}images/sample_image_to_pdf.webp`,
    href: "/pdf-converter",
    icon: "fileType",
    tags: ["pdf", "document", "converter", "images to pdf", "pages"],
  },
  {
    id: "svg-converter",
    category: "Convert",
    title: "Image to SVG",
    description:
      "Convert raster images to vector SVG format. Choose between Logo mode (clean) or Photo mode (posterized).",
    thumbnail: `${BASE}images/sample_image_to_svg.webp`,
    href: "/svg-converter",
    icon: "layers",
    tags: ["svg", "vector", "converter", "logo", "posterize", "trace"],
  },
  {
    id: "lowres-generator",
    category: "Encode",
    title: "Low-Res Generator",
    description:
      "Simulate realistic low-quality degraded images with JPEG artifacts, blur, and color reduction. Compare before/after.",
    thumbnail: `${BASE}images/sample_lowress.webp`,
    href: "/lowres-generator",
    icon: "sliders",
    tags: [
      "low res",
      "degrade",
      "compression",
      "blur",
      "pixelated",
      "generator",
    ],
  },
  {
    id: "ocr-reader",
    category: "Read",
    title: "Image OCR Reader",
    description:
      "Extract text from images using optical character recognition. Supports English and Indonesian with preprocessing.",
    thumbnail: `${BASE}images/sample_imageocr.webp`,
    href: "/ocr-reader",
    icon: "scanText",
    tags: ["ocr", "text extraction", "image to text", "reader", "scan"],
  },
  {
    id: "app-icon-generator",
    category: "Convert",
    title: "App Icon Generator",
    description:
      "Generate Android and iOS app icons with proper directory structure. Includes adaptive icons, round icons, and all required sizes.",
    thumbnail: `${BASE}images/sample_appicons.webp`,
    href: "/app-icon-generator",
    icon: "smartphone",
    tags: [
      "app icon",
      "android",
      "ios",
      "mobile",
      "adaptive icon",
      "generator",
    ],
  },
  {
    id: "image-to-ascii",
    category: "Encode",
    title: "Image to ASCII",
    description:
      "Convert uploaded images into ASCII art with live preview, brightness and contrast controls, custom charsets, and TXT or image export.",
    thumbnail: `${BASE}images/sample_image_to_ascii.webp`,
    href: "/image-to-ascii",
    icon: "fileText",
    tags: ["ascii", "text art", "terminal", "converter", "monospace", "export"],
  },
  {
    id: "image-to-pixel",
    category: "Encode",
    title: "Image to Pixel",
    description:
      "Turn photos into pixel art with palette presets, dithering, outlines, grid overlay, nearest-neighbor scaling, and PNG or SVG export.",
    thumbnail: `${BASE}images/sample_image_to_pixel.webp`,
    href: "/image-to-pixel",
    icon: "sliders",
    tags: ["pixel art", "pixel", "retro", "dither", "palette", "converter"],
  },
  {
    id: "color-palette-extractor",
    category: "Read",
    title: "Color Palette Extractor",
    description:
      "Extract dominant colors from images, inspect HEX/RGB/HSL metadata, and export clean palette lists or JSON from a worker-backed pipeline.",
    thumbnail: `${BASE}images/sample_color_palette_extractor.webp`,
    href: "/color-palette-extractor",
    icon: "palette",
    tags: [
      "palette",
      "colors",
      "hex",
      "extractor",
      "dominant colors",
      "metadata",
    ],
  },
  {
    id: "image-to-emoji-mosaic",
    category: "Encode",
    title: "Image to Emoji Mosaic",
    description:
      "Convert images into emoji mosaics with preset libraries, custom emoji sets, grid controls, text export, and rendered image downloads.",
    thumbnail: `${BASE}images/sample_image_to_emoji.webp`,
    href: "/image-to-emoji-mosaic",
    icon: "heart",
    tags: ["emoji", "mosaic", "emoji art", "grid", "converter", "playful"],
  },
  {
    id: "image-to-line-art",
    category: "Encode",
    title: "Image to Line Art",
    description:
      "Extract clean edges, sketch-like contours, or stencil-style line art with live threshold tuning, cleanup controls, and high-resolution export.",
    thumbnail: `${BASE}images/sample_image_to_line_art.webp`,
    href: "/image-to-line-art",
    icon: "scanText",
    tags: ["line art", "edge", "sketch", "stencil", "outline", "converter"],
  },
  {
    id: "image-to-ansi-art",
    category: "Encode",
    title: "Image to ANSI Art",
    description:
      "Render images into terminal-ready ANSI blocks with truecolor, 256-color, grayscale, or monochrome modes plus copyable console output.",
    thumbnail: `${BASE}images/sample_image_to_ansi_art.webp`,
    href: "/image-to-ansi-art",
    icon: "fileType",
    tags: [
      "ansi",
      "terminal",
      "console",
      "block art",
      "truecolor",
      "converter",
    ],
  },
  {
    id: "image-upscaler",
    category: "Edit",
    title: "Image Upscaler",
    description:
      "Upscale images offline with classic interpolation or an enhanced detail recovery mode while keeping preview rendering lightweight.",
    thumbnail: `${BASE}images/sample_image_upscaler.webp`,
    href: "/image-upscaler",
    icon: "image",
    tags: ["upscale", "enhance", "resolution", "lanczos", "ai", "converter"],
  },
  {
    id: "image-compressor",
    category: "Edit",
    title: "Image Compressor",
    description:
      "Compress an image toward a target file size by searching encoder quality and, when needed, image dimensions. Download as JPG, WebP, or PNG.",
    thumbnail: `${BASE}images/sample_image_compressor.webp`,
    href: "/image-compressor",
    icon: "fileImage",
    tags: ["compress", "file size", "optimize", "jpeg", "webp", "target kb"],
  },
  {
    id: "image-resizer",
    category: "Edit",
    title: "Image Resizer",
    description:
      "Resize a batch of images to exact pixels or a shared percentage, keep each file's own shape, and download one ZIP as PNG, JPG, or WebP.",
    thumbnail: `${BASE}images/sample_image_resizer.webp`,
    href: "/image-resizer",
    icon: "image",
    tags: ["resize", "resizer", "dimensions", "scale", "downscale", "preset"],
  },
  {
    id: "image-splitter",
    category: "Edit",
    title: "Image Splitter",
    description:
      "Split one image into tiles for carousels and profile grids: a seamless 1 × 3 panorama, a story strip, or a 2 × 2, 2 × 3 or 3 × 3 grid, as single tiles or one ZIP.",
    thumbnail: `${BASE}images/sample_image_splitter.webp`,
    href: "/image-splitter",
    icon: "scissors",
    tags: ["split", "tiles", "carousel", "grid", "instagram", "panorama"],
  },
  {
    id: "redact-brush",
    category: "Edit",
    title: "Redact Brush",
    description:
      "Drag regions over names, faces, plates and secrets in a screenshot or photo and cover them with pixelation, blur or a solid fill before sharing.",
    thumbnail: `${BASE}images/sample_redact_brush.webp`,
    href: "/redact-brush",
    icon: "eyeOff",
    tags: ["redact", "blur", "pixelate", "censor", "privacy", "screenshot"],
  },
  {
    id: "image-adjust",
    category: "Edit",
    title: "Image Adjust",
    description:
      "Adjust white balance, brightness, contrast, saturation and hue in one pass, then download the result at its original size as PNG, JPG, or WebP.",
    thumbnail: `${BASE}images/sample_image_adjust.webp`,
    href: "/image-adjust",
    icon: "sliders",
    tags: [
      "adjust",
      "brightness",
      "contrast",
      "saturation",
      "hue",
      "white balance",
    ],
  },
  {
    id: "html-to-image",
    category: "Convert",
    title: "HTML to Image",
    description:
      "Render pasted HTML or same-origin pages into exportable screenshots with viewport presets, device framing, padding, and shadow.",
    thumbnail: `${BASE}images/sample_html_toimage.webp`,
    href: "/html-to-image",
    icon: "layers",
    tags: ["html", "screenshot", "website", "capture", "iframe", "export"],
  },
  {
    id: "face-blur",
    category: "Edit",
    title: "Face Blur Tool",
    description:
      "Detect faces offline, click which regions stay blurred, and export image-safe results with blur, pixelate, or mosaic masking.",
    thumbnail: `${BASE}images/sample_face_blur.webp`,
    href: "/face-blur",
    icon: "scanText",
    tags: [
      "face blur",
      "privacy",
      "detect faces",
      "pixelate",
      "mosaic",
      "offline",
    ],
  },
  {
    id: "advanced-cropper",
    category: "Edit",
    title: "Advanced Cropper",
    description:
      "Crop with aspect templates, shaped masks, zoom, rotation, drag repositioning, and export-ready background options.",
    thumbnail: `${BASE}images/sample_advanced_cropper.webp`,
    href: "/advanced-cropper",
    icon: "fileImage",
    tags: ["crop", "mask", "aspect ratio", "rotate", "shape crop", "editor"],
  },
  {
    id: "meme-generator",
    category: "Create",
    title: "Meme Generator",
    description:
      "Choose a classic meme template, add draggable text or sticker layers, auto-fit captions, and export your finished meme offline.",
    thumbnail: `${BASE}images/sample_meme_generator.webp`,
    href: "/meme-generator",
    icon: "sparkles",
    tags: ["meme", "template", "caption", "generator", "funny", "stickers"],
  },
  {
    id: "watermark-tool",
    category: "Edit",
    title: "Watermark Tool",
    description:
      "Apply text, image, tiled, and template watermarks with drag controls, layer editing, and batch ZIP export in a wider editor layout.",
    thumbnail: `${BASE}images/sample_watermark_tool.webp`,
    href: "/watermark-tool",
    icon: "layers",
    tags: [
      "watermark",
      "batch",
      "text overlay",
      "brand",
      "copyright",
      "editor",
    ],
  },
  {
    id: "background-remover",
    category: "Edit",
    title: "Background Remover",
    description:
      "Remove image backgrounds offline with a worker-based segmentation pipeline, then export transparent or replaced-background versions.",
    thumbnail: `${BASE}images/sample_background_remover.webp`,
    href: "/background-remover",
    icon: "image",
    tags: [
      "background remover",
      "cutout",
      "transparent png",
      "segmentation",
      "offline",
      "editor",
    ],
  },
];

export default tools;
