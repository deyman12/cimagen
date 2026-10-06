import CreatorTopBar from "../../../shared/ui/CreatorTopBar.tsx";

export default function AdjustTopBar() {
  return (
    <>
      <CreatorTopBar />

      <div className="mb-8">
        <h1
          className="text-2xl font-bold mb-1"
          style={{ color: "var(--text-primary)" }}
        >
          Image Adjust
        </h1>
        <p className="text-sm" style={{ color: "var(--text-tertiary)" }}>
          Set white balance, brightness, contrast, saturation and hue with five
          sliders, then download the same pixels as PNG, JPG, or WebP. Every
          pass runs in the browser.
        </p>
      </div>
    </>
  );
}
