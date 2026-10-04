import SEO from "../../shared/ui/SEO.tsx";
import IcoExportCard from "./components/IcoExportCard.tsx";
import IcoPreviewCard from "./components/IcoPreviewCard.tsx";
import IcoSettingsCard from "./components/IcoSettingsCard.tsx";
import IcoTopBar from "./components/IcoTopBar.tsx";
import useIcoConverter from "./hooks/useIcoConverter.js";
import ToolPageLayout from "../../shared/ui/ToolPageLayout.tsx";
import RelatedToolsCard from "../../shared/ui/RelatedToolsCard.tsx";

export default function IcoConverter() {
  const { exportCard, pageState, previewCard, settingsCard } =
    useIcoConverter();
  return (
    <>
      <SEO pageKey="icoConverter" />
      <ToolPageLayout
        columns="xl:grid-cols-[minmax(0,1.2fr)_420px]"
        stackRight
        header={
          <>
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
          </>
        }
        error={pageState.error}
        left={<IcoPreviewCard {...previewCard} />}
        right={
          <>
            <IcoSettingsCard {...settingsCard} />
            <IcoExportCard {...exportCard} />
            <RelatedToolsCard sourceId="ico-converter" />
          </>
        }
      />
    </>
  );
}
