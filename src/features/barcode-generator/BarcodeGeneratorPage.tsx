import SEO from "../../shared/ui/SEO.tsx";
import BarcodeExportCard from "./components/BarcodeExportCard.tsx";
import BarcodeSettingsCard from "./components/BarcodeSettingsCard.tsx";
import BarcodeStudioCard from "./components/BarcodeStudioCard.tsx";
import BarcodeGeneratorTopBar from "./components/BarcodeGeneratorTopBar.tsx";
import useBarcodeGenerator from "./hooks/useBarcodeGenerator.js";
import ToolPageLayout from "../../shared/ui/ToolPageLayout.tsx";

export default function BarcodeGenerator() {
  const { exportCard, pageState, settingsCard, studioCard } =
    useBarcodeGenerator();

  return (
    <>
      <SEO pageKey="barcodeGenerator" />
      <ToolPageLayout
        columns="xl:grid-cols-[minmax(0,1.2fr)_420px]"
        stackRight
        header={
          <>
            <BarcodeGeneratorTopBar />
            <div className="mb-8">
              <h1
                className="text-2xl font-bold mb-1"
                style={{ color: "var(--text-primary)" }}
              >
                Barcode Generator
              </h1>
              <p className="text-sm" style={{ color: "var(--text-tertiary)" }}>
                Turn text into a scannable barcode: CODE128 for general
                text, EAN-13 for product codes with the check digit
                computed for you. Export as PNG or SVG.
              </p>
            </div>
          </>
        }
        error={pageState.error}
        left={<BarcodeStudioCard {...studioCard} />}
        right={
          <>
            <BarcodeSettingsCard {...settingsCard} />
            <BarcodeExportCard {...exportCard} />
          </>
        }
      />
    </>
  );
}
