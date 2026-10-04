import SEO from "../../shared/ui/SEO.tsx";
import useWastedCreator from "./hooks/useWastedCreator.js";
import WastedExportCard from "./components/WastedExportCard.tsx";
import WastedPreviewCard from "./components/WastedPreviewCard.tsx";
import WastedSettingsCard from "./components/WastedSettingsCard.tsx";
import WastedTopBar from "./components/WastedTopBar.tsx";
import ToolPageLayout from "../../shared/ui/ToolPageLayout.tsx";
import RelatedToolsCard from "../../shared/ui/RelatedToolsCard.tsx";

export default function WastedCreator() {
  const { exportCanvasRef, exportCard, historyPanel, pageState, previewCard } =
    useWastedCreator();

  return (
    <>
      <SEO pageKey="wastedCreator" />
      <ToolPageLayout
        columns="xl:grid-cols-[minmax(0,1.2fr)_420px]"
        stackRight
        header={
          <>
            <WastedTopBar historyPanel={historyPanel} />
            <div className="mb-8">
              <h1
                className="text-2xl font-bold mb-1"
                style={{ color: "var(--text-primary)" }}
              >
                Wasted Generator
              </h1>
              <p className="text-sm" style={{ color: "var(--text-tertiary)" }}>
                Add GTA-style "wasted" overlay to your images.
              </p>
            </div>
          </>
        }
        error={pageState.error}
        left={<WastedPreviewCard {...previewCard} />}
        right={
          <>
            <WastedSettingsCard />
            <WastedExportCard {...exportCard} />
            <RelatedToolsCard sourceId="wasted" />
          </>
        }
      >
        <canvas ref={exportCanvasRef} className="hidden" />
      </ToolPageLayout>
    </>
  );
}
