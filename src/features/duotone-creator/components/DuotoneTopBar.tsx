// HistoryPanel is a shared legacy component (src/components/HistoryPanel.jsx,
// used by 8 TopBars); it is not owned by this slice, so it stays at its path.
import HistoryPanel from "../../../components/HistoryPanel.jsx";
import CreatorTopBar from "../../../shared/ui/CreatorTopBar.tsx";
import type { DuotoneHistoryPanelProps } from "../hooks/useDuotoneCreator.js";

export default function DuotoneTopBar({
  historyPanel,
}: {
  historyPanel: DuotoneHistoryPanelProps;
}) {
  return <CreatorTopBar right={<HistoryPanel {...historyPanel} />} />;
}
