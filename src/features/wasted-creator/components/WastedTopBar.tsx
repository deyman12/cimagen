import HistoryPanel from "../../../components/HistoryPanel.jsx";
import CreatorTopBar from "../../../shared/ui/CreatorTopBar.tsx";
import type { WastedHistoryPanelProps } from "../hooks/useWastedCreator.js";

export default function WastedTopBar({
  historyPanel,
}: {
  historyPanel: WastedHistoryPanelProps;
}) {
  return <CreatorTopBar right={<HistoryPanel {...historyPanel} />} />;
}
