import { useEffect, useMemo, useRef, useState } from "react";
import {
  BLUR_EFFECT_OPTIONS,
  DEFAULT_FACE_BLUR_SETTINGS,
  EXPORT_FORMATS,
  FACE_MASK_SHAPE_OPTIONS,
  PREVIEW_MAX_DIMENSION,
} from "../lib/faceBlurConstants.js";
import {
  detectFaces,
  syncFaceActivity,
  type FaceDetection,
} from "../lib/index.js";
import { renderFaceBlurPreview } from "../lib/blurPipeline.js";
import { resolvePixelScale } from "../lib/faceBlurCanvas.js";
import {
  createDefaultManualRegion,
  filterDetectionsOutsideManualRegions,
  nextManualRegionId,
} from "../lib/manualRegionGeometry.js";
import {
  drawCanvasSurface,
  fitCanvasToMaxDimension,
  sourceToCanvas,
} from "../../../shared/lib/canvasUtils.js";
import useBeforeAfterSlider from "../../../shared/hooks/useBeforeAfterSlider.js";
import useResettableSettings from "../../../shared/hooks/useResettableSettings.js";
import useFaceBlurExport from "./useFaceBlurExport.js";
import useFaceDetectionModels from "./useFaceDetectionModels.js";
import useImageFileInput from "../../../shared/hooks/useImageFileInput.js";
import { getImageAcceptAttribute } from "../../../shared/lib/fileValidation.js";

