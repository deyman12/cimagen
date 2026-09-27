import { useEffect, useMemo, useRef, useState } from "react";
import {
  BLUR_EFFECT_OPTIONS,
  DEFAULT_FACE_BLUR_SETTINGS,
  EXPORT_FORMATS,
  FACE_MASK_SHAPE_OPTIONS,
  PREVIEW_MAX_DIMENSION,
  type FaceBlurSettings,
} from "../lib/faceBlurConstants.js";
import {
  detectFaces,
  drawCanvasSurface,
  fitCanvasToMaxDimension,
  readFileAsDataUrl,
  syncFaceActivity,
  type FaceDetection,
} from "../lib/index.js";
import { renderFaceBlurPreview } from "../lib/blurPipeline.js";
import { sourceToCanvas } from "../../../shared/lib/canvasUtils.js";
import useBeforeAfterSlider from "./useBeforeAfterSlider.js";
import useFaceBlurExport from "./useFaceBlurExport.js";
import useFaceDetectionModels from "./useFaceDetectionModels.js";
import {
  getImageAcceptAttribute,
  isValidImage,
  isValidSize,
} from "../../../shared/lib/fileValidation.js";

/** Best-effort message extraction; preserves the original `.message || fallback` reads. */
function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "";
}

function openFilePicker(input: HTMLInputElement | null): void {
  if (!input) return;

  if (typeof input.showPicker === "function") {
    try {
      input.showPicker();
      return;
    } catch {
      // Fall back to click when showPicker is unavailable.
    }
  }

  input.click();
}

/** Detection metadata surfaced on the result card. */
interface DetectionInfo {
  backend: string;
  model: string;
  note: string;
  warning: string | null;
}

export type FaceBlurViewModel = ReturnType<typeof useFaceBlur>;
export type FaceBlurPreviewCardProps = FaceBlurViewModel["previewCard"];
export type FaceBlurSettingsCardProps = FaceBlurViewModel["settingsCard"];
export type FaceBlurResultDetailsCardProps =
  FaceBlurViewModel["resultDetailsCard"];

