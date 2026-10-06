import CreatorTopBar from "../../../shared/ui/CreatorTopBar.tsx";

export default function CompressorTopBar() {
  return (
    <>
      <CreatorTopBar />

      <div className="mb-8">
        <h1
          className="text-2xl font-bold mb-1"
          style={{ color: "var(--text-primary)" }}
        >
          Image Compressor
        </h1>
        <p className="text-sm" style={{ color: "var(--text-tertiary)" }}>
          Search encoder quality and, when needed, image dimensions for the
          largest encode that fits a target file size.
        </p>
      </div>
    </>
  );
}
