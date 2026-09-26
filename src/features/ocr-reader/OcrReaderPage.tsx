import SEO from "../../shared/ui/SEO.tsx";
import OcrExportCard from "./components/OcrExportCard.tsx";
import OcrReaderErrorBanner from "./components/OcrReaderErrorBanner.tsx";
import OcrReaderLayout from "./components/OcrReaderLayout.tsx";
import OcrReaderTopBar from "./components/OcrReaderTopBar.tsx";
import OcrResultCard from "./components/OcrResultCard.tsx";
import OcrSettingsCard from "./components/OcrSettingsCard.tsx";
import useOcrReader from "./hooks/useOcrReader.js";

export default function OcrReader() {
  const { error, exportCard, resultCard, settingsCard } = useOcrReader();

  return (
    <>
      <SEO pageKey="ocrReader" />

      <div
        className="w-full px-4 sm:px-6 lg:px-8 py-8 animate-fade-in"
        style={{ maxWidth: "1840px", margin: "0 auto" }}
      >
        <OcrReaderTopBar />
        <OcrReaderErrorBanner error={error} />

        <OcrReaderLayout
          left={<OcrResultCard {...resultCard} />}
          right={
            <div className="space-y-4">
              <OcrSettingsCard {...settingsCard} />
              <OcrExportCard {...exportCard} />
            </div>
          }
        />
      </div>
    </>
  );
}
