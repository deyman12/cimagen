import SEO from "../../shared/ui/SEO.tsx";
import BlueArchiveLogoExportCard from "./components/BlueArchiveLogoExportCard.tsx";
import BlueArchiveLogoPreviewCard from "./components/BlueArchiveLogoPreviewCard.tsx";
import BlueArchiveLogoSettingsCard from "./components/BlueArchiveLogoSettingsCard.tsx";
import BlueArchiveLogoTopBar from "./components/BlueArchiveLogoTopBar.tsx";
import useBlueArchiveLogo from "./hooks/useBlueArchiveLogo.js";
import ToolPageLayout from "../../shared/ui/ToolPageLayout.tsx";

export default function BlueArchiveLogo() {
  const { error, exportCanvasRef, exportCard, previewCard, settingsCard } =
    useBlueArchiveLogo();

  return (
    <>
      <SEO pageKey="bluearchive-logo" />

      <ToolPageLayout
        columns="xl:grid-cols-[minmax(0,1.4fr)_420px]"
        stackRight
        header={<BlueArchiveLogoTopBar />}
        error={error}
        left={<BlueArchiveLogoPreviewCard {...previewCard} />}
        right={
          <>
            <BlueArchiveLogoSettingsCard {...settingsCard} />
            <BlueArchiveLogoExportCard {...exportCard} />
          </>
        }
      >
        <canvas ref={exportCanvasRef} className="hidden" />
      </ToolPageLayout>
    </>
  );
}
