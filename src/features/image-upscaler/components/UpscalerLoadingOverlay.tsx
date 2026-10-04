import JobProgress from "../../../shared/ui/JobProgress.tsx";

export default function UpscalerLoadingOverlay({
  elapsedLabel,
  percent,
  status,
}: {
  elapsedLabel: string;
  percent: number | null;
  status: string;
}) {
  return (
    <div
      className="absolute inset-0 flex items-center justify-center"
      style={{ backgroundColor: "rgba(15,23,42,0.18)" }}
    >
      <div
        className="w-[min(78%,22rem)] rounded-xl border px-5 py-4"
        style={{
          borderColor: "rgba(255,255,255,0.22)",
          backgroundColor: "rgba(15,23,42,0.8)",
        }}
      >
        <JobProgress
          barLabel="Upscale preview progress"
          elapsedLabel={elapsedLabel}
          onImage
          percent={percent}
          stage={status || "Upscaling image"}
        />
      </div>
    </div>
  );
}
