// NOTE: HistoryPanel is a shared cross-feature component owned by
// src/shared/ui/HistoryPanel.tsx (imported by 8 TopBars). It is not part of
// this slice's ownership; the note exists so a future reader will not
// re-add a per-feature copy.
import HistoryPanel from "../../../shared/ui/HistoryPanel.tsx";
import CreatorTopBar from "../../../shared/ui/CreatorTopBar.tsx";
import type { BlackpinkHistoryPanelProps } from "../hooks/useBlackpinkCreator.js";

export default function BlackpinkTopBar({
  historyPanel,
}: {
  historyPanel: BlackpinkHistoryPanelProps;
}) {
  return <CreatorTopBar right={<HistoryPanel {...historyPanel} />} />;
}
