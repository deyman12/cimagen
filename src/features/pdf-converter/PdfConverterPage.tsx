import SEO from "../../shared/ui/SEO.tsx";
import PdfConverterTopBar from "./components/PdfConverterTopBar.tsx";
import PdfExportCard from "./components/PdfExportCard.tsx";
import PdfPreviewCard from "./components/PdfPreviewCard.tsx";
import PdfSettingsCard from "./components/PdfSettingsCard.tsx";
import usePdfConverter from "./hooks/usePdfConverter.js";
import ToolPageLayout from "../../shared/ui/ToolPageLayout.tsx";

export default function PdfConverter() {
  const { error, exportCard, previewCard, settingsCard } = usePdfConverter();

  return (
    <>
      <SEO pageKey="pdfConverter" />

      <ToolPageLayout
        columns="xl:grid-cols-[minmax(0,1.45fr)_420px]"
        maxWidth="1840px"
        header={<PdfConverterTopBar />}
        error={error}
        left={<PdfPreviewCard {...previewCard} />}
        right={
          <div className="space-y-4">
            <PdfSettingsCard {...settingsCard} />
            <PdfExportCard {...exportCard} />
          </div>
        }
      />
    </>
  );
}
