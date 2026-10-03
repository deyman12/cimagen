import SEO from "../../shared/ui/SEO.tsx";
import PhLogoExportCard from "./components/PhLogoExportCard.tsx";
import PhLogoPreviewCard from "./components/PhLogoPreviewCard.tsx";
import PhLogoSettingsCard from "./components/PhLogoSettingsCard.tsx";
import PhLogoTopBar from "./components/PhLogoTopBar.tsx";
import usePhLogoCreator from "./hooks/usePhLogoCreator.js";
import ToolPageLayout from "../../shared/ui/ToolPageLayout.tsx";

export default function PhLogoCreator() {
  const {
    exportCanvasRef,
    exportCard,
    historyPanel,
    pageState,
    previewCard,
    settingsCard,
  } = usePhLogoCreator();

  return (
    <>
      <SEO pageKey="phLogoCreator" />
      <ToolPageLayout
        columns="xl:grid-cols-[minmax(0,1.2fr)_420px]"
        stackRight
        header={
          <>
            <PhLogoTopBar historyPanel={historyPanel} />
            <div className="mb-8">
              <h1
                className="text-2xl font-bold mb-1"
                style={{ color: "var(--text-primary)" }}
              >
                P*or*n Hub Logo Generator
              </h1>
              <p className="text-sm" style={{ color: "var(--text-tertiary)" }}>
                Create custom logo with text.
              </p>
            </div>
          </>
        }
        error={pageState.error}
        left={<PhLogoPreviewCard {...previewCard} />}
        right={
          <>
            <PhLogoSettingsCard {...settingsCard} />
            <PhLogoExportCard {...exportCard} />
          </>
        }
      >
        <canvas ref={exportCanvasRef} className="hidden" />
      </ToolPageLayout>
    </>
  );
}
