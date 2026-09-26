import HistoryPanel from "../HistoryPanel.jsx";
import CreatorTopBar from "../../shared/ui/CreatorTopBar.tsx";

export default function StatisticFrameTopBar({ historyPanel }) {
  return <CreatorTopBar right={<HistoryPanel {...historyPanel} />} />;
}
