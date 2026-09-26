import SEO from "../../shared/ui/SEO.tsx";
import BlueArchiveLogoErrorBanner from "./components/BlueArchiveLogoErrorBanner.tsx";
import BlueArchiveLogoExportCard from "./components/BlueArchiveLogoExportCard.tsx";
import BlueArchiveLogoLayout from "./components/BlueArchiveLogoLayout.tsx";
import BlueArchiveLogoPreviewCard from "./components/BlueArchiveLogoPreviewCard.tsx";
import BlueArchiveLogoSettingsCard from "./components/BlueArchiveLogoSettingsCard.tsx";
import BlueArchiveLogoTopBar from "./components/BlueArchiveLogoTopBar.tsx";
import useBlueArchiveLogo from "./hooks/useBlueArchiveLogo.js";

export default function BlueArchiveLogo() {
  const { error, exportCanvasRef, exportCard, previewCard, settingsCard } =
    useBlueArchiveLogo();

  return (
    <>
      <SEO pageKey="bluearchive-logo" />

      <div
        className="w-full px-4 sm:px-6 lg:px-8 py-8 animate-fade-in"
        style={{ maxWidth: "1760px", margin: "0 auto" }}
      >
        <BlueArchiveLogoTopBar />
        <BlueArchiveLogoErrorBanner error={error} />

        <BlueArchiveLogoLayout
          left={<BlueArchiveLogoPreviewCard {...previewCard} />}
          right={
            <>
              <BlueArchiveLogoSettingsCard {...settingsCard} />
              <BlueArchiveLogoExportCard {...exportCard} />
            </>
          }
        />

        <canvas ref={exportCanvasRef} className="hidden" />
      </div>
    </>
  );
}
