import SEO from "../../shared/ui/SEO.tsx";
import HeicExportCard from "./components/HeicExportCard.tsx";
import HeicPreviewCard from "./components/HeicPreviewCard.tsx";
import HeicSettingsCard from "./components/HeicSettingsCard.tsx";
import HeicTopBar from "./components/HeicTopBar.tsx";
import useHeicToJpg from "./hooks/useHeicToJpg.js";
import ToolPageLayout from "../../shared/ui/ToolPageLayout.tsx";

export default function HeicToJpg() {
  const { exportCard, hiddenExportCanvasRef, pageState, previewCard, settingsCard } =
    useHeicToJpg();

  return (
    <>
      <SEO pageKey="heicToJpg" />
      <ToolPageLayout
        columns="xl:grid-cols-[minmax(0,1.2fr)_420px]"
        stackRight
        header={
          <>
            <HeicTopBar />
            <div className="mb-8">
              <h1
                className="text-2xl font-bold mb-1"
                style={{ color: "var(--text-primary)" }}
              >
                HEIC to JPG
              </h1>
              <p className="text-sm" style={{ color: "var(--text-tertiary)" }}>
                Convert a HEIC or HEIF photo — the format iPhones save —
                into a JPG, PNG or WebP image any device can open.
              </p>
            </div>
          </>
        }
        error={pageState.error}
        left={<HeicPreviewCard {...previewCard} />}
        right={
          <>
            <HeicSettingsCard {...settingsCard} />
            <HeicExportCard {...exportCard} />
          </>
        }
      >
        <canvas ref={hiddenExportCanvasRef} className="hidden" />
      </ToolPageLayout>
    </>
  );
}
