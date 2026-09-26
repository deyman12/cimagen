import HistoryPanel from "../../../components/HistoryPanel.jsx";
import CreatorTopBar from "../../../shared/ui/CreatorTopBar.tsx";
import type { PaperWriterHistoryPanelProps } from "../hooks/usePaperWriterCreator.js";

export default function PaperWriterTopBar({
  historyPanel,
}: {
  historyPanel: PaperWriterHistoryPanelProps;
}) {
  return <CreatorTopBar right={<HistoryPanel {...historyPanel} />} />;
}
