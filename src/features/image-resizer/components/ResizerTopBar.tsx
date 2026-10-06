import CreatorTopBar from "../../../shared/ui/CreatorTopBar.tsx";

export default function ResizerTopBar() {
  return (
    <>
      <CreatorTopBar />

      <div className="mb-8">
        <h1
          className="text-2xl font-bold mb-1"
          style={{ color: "var(--text-primary)" }}
        >
          Image Resizer
        </h1>
        <p className="text-sm" style={{ color: "var(--text-tertiary)" }}>
          Resize a batch to exact pixels, to a percentage of each source, or to a
          named preset, then download one ZIP. Every file is resized in the
          browser.
        </p>
      </div>
    </>
  );
}
