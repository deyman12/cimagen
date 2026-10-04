import SEO from "../../shared/ui/SEO.tsx";
import PokemonCardExportCard from "./components/PokemonCardExportCard.tsx";
import PokemonCardPreviewCard from "./components/PokemonCardPreviewCard.tsx";
import PokemonCardSettingsCard from "./components/PokemonCardSettingsCard.tsx";
import PokemonCardTopBar from "./components/PokemonCardTopBar.tsx";
import usePokemonCardCreator from "./hooks/usePokemonCardCreator.js";
import ToolPageLayout from "../../shared/ui/ToolPageLayout.tsx";
import RelatedToolsCard from "../../shared/ui/RelatedToolsCard.tsx";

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
      <ToolPageLayout
        columns="xl:grid-cols-[minmax(0,1.2fr)_440px]"
        stackRight
        header={
          <>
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
          </>
        }
        error={pageState.error}
        left={<PokemonCardPreviewCard {...previewCard} />}
        right={
          <>
            <PokemonCardSettingsCard {...settingsCard} />
            <PokemonCardExportCard {...exportCard} />
            <RelatedToolsCard sourceId="pokemoncard" />
          </>
        }
      >
        <canvas ref={exportCanvasRef} className="hidden" />
      </ToolPageLayout>
    </>
  );
}
