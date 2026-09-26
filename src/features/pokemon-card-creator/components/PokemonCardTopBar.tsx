import HistoryPanel from "../../../components/HistoryPanel.jsx";
import CreatorTopBar from "../../../shared/ui/CreatorTopBar.tsx";
import type { PokemonCardHistoryPanelProps } from "../hooks/usePokemonCardCreator.js";

export default function PokemonCardTopBar({
  historyPanel,
}: {
  historyPanel: PokemonCardHistoryPanelProps;
}) {
  // NOTE: HistoryPanel lives in the legacy shared `src/components/` and is
  // untyped `.jsx` (not part of this slice), so its props remain implicit.
  return <CreatorTopBar right={<HistoryPanel {...historyPanel} />} />;
}
