import SEO from "../../shared/ui/SEO.tsx";
import PdfConverterErrorBanner from "./components/PdfConverterErrorBanner.tsx";
import PdfConverterLayout from "./components/PdfConverterLayout.tsx";
import PdfConverterTopBar from "./components/PdfConverterTopBar.tsx";
import PdfExportCard from "./components/PdfExportCard.tsx";
import PdfPreviewCard from "./components/PdfPreviewCard.tsx";
import PdfSettingsCard from "./components/PdfSettingsCard.tsx";
import usePdfConverter from "./hooks/usePdfConverter.js";

export default function PdfConverter() {
  const { error, exportCard, previewCard, settingsCard } = usePdfConverter();

  return (
    <>
      <SEO pageKey="pdfConverter" />

      <div
        className="w-full px-4 sm:px-6 lg:px-8 py-8 animate-fade-in"
        style={{ maxWidth: "1840px", margin: "0 auto" }}
      >
        <PdfConverterTopBar />
        <PdfConverterErrorBanner error={error} />

        <PdfConverterLayout
          left={<PdfPreviewCard {...previewCard} />}
          right={
            <div className="space-y-4">
              <PdfSettingsCard {...settingsCard} />
              <PdfExportCard {...exportCard} />
            </div>
          }
        />
      </div>
    </>
  );
}
