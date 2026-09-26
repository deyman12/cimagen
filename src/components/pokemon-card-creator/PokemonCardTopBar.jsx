import HistoryPanel from "../HistoryPanel.jsx";
import CreatorTopBar from "../../shared/ui/CreatorTopBar.tsx";

export default function PokemonCardTopBar({ historyPanel }) {
  return <CreatorTopBar right={<HistoryPanel {...historyPanel} />} />;
}
