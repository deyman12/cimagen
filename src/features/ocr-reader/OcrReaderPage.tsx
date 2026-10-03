import SEO from "../../shared/ui/SEO.tsx";
import OcrExportCard from "./components/OcrExportCard.tsx";
import OcrReaderTopBar from "./components/OcrReaderTopBar.tsx";
import OcrResultCard from "./components/OcrResultCard.tsx";
import OcrSettingsCard from "./components/OcrSettingsCard.tsx";
import useOcrReader from "./hooks/useOcrReader.js";
import ToolPageLayout from "../../shared/ui/ToolPageLayout.tsx";

export default function OcrReader() {
  const { error, exportCard, resultCard, settingsCard } = useOcrReader();

  return (
    <>
      <SEO pageKey="ocrReader" />

      <ToolPageLayout
        columns="xl:grid-cols-[minmax(0,1.45fr)_420px]"
        maxWidth="1840px"
        header={<OcrReaderTopBar />}
        error={error}
        left={<OcrResultCard {...resultCard} />}
        right={
          <div className="space-y-4">
            <OcrSettingsCard {...settingsCard} />
            <OcrExportCard {...exportCard} />
          </div>
        }
      />
    </>
  );
}
