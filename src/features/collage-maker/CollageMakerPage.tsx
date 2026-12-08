import SEO from "../../shared/ui/SEO.tsx";
import CollageExportCard from "./components/CollageExportCard.tsx";
import CollagePreviewCard from "./components/CollagePreviewCard.tsx";
import CollageSettingsCard from "./components/CollageSettingsCard.tsx";
import CollageTopBar from "./components/CollageTopBar.tsx";
import useCollageMaker from "./hooks/useCollageMaker.js";
import ToolPageLayout from "../../shared/ui/ToolPageLayout.tsx";

export default function CollageMaker() {
  const { exportCard, hiddenExportCanvasRef, pageState, previewCard, settingsCard } =
    useCollageMaker();

  return (
    <>
      <SEO pageKey="collageMaker" />
      <ToolPageLayout
        columns="xl:grid-cols-[minmax(0,1.2fr)_420px]"
        stackRight
        header={
          <>
            <CollageTopBar />
            <div className="mb-8">
              <h1
                className="text-2xl font-bold mb-1"
                style={{ color: "var(--text-primary)" }}
              >
                Collage Maker
              </h1>
              <p className="text-sm" style={{ color: "var(--text-tertiary)" }}>
                Combine up to nine photos into one grid, row or column —
                pick a gap and a background color, and export one image.
              </p>
            </div>
          </>
        }
        error={pageState.error}
        left={<CollagePreviewCard {...previewCard} />}
        right={
          <>
            <CollageSettingsCard {...settingsCard} />
            <CollageExportCard {...exportCard} />
          </>
        }
      >
        <canvas ref={hiddenExportCanvasRef} className="hidden" />
      </ToolPageLayout>
    </>
  );
}
