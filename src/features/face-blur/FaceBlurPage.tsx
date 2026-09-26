import SEO from "../../shared/ui/SEO.tsx";
import FaceBlurErrorBanner from "./components/FaceBlurErrorBanner.tsx";
import FaceBlurLayout from "./components/FaceBlurLayout.tsx";
import FaceBlurPreviewCard from "./components/FaceBlurPreviewCard.tsx";
import FaceBlurResultDetailsCard from "./components/FaceBlurResultDetailsCard.tsx";
import FaceBlurSettingsCard from "./components/FaceBlurSettingsCard.tsx";
import FaceBlurTopBar from "./components/FaceBlurTopBar.tsx";
import useFaceBlur from "./hooks/useFaceBlur.js";

export default function FaceBlurTool() {
  const { error, previewCard, settingsCard, resultDetailsCard } = useFaceBlur();

  return (
    <>
      <SEO pageKey="face-blur" />

      <div
        className="w-full px-4 sm:px-6 lg:px-8 py-8 animate-fade-in"
        style={{ maxWidth: "1760px", margin: "0 auto" }}
      >
        <FaceBlurTopBar />
        <FaceBlurErrorBanner error={error} />

        <FaceBlurLayout
          left={<FaceBlurPreviewCard {...previewCard} />}
          right={
            <div className="space-y-4">
              <FaceBlurSettingsCard {...settingsCard} />
              <FaceBlurResultDetailsCard {...resultDetailsCard} />
            </div>
          }
        />
      </div>
    </>
  );
}
