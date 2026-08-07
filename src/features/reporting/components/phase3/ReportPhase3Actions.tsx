import * as React from "react";

import type { IReportExportArtifact } from "../../domain/models/ReportExport";
import type { IReportFilterOptionSnapshot } from "../../domain/models/ReportFilterOptions";
import type { IReportQuery } from "../../domain/models/ReportQuery";
import type { IReportSavedViewAccess, ReportType } from "../../domain/models/ReportSavedView";
import type { IReportPhase3Services } from "../../services/createReportPhase3Services";
import type { IReportRuntimeAccess } from "../../services/ReportServiceBundle";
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
  /** Compatibility seam for direct component tests; the dashboard always supplies this map. */
  readonly capabilities?: Pick<IReportRuntimeAccess, "can">;
  readonly canExport?: boolean;
  /** Incremented by a report-detail export shortcut to start the shared export flow. */
  readonly autoPrepareToken?: number;
  readonly viewportWidth?: number;
  readonly reportType?: ReportType;
  readonly onExportBusyChange?: (isBusy: boolean) => void;
  onRestore(query: IReportQuery): void;
  onDownload(artifact: IReportExportArtifact): void;
}

const ReportExportRegion: React.FC<{
  readonly exportQuery: IReportQuery;
  readonly reportType: ReportType;
  readonly services: IReportPhase3Services;
  readonly options: IReportFilterOptionSnapshot;
  readonly viewportWidth?: number;
  readonly autoPrepareToken?: number;
  readonly onExportBusyChange?: (isBusy: boolean) => void;
  readonly onDownload: (artifact: IReportExportArtifact) => void;
}> = ({ exportQuery, reportType, services, options, autoPrepareToken, viewportWidth, onExportBusyChange, onDownload }) => {
  const [format, setFormat] = React.useState<"csv" | "xlsx" | "print">("xlsx");
  const exportRequest = React.useMemo(
    () => ({ format, query: exportQuery, reportType }),
    [exportQuery, format, reportType],
  );
  const exportVm = useReportExportVM({ onArtifact: onDownload, request: exportRequest, service: services.export });
  React.useEffect(() => {
    if (autoPrepareToken === undefined || autoPrepareToken <= 0) return;
    void exportVm.prepare();
  }, [autoPrepareToken, exportVm.prepare]);
  React.useEffect(() => {
    const isBusy = exportVm.state === "counting" || exportVm.state === "exporting";
    onExportBusyChange?.(isBusy);
  }, [exportVm.state, onExportBusyChange]);
  return <ReportExportAction format={format} onFormatChange={setFormat} options={options} reportType={reportType} viewportWidth={viewportWidth} vm={exportVm} />;
};

const actionForReportType = (reportType: ReportType): "report.kpi.view" | "report.workload.view" | "report.customer_project.view" | "report.sla_timeline.view" => {
  if (reportType === "Workload") return "report.workload.view";
  if (reportType === "Customer") return "report.customer_project.view";
  if (reportType === "SLA") return "report.sla_timeline.view";
  return "report.kpi.view";
};

export const ReportPhase3Actions: React.FC<IReportPhase3ActionsProps> = ({
  savedViewsQuery,
  exportQuery,
  options,
  access,
  capabilities,
  canExport,
  autoPrepareToken,
  services,
  viewportWidth,
  reportType = "Dashboard",
  onExportBusyChange,
  onRestore,
  onDownload,
}) => {
  const savedViews = useReportSavedViewsVM({
    access,
    onRestore,
    options,
    query: savedViewsQuery,
    reportType,
    services: { savedViews: services.savedViews },
  });
  const can = capabilities?.can || (() => true);
  const canExportReport = canExport !== false && can(actionForReportType(reportType));

  return (
    <section className={styles.panel} aria-label="Thao tác báo cáo" data-report-region="phase3">
      <ReportSavedViewsPanel viewportWidth={viewportWidth} vm={savedViews} />
      {canExportReport && <ReportExportRegion autoPrepareToken={autoPrepareToken} exportQuery={exportQuery} onDownload={onDownload} onExportBusyChange={onExportBusyChange} options={options} reportType={reportType} services={services} viewportWidth={viewportWidth} />}
    </section>
  );
};

export default ReportPhase3Actions;
