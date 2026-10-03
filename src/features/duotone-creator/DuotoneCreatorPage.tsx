import SEO from "../../shared/ui/SEO.tsx";
import DuotoneExportCard from "./components/DuotoneExportCard.tsx";
import DuotonePreviewCard from "./components/DuotonePreviewCard.tsx";
import DuotoneSettingsCard from "./components/DuotoneSettingsCard.tsx";
import DuotoneTopBar from "./components/DuotoneTopBar.tsx";
import useDuotoneCreator from "./hooks/useDuotoneCreator.js";
import ToolPageLayout from "../../shared/ui/ToolPageLayout.tsx";

export default function DuotoneCreator() {
  const {
    exportCard,
    hiddenExportCanvasRef,
    historyPanel,
    pageState,
    previewCard,
    settingsCard,
  } = useDuotoneCreator();

  return (
    <>
      <SEO pageKey="duotoneCreator" />
      <ToolPageLayout
        columns="xl:grid-cols-[minmax(0,1.2fr)_420px]"
        stackRight
        header={
          <>
            <DuotoneTopBar historyPanel={historyPanel} />
            <div className="mb-8">
              <h1
                className="text-2xl font-bold mb-1"
                style={{ color: "var(--text-primary)" }}
              >
                Duotone Generator
              </h1>
              <p className="text-sm" style={{ color: "var(--text-tertiary)" }}>
                Convert images into a Pink × Green duotone effect with multiple
                filter modes.
              </p>
            </div>
          </>
        }
        error={pageState.error}
        left={<DuotonePreviewCard {...previewCard} />}
        right={
          <>
            <DuotoneSettingsCard {...settingsCard} />
            <DuotoneExportCard {...exportCard} />
          </>
        }
      >
        <canvas ref={hiddenExportCanvasRef} className="hidden" />
      </ToolPageLayout>
    </>
  );
}
