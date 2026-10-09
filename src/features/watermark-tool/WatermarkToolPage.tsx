import {
  Copy,
  Download,
  ImageIcon,
  Layers3,
  Type,
  Upload,
} from "lucide-react";
import SEO from "../../shared/ui/SEO.tsx";
import { getImageAcceptAttribute } from "../../shared/lib/fileValidation.js";
import useWatermarkEditor from "./hooks/useWatermarkEditor.js";
import WatermarkBatchExportPanel from "./components/WatermarkBatchExportPanel.tsx";
import WatermarkEditorHeader from "./components/WatermarkEditorHeader.tsx";
import WatermarkImageStrip from "./components/WatermarkImageStrip.tsx";
import WatermarkImageLayerSettings from "./components/WatermarkImageLayerSettings.tsx";
import WatermarkLayerList from "./components/WatermarkLayerList.tsx";
import WatermarkPreviewArea from "./components/WatermarkPreviewArea.tsx";
import WatermarkTemplateGallery from "./components/WatermarkTemplateGallery.tsx";
import WatermarkTextLayerSettings from "./components/WatermarkTextLayerSettings.tsx";
import RangeField from "../../shared/ui/RangeField.tsx";
import { createTextLayer } from "./lib/index.js";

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
    appendImageInputRef,
    watermarkInputRef,
    onWatermarkInputChange,
    onOpenWatermarkPicker,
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
        <WatermarkEditorHeader
          hasImage={!!imageSrc}
          isExporting={isExporting}
          error={error}
          onReset={() => setLayers([createTextLayer()])}
          onExport={exportSingle}
        />

        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.55fr)_680px] gap-6 items-start">
          <div className="space-y-4">
            <WatermarkPreviewArea
              containerRef={previewAreaRef}
              imageSrc={imageSrc}
              isDragging={isDragging}
              onDraggingChange={setIsDragging}
              onOpenImagePicker={() => imageInputRef.current?.click()}
              onDropFiles={handleBaseImages}
              baseCanvasRef={baseCanvasRef}
              watermarkCanvasRef={watermarkCanvasRef}
              rendered={rendered}
              selectedBound={selectedBound}
              guides={guides}
              selectionVisible={selectionVisible}
              showGrid={showGrid}
              isRendering={isRendering}
              selectedLayerLocked={selectedLayer?.lock}
              onTransform={handleSelectionTransform}
              onBackgroundPointerDown={handlePreviewPointerDown}
            />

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
                            {isExporting ? "Downloading..." : "Download Image"}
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
                  // A fieldset with no <legend> is an unnamed group; this one is
                  // a disabled-scope wrapper, so it carries an off-screen name
                  // rather than a caption that no visual heading owns.
                  aria-label="Watermark layer controls"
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
                        onClick={onOpenWatermarkPicker}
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
                    <WatermarkTemplateGallery
                      groups={templateGroups}
                      onApply={applyTemplate}
                    />
                  </div>

                  <div>
                    <p
                      className="text-sm font-medium mb-3"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      Layers
                    </p>
                    <WatermarkLayerList
                      layers={layers}
                      selectedLayerId={selectedLayerId}
                      onSelect={setSelectedLayerId}
                      onToggleHidden={(layer) =>
                        updateLayer(layer.id, { hidden: !layer.hidden })
                      }
                      onToggleLock={(layer) =>
                        updateLayer(layer.id, { lock: !layer.lock })
                      }
                      onDelete={(layerId) =>
                        setLayers((current) =>
                          current.filter((entry) => entry.id !== layerId),
                        )
                      }
                    />
                  </div>

                  {selectedLayer && (
                    <fieldset
                      aria-label="Selected layer settings"
                      disabled={selectedLayer.lock}
                      className={`space-y-4 ${selectedLayer.lock ? "opacity-60" : ""}`}
                    >
                      {selectedLayer.type !== "image" && (
                        <WatermarkTextLayerSettings
                          layer={selectedLayer}
                          onChange={(patch) =>
                            updateLayer(selectedLayer.id, patch)
                          }
                        />
                      )}

                      {selectedLayer.type === "image" && (
                        <WatermarkImageLayerSettings
                          layer={selectedLayer}
                          onChange={(patch) =>
                            updateLayer(selectedLayer.id, patch)
                          }
                        />
                      )}
                      <div className="grid grid-cols-2 gap-4">
                        <RangeField
                          label="Position X"
                          min={0}
                          max={1}
                          step={0.01}
                          stepControls
                          value={selectedLayer.x || 0.5}
                          onChange={(value) =>
                            updateLayer(selectedLayer.id, { x: value })
                          }
                        />
                        <RangeField
                          label="Position Y"
                          min={0}
                          max={1}
                          step={0.01}
                          stepControls
                          value={selectedLayer.y || 0.5}
                          onChange={(value) =>
                            updateLayer(selectedLayer.id, { y: value })
                          }
                        />
                      </div>
                    </fieldset>
                  )}
                </fieldset>
              </div>

              <WatermarkBatchExportPanel
                hasImage={!!imageSrc}
                imageCount={imageItems.length}
                isExporting={isExporting}
                format={format}
                onFormatChange={setFormat}
                scaleMultiplier={scaleMultiplier}
                onScaleChange={setScaleMultiplier}
                quality={quality}
                onQualityChange={setQuality}
                filePrefix={filePrefix}
                onPrefixChange={setFilePrefix}
                onAddImages={() => appendImageInputRef.current?.click()}
                onExportSingle={exportSingle}
                onExportBatch={exportBatch}
              />
            </div>
          </div>
        </div>

        <input
          ref={watermarkInputRef}
          type="file"
          accept={getImageAcceptAttribute()}
          className="hidden"
          onChange={onWatermarkInputChange}
        />
        <input
          ref={imageInputRef}
          name="base-images"
          type="file"
          multiple
          accept={getImageAcceptAttribute()}
          className="hidden"
          onChange={(event) => {
            handleBaseImages(Array.from(event.target.files || []));
            // Without this the element still holds the last selection, so
            // re-choosing that same set fires no `change` at all. Once "Add
            // images" appends, that became load-bearing rather than theoretical:
            // append B, then try to set the batch back to A through the preview
            // picker, and nothing happens.
            event.target.value = "";
          }}
        />
        <input
          ref={appendImageInputRef}
          name="append-images"
          type="file"
          multiple
          accept={getImageAcceptAttribute()}
          className="hidden"
          onChange={(event) => {
            handleBaseImages(Array.from(event.target.files || []), "append");
            event.target.value = "";
          }}
        />
      </div>
    </>
  );
}
