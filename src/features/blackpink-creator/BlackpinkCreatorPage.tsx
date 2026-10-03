import SEO from "../../shared/ui/SEO.tsx";
import BlackpinkExportCard from "./components/BlackpinkExportCard.tsx";
import BlackpinkPreviewCard from "./components/BlackpinkPreviewCard.tsx";
import BlackpinkSettingsCard from "./components/BlackpinkSettingsCard.tsx";
import BlackpinkTopBar from "./components/BlackpinkTopBar.tsx";
import useBlackpinkCreator from "./hooks/useBlackpinkCreator.js";
import ToolPageLayout from "../../shared/ui/ToolPageLayout.tsx";

export default function BlackpinkCreator() {
  const {
    exportCanvasRef,
    exportCard,
    historyPanel,
    pageState,
    previewCard,
    settingsCard,
  } = useBlackpinkCreator();

  return (
    <>
      <SEO pageKey="blackpinkCreator" />
      <ToolPageLayout
        columns="xl:grid-cols-[minmax(0,1.2fr)_420px]"
        stackRight
        header={
          <>
            <BlackpinkTopBar historyPanel={historyPanel} />
            <div className="mb-8">
              <h1
                className="text-2xl font-bold mb-1"
                style={{ color: "var(--text-primary)" }}
              >
                Blackpink Text Generator
              </h1>
              <p className="text-sm" style={{ color: "var(--text-tertiary)" }}>
                Create pink text on black background with border effect.
              </p>
            </div>
          </>
        }
        error={pageState.error}
        left={<BlackpinkPreviewCard {...previewCard} />}
        right={
          <>
            <BlackpinkSettingsCard {...settingsCard} />
            <BlackpinkExportCard {...exportCard} />
          </>
        }
      >
        <canvas ref={exportCanvasRef} className="hidden" />
      </ToolPageLayout>
    </>
  );
}