/** Best-effort message extraction; preserves the original `.message || fallback` reads. */
function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "";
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
  // QR-1: hand-added and user-corrected regions. Deliberately a SEPARATE array
  // from `faces` — syncFaceActivity() maps over detector output only, so a
  // manual region can never be silently dropped by a detection re-run
  // (DEC-Q4-3). Detected boxes graduate into this array when the user drags
  // one, keeping the same id so the overlay's DOM node survives the edit.
  const [manualRegions, setManualRegions] = useState<FaceDetection[]>([]);
  const [detectionInfo, setDetectionInfo] = useState<DetectionInfo | null>(
    null,
  );
  const [previewSourceCanvas, setPreviewSourceCanvas] =
    useState<HTMLCanvasElement | null>(null);
  // Full-resolution edge of the loaded image, from the detection pass. The
  // preview canvas is downscaled to PREVIEW_MAX_DIMENSION; its absolute-pixel
  // blur must be scaled by how much it shrank, or the preview over-blurs the
  // downloaded file (owner Area 3: preview ≠ export).
  const [sourceDims, setSourceDims] = useState<
    { width: number; height: number } | null
  >(null);
  const { settings, updateSetting, resetSettings, isDirty } =
    useResettableSettings(DEFAULT_FACE_BLUR_SETTINGS);

  // Behavior freeze: the original handleFileSelect deferred every state write
  // until the read resolved, and a failed read only set the message (it never
  // cleared error/filename/src/faces). onError therefore ignores the null
  // signal and onImage replays the whole success path.
  const fileInput = useImageFileInput({
      acceptPaste: true,
    onError: (message) => {
      if (message) {
        setError(message);
      }
    },
    onImage: (file, src) => {
      setError(null);
      setImageFilename(file.name);
      setImageSrc(src);
      setFaces([]);
      // Manual regions are geometry over THIS image; a new image starts clean.
      setManualRegions([]);
      setDetectionInfo(null);
    },
  });
  const imageInputRef = fileInput.inputRef;
  const originalCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const processedCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // The detection effect must not re-run when a manual region changes (that
  // would re-fetch/re-infer on every drag), so it reads the latest manual set
  // through a ref instead of a dependency. The ref is synced in an effect, not
  // during render.
  const manualRegionsRef = useRef<FaceDetection[]>(manualRegions);
  useEffect(() => {
    manualRegionsRef.current = manualRegions;
  }, [manualRegions]);

  // Single list the render preview and the export both consume. Order: detector
  // boxes first, then manual/corrected ones. Both are FaceDetection-shaped, so
  // applyFaceBlurToCanvas blurs them with identical method/shape/strength.
  const regions = useMemo(
    () => [...faces, ...manualRegions],
    [faces, manualRegions],
  );

  const modelState = useFaceDetectionModels();
  const comparisonSlider = useBeforeAfterSlider(50);
  const { exportingFormats, exportImage } = useFaceBlurExport({
    imageSrc,
    regions,
    settings,
    onError: setError,
  });

  useEffect(() => {
    if (!imageSrc || !modelState.selectedModel) {
      setFaces([]);
      setPreviewSourceCanvas(null);
      setSourceDims(null);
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
      minFaceConfidence: settings.minFaceConfidence,
      maxDetectedFaces: selectedModel.maxDetectedFaces || settings.maxDetectedFaces,
    })
      .then((result) => {
        if (!active) return;
        setPreviewSourceCanvas(result.previewCanvas);
        setSourceDims({ width: result.sourceWidth, height: result.sourceHeight });
        // Reconcile activity against the previous detector set, then drop any
        // fresh detection the user has already drawn over — an edited face must
        // not come back as a second, misplaced automatic box on this re-run.
        setFaces((current) =>
          filterDetectionsOutsideManualRegions(
            syncFaceActivity(current, result.faces),
            manualRegionsRef.current,
          ),
        );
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
          setSourceDims(null);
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
    settings.minFaceConfidence,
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
        let baseCanvas: HTMLCanvasElement;
        let sourceMax: number;
        if (previewSourceCanvas) {
          baseCanvas = previewSourceCanvas;
          sourceMax = sourceDims
            ? Math.max(sourceDims.width, sourceDims.height)
            : Math.max(baseCanvas.width, baseCanvas.height);
        } else {
          const fullCanvas = await sourceToCanvas(imageSrc);
          sourceMax = Math.max(fullCanvas.width, fullCanvas.height);
          baseCanvas = fitCanvasToMaxDimension(fullCanvas, PREVIEW_MAX_DIMENSION);
        }
        if (!active) return;

        // The preview runs on a downscaled canvas while the export runs on the
        // full source; the blur/pixelate/feather radii are calibrated in source
        // pixels, so the preview multiplies them by its shrink factor. On an
        // image that already fits (factor 1) this equals the export exactly;
        // unconditionally this makes the preview a faithful miniature of the
        // downloaded file rather than an over-blurred miniature of it.
        const previewMax = Math.max(baseCanvas.width, baseCanvas.height);
        const pixelScale =
          sourceMax > 0 ? resolvePixelScale(previewMax / sourceMax) : 1;

        drawCanvasSurface(originalCanvasRef.current, baseCanvas);
        const processedCanvas =
          renderFaceBlurPreview(baseCanvas, regions, {
            ...settings,
            pixelScale,
          }) || baseCanvas;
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
  }, [imageSrc, previewSourceCanvas, sourceDims, regions, settings]);


  const removeImage = (): void => {
    setImageSrc(null);
    setImageFilename("");
    setFaces([]);
    setManualRegions([]);
    setPreviewSourceCanvas(null);
    setSourceDims(null);
    setDetectionInfo(null);
    setError(null);
    fileInput.clearInput();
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

  const addManualRegion = (): void => {
    setManualRegions((current) => [
      ...current,
      {
        ...createDefaultManualRegion(nextManualRegionId(), current.length),
        score: 1,
        active: true,
      },
    ]);
  };

  const removeManualRegion = (regionId: string): void => {
    setManualRegions((current) => current.filter((region) => region.id !== regionId));
  };

  // One path for every user edit of a box's geometry (move or resize). A manual
  // region updates in place; a detected face graduates into `manualRegions`
  // under its SAME id, so (a) the overlay's keyed DOM node — and any pointer
  // capture on it — is not torn down mid-drag, and (b) the corrected box is now
  // reconciliation-immune for every future detection re-run.
  const editRegionGeometry = (
    regionId: string,
    rect: Pick<FaceDetection, "x" | "y" | "width" | "height">,
  ): void => {
    setManualRegions((current) => {
      if (current.some((region) => region.id === regionId)) {
        return current.map((region) =>
          region.id === regionId ? { ...region, ...rect } : region,
        );
      }
      const graduating = faces.find((face) => face.id === regionId);
      if (!graduating) {
        return current;
      }
      return [...current, { ...graduating, ...rect, active: true }];
    });
    setFaces((current) =>
      current.some((face) => face.id === regionId)
        ? current.filter((face) => face.id !== regionId)
        : current,
    );
  };

  const blurredCount =
    faces.filter((face) => face.active).length + manualRegions.length;

  const resultSummary = useMemo(
    () =>
      [
        ["Detected", faces.length],
        ["Manual", manualRegions.length],
        ["Blurred", blurredCount],
        ["Method", settings.effect],
        ["Detector", detectionInfo?.model || "-"],
      ] as Array<[string, string | number]>,
    [blurredCount, detectionInfo?.model, faces.length, manualRegions.length, settings.effect],
  );

  const crowdedHint = useMemo(() => {
    if (faces.length < 5 || modelState.selectedTier === "heavy") {
      return null;
    }

    return "Detected faces: crowded mode recommended for stronger small-face coverage.";
  }, [faces.length, modelState.selectedTier]);

  // The zero-face path used to leave the user with a bare "0 detected" chip and
  // no way to tell "nothing found" from "still looking".
  const noFaceHint = useMemo(() => {
    if (
      !imageSrc ||
      error ||
      isDetecting ||
      isRendering ||
      faces.length > 0 ||
      manualRegions.length > 0
    ) {
      return null;
    }

    return "No faces detected. Try a clearer, front-facing photo, lower the minimum face confidence, pick a stronger model, or add a blur area yourself.";
  }, [error, faces.length, imageSrc, isDetecting, isRendering, manualRegions.length]);

  return {
    error,
    previewCard: {
      comparisonSlider,
      faces,
      manualRegions,
      hasImage: Boolean(imageSrc),
      imageFilename,
      imageInputRef,
      imageSrc,
      inputAccept: getImageAcceptAttribute(),
      isBusy: isDetecting || isRendering,
      originalCanvasRef,
      processedCanvasRef,
      showBoxes: settings.showBoxes,
      onAddManualRegion: addManualRegion,
      onEditRegionGeometry: editRegionGeometry,
      onFileSelect: fileInput.selectFile,
      onImageInputChange: fileInput.onInputChange,
      onOpenImagePicker: fileInput.open,
      onRemoveImage: removeImage,
      onRemoveManualRegion: removeManualRegion,
      onToggleFace: toggleFace,
    },
    settingsCard: {
      canResetSettings: isDirty,
      onResetSettings: resetSettings,
      activeFaceCount: blurredCount,
      crowdedHint,
      faceCount: faces.length,
      manualRegionCount: manualRegions.length,
      hasImage: Boolean(imageSrc),
      modelState,
      noFaceHint,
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
      regions,
      exportingFormats,
      resultSummary,
      onExport: exportImage,
    },
  };
}
