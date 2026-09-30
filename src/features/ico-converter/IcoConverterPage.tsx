import ErrorBanner from "../../shared/ui/ErrorBanner.tsx";
import SEO from "../../shared/ui/SEO.tsx";
import IcoExportCard from "./components/IcoExportCard.tsx";
import IcoLayout from "./components/IcoLayout.tsx";
import IcoPreviewCard from "./components/IcoPreviewCard.tsx";
import IcoSettingsCard from "./components/IcoSettingsCard.tsx";
import IcoTopBar from "./components/IcoTopBar.tsx";
import useIcoConverter from "./hooks/useIcoConverter.js";

export default function IcoConverter() {
  const { exportCard, pageState, previewCard, settingsCard } =
    useIcoConverter();
  return (
    <>
      <SEO pageKey="icoConverter" />
      <div
        className="w-full px-4 sm:px-6 lg:px-8 py-8 animate-fade-in"
        style={{ maxWidth: "1760px", margin: "0 auto" }}
      >
        <IcoTopBar />
        <div className="mb-8">
          <h1
            className="text-2xl font-bold mb-1"
            style={{ color: "var(--text-primary)" }}
          >
            Image to ICO Converter
          </h1>
          <p className="text-sm" style={{ color: "var(--text-tertiary)" }}>
            Convert images to .ico format with multiple sizes.
          </p>
        </div>
        <ErrorBanner error={pageState.error} />
        <IcoLayout
          left={<IcoPreviewCard {...previewCard} />}
          right={
            <>
              <IcoSettingsCard {...settingsCard} />
              <IcoExportCard {...exportCard} />
            </>
          }
        />
      </div>
    </>
  );
}
