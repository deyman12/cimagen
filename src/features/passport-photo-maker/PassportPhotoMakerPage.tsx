import SEO from "../../shared/ui/SEO.tsx";
import PassportPhotoExportCard from "./components/PassportPhotoExportCard.tsx";
import PassportPhotoPreviewCard from "./components/PassportPhotoPreviewCard.tsx";
import PassportPhotoSettingsCard from "./components/PassportPhotoSettingsCard.tsx";
import PassportPhotoTopBar from "./components/PassportPhotoTopBar.tsx";
import usePassportPhotoMaker from "./hooks/usePassportPhotoMaker.js";
import ToolPageLayout from "../../shared/ui/ToolPageLayout.tsx";

export default function PassportPhotoMaker() {
  const { exportCard, pageState, previewCard, settingsCard } =
    usePassportPhotoMaker();

  return (
    <>
      <SEO pageKey="passportPhotoMaker" />
      <ToolPageLayout
        columns="xl:grid-cols-[minmax(0,1.2fr)_420px]"
        stackRight
        header={
          <>
            <PassportPhotoTopBar />
            <div className="mb-8">
              <h1
                className="text-2xl font-bold mb-1"
                style={{ color: "var(--text-primary)" }}
              >
                Passport Photo Maker
              </h1>
              <p className="text-sm" style={{ color: "var(--text-tertiary)" }}>
                Make an Indonesian pas foto: pick a print size, frame the
                crop, and the background is replaced with solid red, blue or
                white — exported at 300 DPI, alone or tiled on a 4R sheet.
              </p>
            </div>
          </>
        }
        error={pageState.error}
        left={<PassportPhotoPreviewCard {...previewCard} />}
        right={
          <>
            <PassportPhotoSettingsCard {...settingsCard} />
            <PassportPhotoExportCard {...exportCard} />
          </>
        }
      />
    </>
  );
}
