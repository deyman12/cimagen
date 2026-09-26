import SEO from "../../shared/ui/SEO.tsx";
import PokemonCardExportCard from "./components/PokemonCardExportCard.tsx";
import PokemonCardLayout from "./components/PokemonCardLayout.tsx";
import PokemonCardPreviewCard from "./components/PokemonCardPreviewCard.tsx";
import PokemonCardSettingsCard from "./components/PokemonCardSettingsCard.tsx";
import PokemonCardTopBar from "./components/PokemonCardTopBar.tsx";
import usePokemonCardCreator from "./hooks/usePokemonCardCreator.js";

export default function PokemonCardCreator() {
  const {
    exportCanvasRef,
    exportCard,
    historyPanel,
    pageState,
    previewCard,
    settingsCard,
  } = usePokemonCardCreator();

  return (
    <>
      <SEO pageKey="pokemonCardCreator" />
      <div
        className="w-full px-4 sm:px-6 lg:px-8 py-8 animate-fade-in"
        style={{ maxWidth: "1760px", margin: "0 auto" }}
      >
        <PokemonCardTopBar historyPanel={historyPanel} />
        <div className="mb-8">
          <h1
            className="text-2xl font-bold mb-1"
            style={{ color: "var(--text-primary)" }}
          >
            Pokémon Card Generator
          </h1>
          <p className="text-sm" style={{ color: "var(--text-tertiary)" }}>
            Create custom Pokémon-style trading cards.
          </p>
        </div>
        {pageState.error && (
          <div
            className="mb-6 flex items-start gap-3 px-4 py-3 rounded-xl text-sm animate-fade-in"
            style={{
              backgroundColor: "rgba(239, 68, 68, 0.08)",
              border: "1px solid rgba(239, 68, 68, 0.2)",
              color: "#ef4444",
            }}
          >
            <span>{pageState.error}</span>
          </div>
        )}
        <PokemonCardLayout
          left={<PokemonCardPreviewCard {...previewCard} />}
          right={
            <>
              <PokemonCardSettingsCard {...settingsCard} />
              <PokemonCardExportCard {...exportCard} />
            </>
          }
        />
        <canvas ref={exportCanvasRef} className="hidden" />
      </div>
    </>
  );
}
