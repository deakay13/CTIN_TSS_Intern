import * as React from "react";

import type { IReportExportArtifact } from "../../domain/models/ReportExport";
import type { IReportFilterOptionSnapshot } from "../../domain/models/ReportFilterOptions";
import type { IReportQuery } from "../../domain/models/ReportQuery";
import type { IReportSavedViewAccess, ReportType } from "../../domain/models/ReportSavedView";
import type { IReportPhase3Services } from "../../services/createReportPhase3Services";
import { useReportExportVM } from "../../viewmodels/useReportExportVM";
import { useReportSavedViewsVM } from "../../viewmodels/useReportSavedViewsVM";
import ReportExportAction from "./ReportExportAction";
import ReportSavedViewsPanel from "./ReportSavedViewsPanel";
import styles from "./ReportPhase3.module.scss";

export interface IReportPhase3ActionsProps {
  readonly savedViewsQuery: IReportQuery;
  readonly exportQuery: IReportQuery;
  readonly options: IReportFilterOptionSnapshot;
  readonly access: IReportSavedViewAccess;
  readonly services: IReportPhase3Services;
  readonly viewportWidth?: number;
  readonly reportType?: ReportType;
  onRestore(query: IReportQuery): void;
  onDownload(artifact: IReportExportArtifact): void;
}

export const ReportPhase3Actions: React.FC<IReportPhase3ActionsProps> = ({
  savedViewsQuery,
  exportQuery,
  options,
  access,
  services,
  viewportWidth,
  reportType = "Dashboard",
  onRestore,
  onDownload,
}) => {
  const [format, setFormat] = React.useState<"csv" | "xlsx">("csv");
  const savedViews = useReportSavedViewsVM({
    access,
    onRestore,
    options,
    query: savedViewsQuery,
    reportType,
    services: { savedViews: services.savedViews },
  });
  const exportRequest = React.useMemo(
    () => ({ format, query: exportQuery, reportType }),
    [exportQuery, format, reportType],
  );
  const exportVm = useReportExportVM({
    onArtifact: onDownload,
    request: exportRequest,
    service: services.export,
  });

  return (
    <section className={styles.panel} aria-label="Thao tác báo cáo" data-report-region="phase3">
      <ReportSavedViewsPanel viewportWidth={viewportWidth} vm={savedViews} />
      <ReportExportAction
        format={format}
        onFormatChange={setFormat}
        reportType={reportType}
        viewportWidth={viewportWidth}
        vm={exportVm}
      />
    </section>
  );
};

export default ReportPhase3Actions;