export default function useFaceBlur() {
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [imageFilename, setImageFilename] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isDetecting, setIsDetecting] = useState(false);
  const [isRendering, setIsRendering] = useState(false);
  const [faces, setFaces] = useState<FaceDetection[]>([]);
  const [detectionInfo, setDetectionInfo] = useState<DetectionInfo | null>(
    null,
  );
  const [previewSourceCanvas, setPreviewSourceCanvas] =
    useState<HTMLCanvasElement | null>(null);
  const [settings, setSettings] = useState<FaceBlurSettings>(
    DEFAULT_FACE_BLUR_SETTINGS,
  );

  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const originalCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const processedCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const modelState = useFaceDetectionModels();
  const comparisonSlider = useBeforeAfterSlider(50);
  const { isExporting, exportImage } = useFaceBlurExport({
    imageSrc,
    faces,
    settings,
    onError: setError,
  });

  useEffect(() => {
    if (!imageSrc || !modelState.selectedModel) {
      setFaces([]);
      setPreviewSourceCanvas(null);
      setDetectionInfo(null);
      return undefined;
    }

    let active = true;
    // NOTE: captured into a local so the async callbacks keep the non-null
    // narrowing established by the guard above.
    const selectedModel = modelState.selectedModel;
    setIsDetecting(true);
    setError(null);

    detectFaces(imageSrc, {
      modelId: selectedModel.id,
      previewMaxDimension: PREVIEW_MAX_DIMENSION,
      detectionSensitivity: settings.detectionSensitivity,
      maxDetectedFaces: selectedModel.maxDetectedFaces || settings.maxDetectedFaces,
    })
      .then((result) => {
        if (!active) return;
        setPreviewSourceCanvas(result.previewCanvas);
        setFaces((current) => syncFaceActivity(current, result.faces));
        setDetectionInfo({
          backend: result.backend,
          model: result.model,
          note: result.note,
          warning: result.warning,
        });
        // First detection is also where the model card learns which
        // backend actually initialized — the hook no longer preloads it.
        modelState.reportRuntimeInfo({
          modelId: result.modelId,
          backend: result.backend,
          note: result.note,
        });
      })
      .catch((detectionError) => {
        console.error(detectionError);
        if (active) {
          const message = getErrorMessage(detectionError);
          setError(message || "Face detection failed.");
          setFaces([]);
          setDetectionInfo(null);
          // Preserve the model card's "unavailable" reporting that the
          // old mount-time preload showed when initialization failed.
          modelState.reportRuntimeInfo({
            modelId: selectedModel.id,
            backend: "unavailable",
            note: message || selectedModel.note,
          });
        }
      })
      .finally(() => {
        if (active) {
          setIsDetecting(false);
        }
      });

    return () => {
      active = false;
    };
  }, [
    imageSrc,
    modelState.selectedModel,
    modelState.reportRuntimeInfo,
    settings.detectionSensitivity,
    settings.maxDetectedFaces,
  ]);

  useEffect(() => {
    if (!imageSrc) {
      if (originalCanvasRef.current) {
        const context = originalCanvasRef.current.getContext("2d");
        // NOTE: canvas already mounted for a loaded image; 2D context is present.
        context!.clearRect(
          0,
          0,
          originalCanvasRef.current.width,
          originalCanvasRef.current.height,
        );
      }
      if (processedCanvasRef.current) {
        const context = processedCanvasRef.current.getContext("2d");
        // NOTE: canvas already mounted for a loaded image; 2D context is present.
        context!.clearRect(
          0,
          0,
          processedCanvasRef.current.width,
          processedCanvasRef.current.height,
        );
      }
      return undefined;
    }

    if (renderDebounceRef.current) {
      clearTimeout(renderDebounceRef.current);
    }

    let active = true;
    renderDebounceRef.current = setTimeout(async () => {
      setIsRendering(true);

      try {
        const baseCanvas =
          previewSourceCanvas ||
          fitCanvasToMaxDimension(
            await sourceToCanvas(imageSrc),
            PREVIEW_MAX_DIMENSION,
          );
        if (!active) return;

        drawCanvasSurface(originalCanvasRef.current, baseCanvas);
        const processedCanvas =
          renderFaceBlurPreview(baseCanvas, faces, settings) || baseCanvas;
        drawCanvasSurface(processedCanvasRef.current, processedCanvas);
      } catch (renderError) {
        console.error(renderError);
        if (active) {
          setError(
            getErrorMessage(renderError) ||
              "Failed to render face blur preview.",
          );
        }
      } finally {
        if (active) {
          setIsRendering(false);
        }
      }
    }, 120);

    return () => {
      active = false;
      if (renderDebounceRef.current) {
        clearTimeout(renderDebounceRef.current);
      }
    };
  }, [imageSrc, previewSourceCanvas, faces, settings]);

  const handleFileSelect = async (file: File | null): Promise<void> => {
    if (!file) return;

    if (!isValidImage(file)) {
      setError("Please select a valid image file (PNG, JPG, or WEBP).");
      return;
    }

    if (!isValidSize(file, 20)) {
      setError("Image is too large. Please use an image under 20MB.");
      return;
    }

    try {
      const dataUrl = await readFileAsDataUrl(file);
      setError(null);
      setImageFilename(file.name);
      setImageSrc(dataUrl);
      setFaces([]);
      setDetectionInfo(null);
    } catch (readError) {
      setError(getErrorMessage(readError));
    }
  };

  const handleImageInputChange = (
    event: React.ChangeEvent<HTMLInputElement>,
  ): void => {
    handleFileSelect(event.target.files?.[0] || null);
    event.target.value = "";
  };

  const updateSetting = <K extends keyof FaceBlurSettings>(
    key: K,
    value: FaceBlurSettings[K],
  ): void => {
    setSettings((current) =>
      // NOTE: the computed-key spread widens to `FaceBlurSettings & {[x:string]:…}`,
      // so the erased cast restores the intended single-key update.
      ({ ...current, [key]: value }) as FaceBlurSettings,
    );
  };

  const removeImage = (): void => {
    setImageSrc(null);
    setImageFilename("");
    setFaces([]);
    setPreviewSourceCanvas(null);
    setDetectionInfo(null);
    setError(null);
    if (imageInputRef.current) {
      imageInputRef.current.value = "";
    }
  };

  const toggleFace = (faceId: string): void => {
    setFaces((current) =>
      current.map((face) =>
        face.id === faceId ? { ...face, active: !face.active } : face,
      ),
    );
  };

  const setAllFacesActive = (active: boolean): void => {
    setFaces((current) => current.map((face) => ({ ...face, active })));
  };

  const resultSummary = useMemo(
    () =>
      [
        ["Detected", faces.length],
        ["Blurred", faces.filter((face) => face.active).length],
        ["Method", settings.effect],
        ["Detector", detectionInfo?.model || "-"],
      ] as Array<[string, string | number]>,
    [detectionInfo?.model, faces, settings.effect],
  );

  const crowdedHint = useMemo(() => {
    if (faces.length < 5 || modelState.selectedTier === "heavy") {
      return null;
    }

    return "Detected faces: crowded mode recommended for stronger small-face coverage.";
  }, [faces.length, modelState.selectedTier]);

  return {
    error,
    previewCard: {
      comparisonSlider,
      faces,
      hasImage: Boolean(imageSrc),
      imageFilename,
      imageInputRef,
      imageSrc,
      inputAccept: getImageAcceptAttribute(),
      isBusy: isDetecting || isRendering,
      originalCanvasRef,
      processedCanvasRef,
      showBoxes: settings.showBoxes,
      onFileSelect: handleFileSelect,
      onImageInputChange: handleImageInputChange,
      onOpenImagePicker: () => openFilePicker(imageInputRef.current),
      onRemoveImage: removeImage,
      onToggleFace: toggleFace,
    },
    settingsCard: {
      activeFaceCount: faces.filter((face) => face.active).length,
      crowdedHint,
      faceCount: faces.length,
      hasImage: Boolean(imageSrc),
      modelState,
      effectOptions: BLUR_EFFECT_OPTIONS,
      shapeOptions: FACE_MASK_SHAPE_OPTIONS,
      settings,
      onSetAllFacesActive: setAllFacesActive,
      onUpdateSetting: updateSetting,
    },
    resultDetailsCard: {
      crowdedHint,
      detectionInfo,
      exportFormats: EXPORT_FORMATS,
      faces,
      isExporting,
      resultSummary,
      onExport: exportImage,
    },
  };
}
