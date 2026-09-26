import SEO from "../../shared/ui/SEO.tsx";
import ImageUpscalerErrorBanner from "./components/ImageUpscalerErrorBanner.tsx";
import ImageUpscalerLayout from "./components/ImageUpscalerLayout.tsx";
import UpscalerPreviewCard from "./components/UpscalerPreviewCard.tsx";
import UpscalerResultDetailsCard from "./components/UpscalerResultDetailsCard.tsx";
import UpscalerSettingsCard from "./components/UpscalerSettingsCard.tsx";
import UpscalerTopBar from "./components/UpscalerTopBar.tsx";
import useImageUpscaler from "./hooks/useImageUpscaler.js";

export default function ImageUpscaler() {
  const { error, previewCard, resultDetailsCard, settingsCard } =
    useImageUpscaler();

  return (
    <>
      <SEO pageKey="image-upscaler" />

      <div
        className="w-full px-4 sm:px-6 lg:px-8 py-8 animate-fade-in"
        style={{ maxWidth: "1760px", margin: "0 auto" }}
      >
        <UpscalerTopBar />
        <ImageUpscalerErrorBanner error={error} />

        <ImageUpscalerLayout
          left={
            <div className="space-y-4">
              <UpscalerPreviewCard {...previewCard} />
              <UpscalerResultDetailsCard {...resultDetailsCard} />
            </div>
          }
          right={<UpscalerSettingsCard {...settingsCard} />}
        />
      </div>
    </>
  );
}
