import ErrorBanner from "../../shared/ui/ErrorBanner.tsx";
import SEO from "../../shared/ui/SEO.tsx";
import useWastedCreator from "./hooks/useWastedCreator.js";
import WastedExportCard from "./components/WastedExportCard.tsx";
import WastedLayout from "./components/WastedLayout.tsx";
import WastedPreviewCard from "./components/WastedPreviewCard.tsx";
import WastedSettingsCard from "./components/WastedSettingsCard.tsx";
import WastedTopBar from "./components/WastedTopBar.tsx";

export default function WastedCreator() {
  const { exportCanvasRef, exportCard, historyPanel, pageState, previewCard } =
    useWastedCreator();

  return (
    <>
      <SEO pageKey="wastedCreator" />
      <div
        className="w-full px-4 sm:px-6 lg:px-8 py-8 animate-fade-in"
        style={{ maxWidth: "1760px", margin: "0 auto" }}
      >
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

        <ErrorBanner error={pageState.error} />

        <WastedLayout
          left={<WastedPreviewCard {...previewCard} />}
          right={
            <>
              <WastedSettingsCard />
              <WastedExportCard {...exportCard} />
            </>
          }
        />

        <canvas ref={exportCanvasRef} className="hidden" />
      </div>
    </>
  );
}
