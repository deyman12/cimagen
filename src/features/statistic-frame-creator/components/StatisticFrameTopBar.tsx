import HistoryPanel from "../../../components/HistoryPanel.jsx";
import CreatorTopBar from "../../../shared/ui/CreatorTopBar.tsx";
import type { StatisticFrameHistoryPanelProps } from "../hooks/useStatisticFrameCreator.js";

export default function StatisticFrameTopBar({
  historyPanel,
}: {
  historyPanel: StatisticFrameHistoryPanelProps;
}) {
  return <CreatorTopBar right={<HistoryPanel {...historyPanel} />} />;
}
