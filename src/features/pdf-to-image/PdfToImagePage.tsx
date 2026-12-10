import SEO from "../../shared/ui/SEO.tsx";
import PdfToImageExportCard from "./components/PdfToImageExportCard.tsx";
import PdfToImagePreviewCard from "./components/PdfToImagePreviewCard.tsx";
import PdfToImageSettingsCard from "./components/PdfToImageSettingsCard.tsx";
import PdfToImageTopBar from "./components/PdfToImageTopBar.tsx";
import usePdfToImage from "./hooks/usePdfToImage.js";
import ToolPageLayout from "../../shared/ui/ToolPageLayout.tsx";

export default function PdfToImage() {
  const { exportCard, pageState, previewCard, settingsCard } = usePdfToImage();

  return (
    <>
      <SEO pageKey="pdfToImage" />
      <ToolPageLayout
        columns="xl:grid-cols-[minmax(0,1.2fr)_420px]"
        stackRight
        header={
          <>
            <PdfToImageTopBar />
            <div className="mb-8">
              <h1
                className="text-2xl font-bold mb-1"
                style={{ color: "var(--text-primary)" }}
              >
                PDF to Image
              </h1>
              <p className="text-sm" style={{ color: "var(--text-tertiary)" }}>
                Render every page of a PDF to a PNG or JPG image — pick a
                render scale, download pages one by one, or take them all
                as a ZIP.
              </p>
            </div>
          </>
        }
        error={pageState.error}
        left={<PdfToImagePreviewCard {...previewCard} />}
        right={
          <>
            <PdfToImageSettingsCard {...settingsCard} />
            <PdfToImageExportCard {...exportCard} />
          </>
        }
      />
    </>
  );
}
