import SEO from "../../shared/ui/SEO.tsx";
import QrExportCard from "./components/QrExportCard.tsx";
import QrScanCard from "./components/QrScanCard.tsx";
import QrSettingsCard from "./components/QrSettingsCard.tsx";
import QrStudioCard from "./components/QrStudioCard.tsx";
import QrTopBar from "./components/QrTopBar.tsx";
import useQrCodeStudio from "./hooks/useQrCodeStudio.js";
import ToolPageLayout from "../../shared/ui/ToolPageLayout.tsx";

export default function QrCodeStudio() {
  const { exportCard, pageState, scanCard, settingsCard, studioCard } =
    useQrCodeStudio();
  const isCreate = studioCard.mode === "create";

  return (
    <>
      <SEO pageKey="qrCodeStudio" />
      <ToolPageLayout
        columns="xl:grid-cols-[minmax(0,1.2fr)_420px]"
        stackRight
        header={
          <>
            <QrTopBar />
            <div className="mb-8">
              <h1
                className="text-2xl font-bold mb-1"
                style={{ color: "var(--text-primary)" }}
              >
                QR Code Studio
              </h1>
              <p className="text-sm" style={{ color: "var(--text-tertiary)" }}>
                Create a QR code from any text or link, or scan one from an
                image — both run entirely in your browser.
              </p>
            </div>
          </>
        }
        error={pageState.error}
        left={<QrStudioCard {...studioCard} />}
        right={
          isCreate ? (
            <>
              <QrSettingsCard {...settingsCard} />
              <QrExportCard {...exportCard} />
            </>
          ) : (
            <QrScanCard {...scanCard} />
          )
        }
      />
    </>
  );
}
