import { Link } from "react-router-dom";
import {
  AlertCircle,
  ArrowLeft,
  Copy,
  Download,
  ImageIcon,
  Layers3,
  Loader2,
  Lock,
  Plus,
  RotateCcw,
  Trash2,
  Type,
  Upload,
} from "lucide-react";
import CreatorCheckbox from "../../shared/ui/CreatorCheckbox.tsx";
import CreatorSelect from "../../shared/ui/CreatorSelect.tsx";
import CreatorUploadDropzone from "../../shared/ui/CreatorUploadDropzone.tsx";
import WatermarkSelectionOverlay from "../../shared/ui/WatermarkSelectionOverlay.tsx";
import SEO from "../../shared/ui/SEO.tsx";
import { getImageAcceptAttribute } from "../../shared/lib/fileValidation.js";
import useWatermarkEditor from "./hooks/useWatermarkEditor.js";
import WatermarkImageStrip from "./components/WatermarkImageStrip.tsx";
import WatermarkTemplatePreview from "./components/WatermarkTemplatePreview.tsx";
import { createTextLayer, getColorInputValue } from "./lib/index.js";

export default function WatermarkTool() {
  const {
    imageItems,
    activeImageId,
    isDragging,
    setIsDragging,
    error,
    isRendering,
    isExporting,
    rendered,
    showGrid,
    setShowGrid,
    selectedLayerId,
    setSelectedLayerId,
    selectionVisible,
    guides,
    format,
    setFormat,
    quality,
    setQuality,
    scaleMultiplier,
    setScaleMultiplier,
    filePrefix,
    setFilePrefix,
    layers,
    setLayers,
    imageInputRef,
    watermarkInputRef,
    previewAreaRef,
    baseCanvasRef,
    watermarkCanvasRef,
    previewStripRef,
    imageSrc,
    imageFilename,
    selectedLayer,
    templateGroups,
    selectedBound,
    updateLayer,
    handleBaseImages,
    handleWatermarkImage,
    handlePreviewPointerDown,
    handleSelectionTransform,
    applyTemplate,
    handleStripWheel,
    handleStripPointerDown,
    handleStripPointerMove,
    handleStripPointerUp,
    handleRangeWheel,
    duplicateLayer,
    exportSingle,
    exportBatch,
    setActiveImageId,
  } = useWatermarkEditor();

  return (
    <>
      <SEO pageKey="watermark-tool" />
      <div
        className="watermark-editor w-full px-3 sm:px-5 lg:px-6 py-6 animate-fade-in"
        style={{ maxWidth: "1840px", margin: "0 auto" }}
        onWheelCapture={handleRangeWheel}
      >
        <div className="flex items-center justify-between mb-6">
          <Link
            to="/"
            className="flex items-center gap-2 text-sm font-medium no-underline transition-colors"
            style={{ color: "var(--text-secondary)" }}
            onMouseEnter={(event) =>
              (event.currentTarget.style.color = "var(--color-primary-500)")
            }
            onMouseLeave={(event) =>
              (event.currentTarget.style.color = "var(--text-secondary)")
            }
          >
            <ArrowLeft size={16} />
            Back
          </Link>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setLayers([createTextLayer()])}
              className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium cursor-pointer border-none"
              style={{
                backgroundColor: "var(--bg-tertiary)",
                color: "var(--text-primary)",
              }}
            >
              <RotateCcw size={16} /> Reset
            </button>
            <button
              onClick={exportSingle}
              disabled={!imageSrc || isExporting}
              className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white cursor-pointer border-none disabled:opacity-50 disabled:cursor-not-allowed"
              style={{ backgroundColor: "var(--color-primary-600)" }}
            >
              {isExporting ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <Download size={16} />
              )}{" "}
              Export
            </button>
          </div>
        </div>

        <div className="mb-6">
          <h1
            className="text-2xl font-bold mb-1"
            style={{ color: "var(--text-primary)" }}
          >
            Image Watermark Tool
          </h1>
          <p className="text-sm" style={{ color: "var(--text-tertiary)" }}>
            A wider offline watermark editor with text, image, template, tiled,
            and batch workflows plus draggable layer positioning.
          </p>
        </div>

        {error && (
          <div
            className="mb-4 flex items-start gap-3 px-4 py-3 rounded-xl text-sm animate-fade-in"
            style={{
              backgroundColor: "rgba(239, 68, 68, 0.08)",
              border: "1px solid rgba(239, 68, 68, 0.2)",
              color: "#ef4444",
            }}
          >
            <AlertCircle size={18} className="flex-shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.55fr)_680px] gap-6 items-start">
          <div className="space-y-4">
            <div
              ref={previewAreaRef}
              className="rounded-xl border p-3"
              style={{
                borderColor: "var(--border-color)",
                backgroundColor: "var(--card-bg)",
                boxShadow: "var(--card-shadow)",
              }}
            >
              {!imageSrc ? (
                <CreatorUploadDropzone
                  isDragging={isDragging}
                  desktopMinHeightClass="sm:min-h-[520px]"
                  dragIcon={Upload}
                  idleIcon={Upload}
                  onOpenImagePicker={() => imageInputRef.current?.click()}
                  onDrop={(event) => {
                    event.preventDefault();
                    setIsDragging(false);
                    handleBaseImages(Array.from(event.dataTransfer.files || []));
                  }}
                  onDragOver={(event) => {
                    event.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  title="Upload one or many base images to start editing"
                  description="PNG, JPG, WEBP supported. Multiple images enable batch workflow."
                />
              ) : (
                <div className="relative max-w-full flex justify-center">
                  <div className="relative inline-block mx-auto">
                    <canvas
                      ref={baseCanvasRef}
                      className="block absolute inset-0 w-full h-full"
                    />
                    <canvas
                      ref={watermarkCanvasRef}
                      className="block relative max-w-full h-auto"
                    />
                    <WatermarkSelectionOverlay
                      width={rendered?.baseLayer.width || 0}
                      height={rendered?.baseLayer.height || 0}
                      selectedBound={selectedBound}
                      selectedPreview={rendered?.selectedLayerCanvas || null}
                      guides={guides}
                      visible={selectionVisible && !selectedLayer?.lock}
                      showGrid={showGrid}
                      onTransform={handleSelectionTransform}
                      onBackgroundMouseDown={handlePreviewPointerDown}
                    />
                  </div>
                  {isRendering && (
                    <div
                      className="absolute inset-0 flex items-center justify-center"
                      style={{ backgroundColor: "rgba(15,23,42,0.16)" }}
                    >
                      <Loader2
                        size={24}
                        className="animate-spin"
                        style={{ color: "#fff" }}
                      />
                    </div>
                  )}
                </div>
              )}
            </div>

            {imageSrc && (
              <>
                <WatermarkImageStrip
                  items={imageItems}
                  activeImageId={activeImageId}
                  onSelect={setActiveImageId}
                  containerRef={previewStripRef}
                  onWheel={handleStripWheel}
                  onMouseDown={handleStripPointerDown}
                  onMouseMove={handleStripPointerMove}
                  onMouseUp={handleStripPointerUp}
                />

                <div
                  className="rounded-xl border p-4"
                  style={{
                    borderColor: "var(--border-color)",
                    backgroundColor: "var(--card-bg)",
                  }}
                >
                  <div className="flex flex-wrap gap-3 items-center justify-between">
                    <div className="flex items-center gap-2 min-w-0">
                      <ImageIcon
                        size={14}
                        style={{ color: "var(--text-tertiary)" }}
                      />
                      <span
                        className="text-sm truncate"
                        style={{ color: "var(--text-secondary)" }}
                      >
                        {imageFilename}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        onClick={() => setShowGrid((value) => !value)}
                        className="px-3 py-2 rounded-lg text-sm font-medium cursor-pointer border"
                        style={{
                          borderColor: "var(--border-color)",
                          backgroundColor: "var(--bg-tertiary)",
                          color: "var(--text-secondary)",
                        }}
                      >
                        <span className="inline-flex items-center gap-2">
                          <Layers3 size={14} />
                          <span>{showGrid ? "Hide Grid" : "Show Grid"}</span>
                        </span>
                      </button>
                      <button
                        onClick={duplicateLayer}
                        disabled={!selectedLayer}
                        className="px-3 py-2 rounded-lg text-sm font-medium cursor-pointer border disabled:opacity-50"
                        style={{
                          borderColor: "var(--border-color)",
                          backgroundColor: "var(--bg-tertiary)",
                          color: "var(--text-secondary)",
                        }}
                      >
                        <span className="inline-flex items-center gap-2">
                          <Copy size={14} />
                          <span>Duplicate Layer</span>
                        </span>
                      </button>
                      <button
                        onClick={exportSingle}
                        disabled={isExporting}
                        className="px-3 py-2 rounded-lg text-sm font-medium cursor-pointer border-none text-white disabled:opacity-50"
                        style={{ backgroundColor: "var(--color-primary-600)" }}
                      >
                        <span className="inline-flex items-center gap-2">
                          <Download size={14} />
                          <span>
                            {isExporting ? "Exporting..." : "Export Image"}
                          </span>
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>

          <div className="space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
              <div
                className="rounded-xl border p-4 space-y-4"
                style={{
                  borderColor: "var(--border-color)",
                  backgroundColor: "var(--card-bg)",
                  boxShadow: "var(--card-shadow)",
                }}
              >
                {!imageSrc && (
                  <div
                    className="rounded-lg border px-3 py-3 text-sm"
                    style={{
                      borderColor: "var(--border-color)",
                      backgroundColor: "var(--bg-secondary)",
                      color: "var(--text-tertiary)",
                    }}
                  >
                    Upload a base image to enable watermark templates, layer
                    controls, and editing tools.
                  </div>
                )}

                <fieldset
                  disabled={!imageSrc}
                  className={!imageSrc ? "space-y-4 opacity-60" : "space-y-4"}
                >
                  <div>
                    <p
                      className="text-sm font-medium mb-3"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      Watermark Type
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        onClick={() => {
                          const layer = createTextLayer();
                          setLayers((current) => [...current, layer]);
                          setSelectedLayerId(layer.id);
                        }}
                        className="flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-sm font-medium cursor-pointer border"
                        style={{
                          borderColor: "var(--border-color)",
                          backgroundColor: "var(--bg-tertiary)",
                          color: "var(--text-secondary)",
                        }}
                      >
                        <Type size={16} />
                        Text Layer
                      </button>
                      <button
                        onClick={() => watermarkInputRef.current?.click()}
                        className="flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-sm font-medium cursor-pointer border"
                        style={{
                          borderColor: "var(--border-color)",
                          backgroundColor: "var(--bg-tertiary)",
                          color: "var(--text-secondary)",
                        }}
                      >
                        <Upload size={16} />
                        Image Layer
                      </button>
                    </div>
                  </div>

                  <div>
                    <p
                      className="text-sm font-medium mb-3"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      Templates
                    </p>
                    <div className="space-y-4 max-h-72 overflow-y-auto pr-1">
                      {Object.entries(templateGroups).map(
                        ([category, templates]) => (
                          <div key={category}>
                            <p
                              className="text-xs font-semibold mb-2"
                              style={{ color: "var(--text-tertiary)" }}
                            >
                              {category}
                            </p>
                            <div className="grid grid-cols-2 gap-2">
                              {templates.map((template) => (
                                <button
                                  key={template.id}
                                  onClick={() => applyTemplate(template)}
                                  className="rounded-lg overflow-hidden cursor-pointer border text-left transition-all"
                                  style={{
                                    borderColor: "var(--border-color)",
                                    backgroundColor: "var(--bg-tertiary)",
                                    color: "var(--text-secondary)",
                                  }}
                                >
                                  <WatermarkTemplatePreview
                                    template={template}
                                  />
                                  <div className="px-3 py-2">
                                    <div className="text-[11px] font-semibold">
                                      {template.label}
                                    </div>
                                    <div
                                      className="text-[10px] mt-1"
                                      style={{ color: "var(--text-tertiary)" }}
                                    >
                                      {template.type}
                                    </div>
                                  </div>
                                </button>
                              ))}
                            </div>
                          </div>
                        ),
                      )}
                    </div>
                  </div>

                  <div>
                    <p
                      className="text-sm font-medium mb-3"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      Layers
                    </p>
                    <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                      {layers.map((layer) => (
                        <div
                          key={layer.id}
                          role="button"
                          tabIndex={0}
                          onClick={() => setSelectedLayerId(layer.id)}
                          onKeyDown={(event) => {
                            if (event.key === "Enter" || event.key === " ") {
                              event.preventDefault();
                              setSelectedLayerId(layer.id);
                            }
                          }}
                          className="w-full flex items-center justify-between gap-3 px-3 py-2 rounded-lg text-left cursor-pointer border"
                          style={{
                            borderColor:
                              selectedLayerId === layer.id
                                ? "var(--color-primary-500)"
                                : "var(--border-color)",
                            backgroundColor:
                              selectedLayerId === layer.id
                                ? "rgba(92,124,250,0.06)"
                                : "var(--bg-secondary)",
                            color: "var(--text-secondary)",
                          }}
                        >
                          <span className="min-w-0 truncate text-sm flex items-center gap-2">
                            <Layers3 size={14} />
                            {layer.type === "image"
                              ? "Image watermark"
                              : layer.templateLabel ||
                                layer.text ||
                                "Text layer"}
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              onClick={(event) => {
                                event.stopPropagation();
                                updateLayer(layer.id, { lock: !layer.lock });
                              }}
                              className="border-none bg-transparent cursor-pointer"
                              style={{
                                color: layer.lock
                                  ? "var(--color-primary-600)"
                                  : "var(--text-tertiary)",
                              }}
                            >
                              <Lock size={14} />
                            </button>
                            <button
                              onClick={(event) => {
                                event.stopPropagation();
                                setLayers((current) =>
                                  current.filter(
                                    (entry) => entry.id !== layer.id,
                                  ),
                                );
                              }}
                              className="border-none bg-transparent cursor-pointer"
                              style={{ color: "#ef4444" }}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {selectedLayer && (
                    <fieldset
                      disabled={selectedLayer.lock}
                      className={`space-y-4 ${selectedLayer.lock ? "opacity-60" : ""}`}
                    >
                      {selectedLayer.type !== "image" && (
                        <div className="space-y-4">
                          <div>
                            <p
                              className="text-sm font-medium mb-2"
                              style={{ color: "var(--text-secondary)" }}
                            >
                              Layer Settings
                            </p>
                            {selectedLayer.type === "stamp-circle-banner" ? (
                              <p
                                className="text-xs m-0"
                                style={{ color: "var(--text-tertiary)" }}
                              >
                                This stamp uses 3 separate text regions: top,
                                middle, and bottom.
                              </p>
                            ) : (
                              <textarea
                                rows={3}
                                value={selectedLayer.text}
                                onChange={(event) =>
                                  updateLayer(selectedLayer.id, {
                                    text: event.target.value,
                                  })
                                }
                                className="w-full px-3 py-2 rounded-lg border outline-none resize-y"
                                style={{
                                  borderColor: "var(--border-color)",
                                  backgroundColor: "var(--input-bg)",
                                  color: "var(--text-primary)",
                                }}
                              />
                            )}
                          </div>
                          {selectedLayer.secondaryText !== undefined && (
                            <div>
                              <label
                                className="block text-sm font-medium mb-2"
                                style={{ color: "var(--text-secondary)" }}
                              >
                                {selectedLayer.type === "stamp-circle-banner"
                                  ? "Middle Text"
                                  : "Secondary Text"}
                              </label>
                              <input
                                type="text"
                                value={selectedLayer.secondaryText || ""}
                                onChange={(event) =>
                                  updateLayer(selectedLayer.id, {
                                    secondaryText: event.target.value,
                                  })
                                }
                                className="w-full px-3 py-2 rounded-lg border outline-none"
                                style={{
                                  borderColor: "var(--border-color)",
                                  backgroundColor: "var(--input-bg)",
                                  color: "var(--text-primary)",
                                }}
                              />
                            </div>
                          )}
                          {selectedLayer.type === "stamp-circle-banner" && (
                            <>
                              <div>
                                <label
                                  className="block text-sm font-medium mb-2"
                                  style={{ color: "var(--text-secondary)" }}
                                >
                                  Top Text
                                </label>
                                <input
                                  type="text"
                                  value={selectedLayer.text || ""}
                                  onChange={(event) =>
                                    updateLayer(selectedLayer.id, {
                                      text: event.target.value,
                                    })
                                  }
                                  className="w-full px-3 py-2 rounded-lg border outline-none"
                                  style={{
                                    borderColor: "var(--border-color)",
                                    backgroundColor: "var(--input-bg)",
                                    color: "var(--text-primary)",
                                  }}
                                />
                              </div>
                              <div>
                                <label
                                  className="block text-sm font-medium mb-2"
                                  style={{ color: "var(--text-secondary)" }}
                                >
                                  Bottom Text
                                </label>
                                <input
                                  type="text"
                                  value={selectedLayer.tertiaryText || ""}
                                  onChange={(event) =>
                                    updateLayer(selectedLayer.id, {
                                      tertiaryText: event.target.value,
                                    })
                                  }
                                  className="w-full px-3 py-2 rounded-lg border outline-none"
                                  style={{
                                    borderColor: "var(--border-color)",
                                    backgroundColor: "var(--input-bg)",
                                    color: "var(--text-primary)",
                                  }}
                                />
                              </div>
                            </>
                          )}
                          <div className="grid grid-cols-2 gap-4">
                            <div>
                              <label
                                className="block text-sm font-medium mb-2"
                                style={{ color: "var(--text-secondary)" }}
                              >
                                Font Size
                              </label>
                              <input
                                type="range"
                                min="16"
                                max="96"
                                step="1"
                                value={selectedLayer.fontSize}
                                onChange={(event) =>
                                  updateLayer(selectedLayer.id, {
                                    fontSize: Number(event.target.value),
                                  })
                                }
                                className="w-full"
                              />
                            </div>
                            <div>
                              <label
                                className="block text-sm font-medium mb-2"
                                style={{ color: "var(--text-secondary)" }}
                              >
                                Opacity
                              </label>
                              <input
                                type="range"
                                min="0.05"
                                max="1"
                                step="0.01"
                                value={selectedLayer.opacity}
                                onChange={(event) =>
                                  updateLayer(selectedLayer.id, {
                                    opacity: Number(event.target.value),
                                  })
                                }
                                className="w-full"
                              />
                            </div>
                          </div>
                          <div className="grid grid-cols-2 gap-4">
                            <div>
                              <label
                                className="block text-sm font-medium mb-2"
                                style={{ color: "var(--text-secondary)" }}
                              >
                                Text Color
                              </label>
                              <input
                                type="color"
                                value={getColorInputValue(
                                  selectedLayer.textColor ||
                                    selectedLayer.color,
                                  "#ffffff",
                                )}
                                onChange={(event) =>
                                  updateLayer(selectedLayer.id, {
                                    textColor: event.target.value,
                                    color: event.target.value,
                                  })
                                }
                                className="w-full h-10 rounded-lg border outline-none"
                                style={{
                                  borderColor: "var(--border-color)",
                                  backgroundColor: "var(--input-bg)",
                                }}
                              />
                            </div>
                            <div>
                              <label
                                className="block text-sm font-medium mb-2"
                                style={{ color: "var(--text-secondary)" }}
                              >
                                Stroke Color
                              </label>
                              <input
                                type="color"
                                value={getColorInputValue(
                                  selectedLayer.strokeColor,
                                  "#000000",
                                )}
                                onChange={(event) =>
                                  updateLayer(selectedLayer.id, {
                                    strokeColor: event.target.value,
                                  })
                                }
                                className="w-full h-10 rounded-lg border outline-none"
                                style={{
                                  borderColor: "var(--border-color)",
                                  backgroundColor: "var(--input-bg)",
                                }}
                              />
                            </div>
                          </div>
                          <div className="grid grid-cols-2 gap-4">
                            <div>
                              <label
                                className="block text-sm font-medium mb-2"
                                style={{ color: "var(--text-secondary)" }}
                              >
                                Background Color
                              </label>
                              <input
                                type="color"
                                value={getColorInputValue(
                                  selectedLayer.backgroundColor,
                                  "#ffffff",
                                )}
                                onChange={(event) =>
                                  updateLayer(selectedLayer.id, {
                                    backgroundColor: event.target.value,
                                  })
                                }
                                className="w-full h-10 rounded-lg border outline-none"
                                style={{
                                  borderColor: "var(--border-color)",
                                  backgroundColor: "var(--input-bg)",
                                }}
                              />
                            </div>
                            <div>
                              <label
                                className="block text-sm font-medium mb-2"
                                style={{ color: "var(--text-secondary)" }}
                              >
                                Accent / Border
                              </label>
                              <input
                                type="color"
                                value={getColorInputValue(
                                  selectedLayer.accentColor ||
                                    selectedLayer.borderColor ||
                                    selectedLayer.stampColor,
                                  "#5c7cfa",
                                )}
                                onChange={(event) =>
                                  updateLayer(selectedLayer.id, {
                                    accentColor: event.target.value,
                                    borderColor: event.target.value,
                                    stampColor: event.target.value,
                                  })
                                }
                                className="w-full h-10 rounded-lg border outline-none"
                                style={{
                                  borderColor: "var(--border-color)",
                                  backgroundColor: "var(--input-bg)",
                                }}
                              />
                            </div>
                          </div>
                          <div className="grid grid-cols-2 gap-4">
                            <CreatorCheckbox
                              checked={selectedLayer.tiled || false}
                              compact
                              label="Tiled watermark"
                              onChange={(value) =>
                                updateLayer(selectedLayer.id, {
                                  tiled: value,
                                })
                              }
                            />
                            <CreatorSelect
                              value={selectedLayer.pattern || "diagonal"}
                              options={[
                                { value: "grid", label: "Grid" },
                                { value: "diagonal", label: "Diagonal" },
                                { value: "brick", label: "Brick" },
                              ]}
                              onChange={(value) =>
                                updateLayer(selectedLayer.id, {
                                  pattern: value,
                                })
                              }
                            />
                          </div>
                          <div className="grid grid-cols-2 gap-4">
                            <label
                              className="block text-sm font-medium"
                              style={{ color: "var(--text-secondary)" }}
                            >
                              Rotation
                              <input
                                type="range"
                                min="-45"
                                max="45"
                                step="1"
                                value={selectedLayer.rotation || 0}
                                onChange={(event) =>
                                  updateLayer(selectedLayer.id, {
                                    rotation: Number(event.target.value),
                                  })
                                }
                                className="w-full mt-2"
                              />
                            </label>
                            <label
                              className="block text-sm font-medium"
                              style={{ color: "var(--text-secondary)" }}
                            >
                              Tile Spacing
                              <input
                                type="range"
                                min="48"
                                max="180"
                                step="2"
                                value={selectedLayer.spacing || 110}
                                onChange={(event) =>
                                  updateLayer(selectedLayer.id, {
                                    spacing: Number(event.target.value),
                                  })
                                }
                                className="w-full mt-2"
                              />
                            </label>
                          </div>
                          {selectedLayer.templateCategory === "Stamp" && (
                            <div className="grid grid-cols-2 gap-4">
                              <label
                                className="block text-sm font-medium"
                                style={{ color: "var(--text-secondary)" }}
                              >
                                Border Thickness
                                <input
                                  type="range"
                                  min="1"
                                  max="12"
                                  step="1"
                                  value={selectedLayer.borderWidth || 4}
                                  onChange={(event) =>
                                    updateLayer(selectedLayer.id, {
                                      borderWidth: Number(event.target.value),
                                    })
                                  }
                                  className="w-full mt-2"
                                />
                              </label>
                              <label
                                className="block text-sm font-medium"
                                style={{ color: "var(--text-secondary)" }}
                              >
                                Distress Level
                                <input
                                  type="range"
                                  min="0"
                                  max="0.6"
                                  step="0.02"
                                  value={selectedLayer.distressLevel || 0}
                                  onChange={(event) =>
                                    updateLayer(selectedLayer.id, {
                                      distressLevel: Number(event.target.value),
                                    })
                                  }
                                  className="w-full mt-2"
                                />
                              </label>
                              <CreatorCheckbox
                                checked={selectedLayer.doubleBorder || false}
                                compact
                                label="Double border"
                                onChange={(value) =>
                                  updateLayer(selectedLayer.id, {
                                    doubleBorder: value,
                                  })
                                }
                              />
                              <CreatorCheckbox
                                checked={selectedLayer.distressed || false}
                                compact
                                label="Distressed texture"
                                onChange={(value) =>
                                  updateLayer(selectedLayer.id, {
                                    distressed: value,
                                  })
                                }
                              />
                            </div>
                          )}
                          {(selectedLayer.templateCategory === "Social Media" ||
                            selectedLayer.templateCategory === "Pattern") && (
                            <div className="grid grid-cols-2 gap-4">
                              <label
                                className="block text-sm font-medium"
                                style={{ color: "var(--text-secondary)" }}
                              >
                                Density
                                <input
                                  type="range"
                                  min="0.5"
                                  max="2"
                                  step="0.1"
                                  value={selectedLayer.density || 1}
                                  onChange={(event) =>
                                    updateLayer(selectedLayer.id, {
                                      density: Number(event.target.value),
                                    })
                                  }
                                  className="w-full mt-2"
                                />
                              </label>
                              <label
                                className="block text-sm font-medium"
                                style={{ color: "var(--text-secondary)" }}
                              >
                                Icon Size
                                <input
                                  type="range"
                                  min="0.4"
                                  max="2"
                                  step="0.05"
                                  value={selectedLayer.iconScale || 1}
                                  onChange={(event) =>
                                    updateLayer(selectedLayer.id, {
                                      iconScale: Number(event.target.value),
                                    })
                                  }
                                  className="w-full mt-2"
                                />
                              </label>
                            </div>
                          )}
                        </div>
                      )}

                      {selectedLayer.type === "image" && (
                        <div className="space-y-4">
                          <p
                            className="text-sm font-medium"
                            style={{ color: "var(--text-secondary)" }}
                          >
                            Image Settings
                          </p>
                          <div className="grid grid-cols-2 gap-4">
                            <label
                              className="block text-sm font-medium"
                              style={{ color: "var(--text-secondary)" }}
                            >
                              Scale
                              <input
                                type="range"
                                min="0.2"
                                max="3"
                                step="0.05"
                                value={selectedLayer.scale || 1}
                                onChange={(event) =>
                                  updateLayer(selectedLayer.id, {
                                    scale: Number(event.target.value),
                                  })
                                }
                                className="w-full mt-2"
                              />
                            </label>
                            <label
                              className="block text-sm font-medium"
                              style={{ color: "var(--text-secondary)" }}
                            >
                              Opacity
                              <input
                                type="range"
                                min="0.05"
                                max="1"
                                step="0.01"
                                value={selectedLayer.opacity || 1}
                                onChange={(event) =>
                                  updateLayer(selectedLayer.id, {
                                    opacity: Number(event.target.value),
                                  })
                                }
                                className="w-full mt-2"
                              />
                            </label>
                          </div>
                          <div className="grid grid-cols-2 gap-4">
                            <label
                              className="block text-sm font-medium"
                              style={{ color: "var(--text-secondary)" }}
                            >
                              Rotation
                              <input
                                type="range"
                                min="-45"
                                max="45"
                                step="1"
                                value={selectedLayer.rotation || 0}
                                onChange={(event) =>
                                  updateLayer(selectedLayer.id, {
                                    rotation: Number(event.target.value),
                                  })
                                }
                                className="w-full mt-2"
                              />
                            </label>
                            <CreatorSelect
                              label="Blend Mode"
                              value={selectedLayer.blendMode || "source-over"}
                              options={[
                                { value: "source-over", label: "Normal" },
                                { value: "multiply", label: "Multiply" },
                                { value: "overlay", label: "Overlay" },
                                { value: "soft-light", label: "Soft Light" },
                                { value: "hard-light", label: "Hard Light" },
                                { value: "screen", label: "Screen" },
                                { value: "darken", label: "Darken" },
                                { value: "lighten", label: "Lighten" },
                              ]}
                              onChange={(value) =>
                                updateLayer(selectedLayer.id, {
                                  blendMode: value,
                                })
                              }
                            />
                          </div>
                          <div className="grid grid-cols-2 gap-3">
                            <CreatorCheckbox
                              checked={selectedLayer.flipX || false}
                              compact
                              label="Flip horizontal"
                              onChange={(value) =>
                                updateLayer(selectedLayer.id, {
                                  flipX: value,
                                })
                              }
                            />
                            <CreatorCheckbox
                              checked={selectedLayer.flipY || false}
                              compact
                              label="Flip vertical"
                              onChange={(value) =>
                                updateLayer(selectedLayer.id, {
                                  flipY: value,
                                })
                              }
                            />
                          </div>
                        </div>
                      )}

                      <div className="grid grid-cols-2 gap-4">
                        <label
                          className="block text-sm font-medium"
                          style={{ color: "var(--text-secondary)" }}
                        >
                          Position X
                          <input
                            type="range"
                            min="0"
                            max="1"
                            step="0.01"
                            value={selectedLayer.x || 0.5}
                            onChange={(event) =>
                              updateLayer(selectedLayer.id, {
                                x: Number(event.target.value),
                              })
                            }
                            className="w-full mt-2"
                          />
                        </label>
                        <label
                          className="block text-sm font-medium"
                          style={{ color: "var(--text-secondary)" }}
                        >
                          Position Y
                          <input
                            type="range"
                            min="0"
                            max="1"
                            step="0.01"
                            value={selectedLayer.y || 0.5}
                            onChange={(event) =>
                              updateLayer(selectedLayer.id, {
                                y: Number(event.target.value),
                              })
                            }
                            className="w-full mt-2"
                          />
                        </label>
                      </div>
                    </fieldset>
                  )}
                </fieldset>
              </div>

              <div
                className="rounded-xl border p-4 space-y-4"
                style={{
                  borderColor: "var(--border-color)",
                  backgroundColor: "var(--card-bg)",
                  boxShadow: "var(--card-shadow)",
                }}
              >
                <p
                  className="text-sm font-medium"
                  style={{ color: "var(--text-secondary)" }}
                >
                  Batch / Export
                </p>
                <button
                  onClick={() => imageInputRef.current?.click()}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-medium cursor-pointer border"
                  style={{
                    borderColor: "var(--border-color)",
                    backgroundColor: "var(--bg-tertiary)",
                    color: "var(--text-secondary)",
                  }}
                >
                  <Plus size={16} /> Add images
                </button>
                <p
                  className="text-xs m-0"
                  style={{ color: "var(--text-tertiary)" }}
                >
                  {imageItems.length
                    ? `${imageItems.length} uploaded image${imageItems.length > 1 ? "s" : ""}`
                    : "No images selected yet"}
                </p>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label
                      className="block text-sm font-medium mb-2"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      Format
                    </label>
                    <CreatorSelect
                      value={format}
                      options={[
                        { value: "png", label: "PNG" },
                        { value: "jpg", label: "JPG" },
                        { value: "webp", label: "WEBP" },
                      ]}
                      onChange={setFormat}
                    />
                  </div>
                  <div>
                    <label
                      className="block text-sm font-medium mb-2"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      Scale
                    </label>
                    {/* NOTE (CreatorSelect<T extends string>): scaleMultiplier is
                        numeric at runtime; coerced to string for the generic
                        select and parsed back with Number() — behaviour identical
                        to the original numeric-value select. */}
                    <CreatorSelect
                      value={String(scaleMultiplier)}
                      options={[
                        { value: "1", label: "1x" },
                        { value: "2", label: "2x" },
                        { value: "4", label: "4x" },
                      ]}
                      onChange={(value) => setScaleMultiplier(Number(value))}
                    />
                  </div>
                </div>

                <div>
                  <label
                    className="block text-sm font-medium mb-2"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    Quality
                  </label>
                  <input
                    type="range"
                    min="0.5"
                    max="1"
                    step="0.01"
                    value={quality}
                    onChange={(event) => setQuality(Number(event.target.value))}
                    className="w-full"
                  />
                </div>

                <div>
                  <label
                    className="block text-sm font-medium mb-2"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    Rename Prefix
                  </label>
                  <input
                    type="text"
                    value={filePrefix}
                    onChange={(event) => setFilePrefix(event.target.value)}
                    className="w-full px-3 py-2 rounded-lg border outline-none"
                    style={{
                      borderColor: "var(--border-color)",
                      backgroundColor: "var(--input-bg)",
                      color: "var(--text-primary)",
                    }}
                  />
                </div>

                <div className="flex flex-wrap gap-3">
                  <button
                    onClick={exportSingle}
                    disabled={!imageSrc || isExporting}
                    className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white cursor-pointer border-none disabled:opacity-50 disabled:cursor-not-allowed"
                    style={{ backgroundColor: "var(--color-primary-600)" }}
                  >
                    {isExporting ? (
                      <Loader2 size={16} className="animate-spin" />
                    ) : (
                      <Download size={16} />
                    )}{" "}
                    Export Image
                  </button>
                  <button
                    onClick={exportBatch}
                    disabled={imageItems.length < 2 || isExporting}
                    className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium cursor-pointer border-none disabled:opacity-50 disabled:cursor-not-allowed"
                    style={{
                      backgroundColor: "var(--bg-tertiary)",
                      color: "var(--text-primary)",
                    }}
                  >
                    <Copy size={16} /> Export ZIP
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        <input
          ref={watermarkInputRef}
          type="file"
          accept={getImageAcceptAttribute()}
          className="hidden"
          onChange={(event) => handleWatermarkImage(event.target.files?.[0])}
        />
        <input
          ref={imageInputRef}
          type="file"
          multiple
          accept={getImageAcceptAttribute()}
          className="hidden"
          onChange={(event) =>
            handleBaseImages(Array.from(event.target.files || []))
          }
        />
      </div>
    </>
  );
}
