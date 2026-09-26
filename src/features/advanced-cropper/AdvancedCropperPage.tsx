import SEO from "../../shared/ui/SEO.tsx";
import AdvancedCropperErrorBanner from "./components/AdvancedCropperErrorBanner.tsx";
import AdvancedCropperHeader from "./components/AdvancedCropperHeader.tsx";
import CropSettingsCard from "./components/CropSettingsCard.tsx";
import CropTypeCard from "./components/CropTypeCard.tsx";
import ExportCard from "./components/ExportCard.tsx";
import ImagePreviewCard from "./components/ImagePreviewCard.tsx";
import useAdvancedCropper from "./hooks/useAdvancedCropper.js";

export default function AdvancedCropper() {
  const { error, previewCard, cropTypeCard, settingsCard, exportCard } =
    useAdvancedCropper();

  return (
    <>
      <SEO pageKey="advanced-cropper" />

      <div
        className="w-full px-4 sm:px-6 lg:px-8 py-6 animate-fade-in"
        style={{ maxWidth: "1420px", margin: "0 auto" }}
      >
        <AdvancedCropperHeader />
        <AdvancedCropperErrorBanner error={error} />

        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.15fr)_360px] gap-6 items-start">
          <div className="space-y-4 min-w-0">
            <ImagePreviewCard {...previewCard} />
            <CropTypeCard {...cropTypeCard} />
            <ExportCard {...exportCard} />
          </div>

          <div className="lg:self-start">
            <CropSettingsCard {...settingsCard} />
          </div>
        </div>
      </div>
    </>
  );
}
