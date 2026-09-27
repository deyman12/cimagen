import { useEffect, useMemo, useRef, useState } from "react";
import {
  getImageAcceptAttribute,
  isValidImage,
  isValidSize,
} from "../../../shared/lib/fileValidation.js";
import {
  buildOcrExportMetadata,
  buildOcrJsonPayload,
  countOcrWords,
  downloadOcrJson,
  downloadOcrText,
  getOcrLanguageOption,
  OCR_LANGUAGE_OPTIONS,
  recognizeImageText,
  type OcrLanguageOption,
  type OcrLanguageValue,
} from "../lib/index.js";

export type OcrCopyKey = "text" | "json";

function openFilePicker(input: HTMLInputElement | null): void {
  if (!input) {
    return;
  }

  if (typeof input.showPicker === "function") {
    try {
      input.showPicker();
      return;
    } catch {
      // Fall through to click.
    }
  }

  input.click();
}

function formatOcrStatus(status: string | undefined): string {
  if (!status) {
    return "Preparing OCR";
  }

  return status
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (match) => match.toUpperCase());
}

export type OcrReaderViewModel = ReturnType<typeof useOcrReader>;
export type OcrExportCardProps = OcrReaderViewModel["exportCard"];
export type OcrResultCardProps = OcrReaderViewModel["resultCard"];
export type OcrSettingsCardProps = OcrReaderViewModel["settingsCard"];

