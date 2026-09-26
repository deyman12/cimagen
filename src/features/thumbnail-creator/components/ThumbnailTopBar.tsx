import HistoryPanel from "../../../shared/ui/HistoryPanel.tsx";
import CreatorTopBar from "../../../shared/ui/CreatorTopBar.tsx";
import type { ThumbnailHistoryPanelProps } from "../hooks/useThumbnailCreator.js";

export default function ThumbnailTopBar({
  historyPanel,
}: {
  historyPanel: ThumbnailHistoryPanelProps;
}) {
  return <CreatorTopBar right={<HistoryPanel {...historyPanel} />} />;
}
