/** Public surface of the statistic-frame-creator slice (only import path from outside). */
export { default } from "./StatisticFrameCreatorPage.tsx";
export type {
  StatisticFrameCreatorViewModel,
  StatisticFramePreviewCardProps,
  StatisticFrameSettingsCardProps,
  StatisticFrameExportCardProps,
  StatisticFrameHistoryPanelProps,
  StatisticFrameHistoryState,
} from "./hooks/useStatisticFrameCreator.js";
export type {
  StatisticFrameLineMetrics,
  RenderStatisticFrame,
} from "./lib/statisticFrameRenderer.js";
