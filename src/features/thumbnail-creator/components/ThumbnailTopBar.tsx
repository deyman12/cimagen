import HistoryPanel from "../../../components/HistoryPanel.jsx";
import CreatorTopBar from "../../../shared/ui/CreatorTopBar.tsx";
import type { ThumbnailHistoryPanelProps } from "../hooks/useThumbnailCreator.js";

export default function ThumbnailTopBar({
  historyPanel,
}: {
  historyPanel: ThumbnailHistoryPanelProps;
}) {
  return <CreatorTopBar right={<HistoryPanel {...historyPanel} />} />;
}