export default function useOcrReader() {
  const [copyState, setCopyState] = useState<OcrCopyKey | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [imageFilename, setImageFilename] = useState("");
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  // NOTE: module constant is non-empty, so index 0 is always defined.
  const [language, setLanguage] = useState<OcrLanguageValue>(
    OCR_LANGUAGE_OPTIONS[0]!.value,
  );
  const [ocrText, setOcrText] = useState("");
  const [progress, setProgress] = useState(0);
  const [statusText, setStatusText] = useState("Preparing OCR");
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const requestRef = useRef(0);
  const copyTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimeoutRef.current) {
        clearTimeout(copyTimeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!imageSrc) {
      setIsProcessing(false);
      setProgress(0);
      setStatusText("Preparing OCR");
      return;
    }

    let active = true;
    const requestId = requestRef.current + 1;
    requestRef.current = requestId;
    const languageOption = getOcrLanguageOption(language);
    // Capture the truthy image source so the async closure below passes a
    // narrowed `string` (behavior identical to referencing imageSrc directly).
    const imageSource = imageSrc;

    setIsProcessing(true);
    setError(null);
    setProgress(0);
    setStatusText(`Reading ${languageOption.label}`);

    (async () => {
      try {
        const nextText = await recognizeImageText({
          imageSource,
          language,
          onProgress: ({ progress: nextProgress, status }) => {
            if (!active || requestRef.current !== requestId) {
              return;
            }

            setProgress(nextProgress);
            setStatusText(formatOcrStatus(status));
          },
        });

        if (!active || requestRef.current !== requestId) {
          return;
        }

        setOcrText(nextText.trim());
      } catch (processingError) {
        console.error(processingError);

        if (!active || requestRef.current !== requestId) {
          return;
        }

        setOcrText("");
        // Preserve the failure classification (network vs. processing) from
        // the real error instead of always blaming the image.
        const message =
          processingError instanceof Error
            ? processingError.message.trim()
            : "";
        setError(
          message ||
            "Failed to extract text. Please try again with a clearer image.",
        );
      } finally {
        if (active && requestRef.current === requestId) {
          setIsProcessing(false);
          setStatusText("Ready");
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [imageSrc, language]);

  const languageOption = useMemo<OcrLanguageOption>(
    () => getOcrLanguageOption(language),
    [language],
  );
  const hasImage = Boolean(imageSrc);
  const hasText = ocrText.trim().length > 0;
  const exportMetadata = useMemo(
    () =>
      buildOcrExportMetadata({
        languageLabel: languageOption.label,
        text: ocrText,
      }),
    [languageOption.label, ocrText],
  );

  const setCopied = (key: OcrCopyKey): void => {
    if (copyTimeoutRef.current) {
      clearTimeout(copyTimeoutRef.current);
    }

    setCopyState(key);
    copyTimeoutRef.current = setTimeout(() => {
      setCopyState(null);
    }, 1800);
  };

  const copyText = async (key: OcrCopyKey, value: string): Promise<void> => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(key);
    } catch {
      setError("Failed to copy text. Please try again.");
    }
  };

  const handleFileSelect = (file: File | null): void => {
    if (!file) {
      return;
    }

    if (!isValidImage(file)) {
      setError(
        "Please select a valid image file (JPEG, PNG, WebP, GIF, BMP, or SVG).",
      );
      return;
    }

    if (!isValidSize(file, 20)) {
      setError("Image is too large. Please use an image under 20MB.");
      return;
    }

    setError(null);
    setImageFilename(file.name);
    setOcrText("");
    setProgress(0);
    setStatusText("Preparing OCR");

    const reader = new FileReader();
    reader.onload = (event) => {
      // NOTE (FileReader narrowing, per svg/ico precedent): readAsDataURL always
      // resolves to a string, so a non-string result never occurs; the `|| null`
      // preserves the original coercion of an empty value to null.
      const result =
        typeof event.target?.result === "string" ? event.target.result : "";
      setImageSrc(result || null);
    };
    reader.onerror = () => {
      setError("Failed to read the file. Please try again.");
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveImage = (): void => {
    requestRef.current += 1;
    setError(null);
    setImageFilename("");
    setImageSrc(null);
    setOcrText("");
    setProgress(0);
    setStatusText("Preparing OCR");

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleDownloadText = (): void => {
    downloadOcrText({ imageFilename, text: ocrText });
  };

  const handleDownloadJson = (): void => {
    downloadOcrJson(
      buildOcrJsonPayload({
        imageFilename,
        language,
        languageLabel: languageOption.label,
        text: ocrText,
      }),
    );
  };

  return {
    error,
    exportCard: {
      copiedKey: copyState,
      disabled: !hasImage || !hasText,
      exportMetadata,
      hasImage,
      hasText,
      onCopyJson: () =>
        copyText(
          "json",
          JSON.stringify(
            buildOcrJsonPayload({
              imageFilename,
              language,
              languageLabel: languageOption.label,
              text: ocrText,
            }),
            null,
            2,
          ),
        ),
      onCopyText: () => copyText("text", ocrText),
      onDownloadJson: handleDownloadJson,
      onDownloadText: handleDownloadText,
    },
    resultCard: {
      fileInputRef,
      hasImage,
      imageFilename,
      imageSrc,
      inputAccept: getImageAcceptAttribute(),
      isDragging,
      isProcessing,
      ocrText,
      onDragLeave: (event: React.DragEvent<HTMLDivElement>) => {
        event.preventDefault();
        setIsDragging(false);
      },
      onDragOver: (event: React.DragEvent<HTMLDivElement>) => {
        event.preventDefault();
        setIsDragging(true);
      },
      onDrop: (event: React.DragEvent<HTMLDivElement>) => {
        event.preventDefault();
        setIsDragging(false);
        handleFileSelect(event.dataTransfer.files?.[0] || null);
      },
      onImageInputChange: (
        event: React.ChangeEvent<HTMLInputElement>,
      ) => {
        handleFileSelect(event.target.files?.[0] || null);
        event.target.value = "";
      },
      onOpenImagePicker: () => openFilePicker(fileInputRef.current),
      onRemoveImage: handleRemoveImage,
      onTextChange: setOcrText,
      progress,
      statusText,
      wordCount: countOcrWords(ocrText),
    },
    settingsCard: {
      language,
      languageOption,
      languageOptions: OCR_LANGUAGE_OPTIONS,
      onLanguageChange: setLanguage,
    },
  };
}
