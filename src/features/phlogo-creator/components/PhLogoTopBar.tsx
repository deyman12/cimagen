// NOTE: HistoryPanel still lives in legacy src/components (shared by 8 other
// TopBars); the orchestrator relocates it to src/shared — repoint then.
import HistoryPanel from "../../../components/HistoryPanel.jsx";
import type { PhLogoHistoryPanelProps } from "../hooks/usePhLogoCreator.js";
import CreatorTopBar from "../../../shared/ui/CreatorTopBar.tsx";

export default function PhLogoTopBar({
  historyPanel,
}: {
  historyPanel: PhLogoHistoryPanelProps;
}) {
  return <CreatorTopBar right={<HistoryPanel {...historyPanel} />} />;
}
