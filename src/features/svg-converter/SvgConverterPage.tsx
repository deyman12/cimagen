import SEO from "../../shared/ui/SEO.tsx";
import SvgExportCard from "./components/SvgExportCard.tsx";
import SvgPreviewCard from "./components/SvgPreviewCard.tsx";
import SvgSettingsCard from "./components/SvgSettingsCard.tsx";
import SvgTopBar from "./components/SvgTopBar.tsx";
import useSvgConverter from "./hooks/useSvgConverter.js";
import ToolPageLayout from "../../shared/ui/ToolPageLayout.tsx";

export default function SvgConverter() {
  const { exportCard, pageState, previewCard, settingsCard } =
    useSvgConverter();
  return (
    <>
      <SEO pageKey="svgConverter" />
      <ToolPageLayout
        columns="xl:grid-cols-[minmax(0,1.2fr)_420px]"
        stackRight
        header={
          <>
            <SvgTopBar />
            <div className="mb-8">
              <h1
                className="text-2xl font-bold mb-1"
                style={{ color: "var(--text-primary)" }}
              >
                Image to SVG Converter
              </h1>
              <p className="text-sm" style={{ color: "var(--text-tertiary)" }}>
                Convert raster images to vector SVG format.
              </p>
            </div>
          </>
        }
        error={pageState.error}
        left={<SvgPreviewCard {...previewCard} />}
        right={
          <>
            <SvgSettingsCard {...settingsCard} />
            <SvgExportCard {...exportCard} />
          </>
        }
      />
    </>
  );
}
