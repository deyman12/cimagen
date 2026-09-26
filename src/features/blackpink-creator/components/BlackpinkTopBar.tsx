// NOTE: HistoryPanel is a legacy cross-feature component still at
// src/components/HistoryPanel.jsx (imported by 7 slices); it is not part of
// this slice's ownership. Repoint when the orchestrator relocates it.
import HistoryPanel from "../../../components/HistoryPanel.jsx";
import CreatorTopBar from "../../../shared/ui/CreatorTopBar.tsx";
import type { BlackpinkHistoryPanelProps } from "../hooks/useBlackpinkCreator.js";

export default function BlackpinkTopBar({
  historyPanel,
}: {
  historyPanel: BlackpinkHistoryPanelProps;
}) {
  return <CreatorTopBar right={<HistoryPanel {...historyPanel} />} />;
}
