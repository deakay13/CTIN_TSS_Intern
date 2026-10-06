import { DefaultButton, Icon, PrimaryButton } from "@fluentui/react";
import * as React from "react";
import { SidePanel } from "@core";

import type { IReportExportArtifact, ReportExportFormat } from "../../domain/models/ReportExport";
import type { IReportFilterOptionSnapshot } from "../../domain/models/ReportFilterOptions";
import type { IReportQuery } from "../../domain/models/ReportQuery";
import type { IReportSavedViewAccess, ReportType } from "../../domain/models/ReportSavedView";
import type { IReportPhase3Services } from "../../services/createReportPhase3Services";
import type { IReportRuntimeAccess } from "../../services/ReportServiceBundle";
import { useReportExportVM } from "../../viewmodels/useReportExportVM";
import { useReportSavedViewsVM } from "../../viewmodels/useReportSavedViewsVM";
import ReportExportAction from "./ReportExportAction";
import { ReportSavedViewSummaryModal } from "./ReportSavedViewSummaryModal";
import ReportSavedViewsPanel from "./ReportSavedViewsPanel";
import styles from "../../styles/ReportPhase3.module.scss";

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
  readonly compact?: boolean;
  readonly reportType?: ReportType;
  /** Keep the shared panels mounted while allowing the page to hide duplicate desktop triggers on mobile. */
  readonly showTriggerButtons?: boolean;
  /** Allow hiding the saved views button while keeping panels and modal accessible. */
  readonly showSavedViewsButton?: boolean;
  readonly onExportBusyChange?: (isBusy: boolean) => void;
  onRestore(query: IReportQuery): void;
  onDownload(artifact: IReportExportArtifact): void;
}

export interface IReportPhase3ActionsHandle {
  openSavedViews(): void;
  openExport(): void;
}

const ReportExportRegion: React.FC<{
  readonly exportQuery: IReportQuery;
  readonly reportType: ReportType;
  readonly services: IReportPhase3Services;
  readonly options: IReportFilterOptionSnapshot;
  readonly viewportWidth?: number;
  readonly autoPrepareToken?: number;
  readonly compact?: boolean;
  readonly onExportBusyChange?: (isBusy: boolean) => void;
  readonly onDownload: (artifact: IReportExportArtifact) => void;
}> = ({ exportQuery, reportType, services, options, autoPrepareToken, compact = false, viewportWidth, onExportBusyChange, onDownload }) => {
  const [format, setFormat] = React.useState<"xlsx" | "print">("xlsx");
  const [formatChangeToken, setFormatChangeToken] = React.useState(0);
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
  React.useEffect(() => {
    if (formatChangeToken <= 0) return;
    void exportVm.prepare();
  }, [exportVm.prepare, formatChangeToken]);
  const handleFormatChange = React.useCallback((nextFormat: ReportExportFormat): void => {
    setFormat(nextFormat);
    if (exportVm.state === "confirm") setFormatChangeToken((token) => token + 1);
  }, [exportVm.state]);
  return <ReportExportAction compact={compact} confirmationOnly format={format} onFormatChange={handleFormatChange} options={options} reportType={reportType} viewportWidth={viewportWidth} vm={exportVm} />;
};

const actionForReportType = (reportType: ReportType): "report.kpi.view" | "report.workload.view" | "report.customer_project.view" | "report.sla_timeline.view" | "report.sla_risk.view" => {
  if (reportType === "Workload") return "report.workload.view";
  if (reportType === "Customer") return "report.customer_project.view";
  if (reportType === "SLA") return "report.sla_timeline.view";
  if (reportType === "SlaRisk") return "report.sla_risk.view";
  return "report.kpi.view";
};

export const ReportPhase3Actions = React.forwardRef<IReportPhase3ActionsHandle, IReportPhase3ActionsProps>(({
  savedViewsQuery,
  exportQuery,
  options,
  access,
  capabilities,
  canExport,
  autoPrepareToken,
  compact = true,
  services,
  viewportWidth,
  reportType = "Dashboard",
  showTriggerButtons = true,
  showSavedViewsButton = true,
  onExportBusyChange,
  onRestore,
  onDownload,
}, ref) => {
  const [activePanel, setActivePanel] = React.useState<"saved" | null>(null);
  const [manualExportToken, setManualExportToken] = React.useState(0);
  const [isExportBusy, setIsExportBusy] = React.useState(false);
  const handleRestore = React.useCallback((query: IReportQuery): void => {
    onRestore(query);
    setActivePanel(null);
  }, [onRestore]);
  const savedViewsServices = React.useMemo(
    () => ({ savedViews: services.savedViews }),
    [services.savedViews]
  );
  const savedViews = useReportSavedViewsVM({
    access,
    onRestore: handleRestore,
    options,
    query: savedViewsQuery,
    reportType,
    services: savedViewsServices,
  });
  const can = capabilities?.can || (() => true);
  const canExportReport = canExport !== false && can(actionForReportType(reportType));
  const openSavedViews = React.useCallback(() => setActivePanel("saved"), []);
  const openExport = React.useCallback(() => {
    if (!canExportReport) return;
    setIsExportBusy(true);
    setActivePanel(null);
    setManualExportToken((token) => token + 1);
  }, [canExportReport]);
  const handleExportBusyChange = React.useCallback((isBusy: boolean): void => {
    setIsExportBusy(isBusy);
    onExportBusyChange?.(isBusy);
  }, [onExportBusyChange]);
  React.useImperativeHandle(ref, () => ({ openSavedViews, openExport }), [openExport, openSavedViews]);

  return (
    <section className={styles.actionBar} aria-label="Thao tác báo cáo" data-report-region="phase3">
      {showTriggerButtons && (
        <div className={styles.actionButtons}>
          {showSavedViewsButton && (
            <DefaultButton
              className={styles.actionButton}
              iconProps={{ iconName: "FavoriteStar" }}
              onClick={openSavedViews}
              text={savedViews.views.length > 0 ? `Bộ lọc đã lưu (${savedViews.views.length})` : "Bộ lọc đã lưu"}
              onRenderText={() => (
                <>
                  <span>Bộ lọc đã lưu</span>
                  {savedViews.views.length > 0 && (
                    <span className={styles.buttonBadge}>{savedViews.views.length}</span>
                  )}
                </>
              )}
            />
          )}
          {canExportReport && (
            <PrimaryButton
              className={styles.exportActionButton}
              disabled={isExportBusy}
              onRenderIcon={() => (
                <Icon
                  className={isExportBusy ? styles.spinningIcon : undefined}
                  iconName={isExportBusy ? "Sync" : "Download"}
                />
              )}
              onClick={openExport}
              text="Xuất"
            />
          )}
        </div>
      )}

      <SidePanel
        title="Bộ lọc đã lưu"
        headerIcon="FavoriteStar"
        isOpen={activePanel === "saved"}
        onClose={() => setActivePanel(null)}
        width="medium"
      >
        <ReportSavedViewsPanel compact={compact} viewportWidth={viewportWidth} vm={savedViews} />
      </SidePanel>

      {canExportReport && (
        <ReportExportRegion
          autoPrepareToken={(autoPrepareToken || 0) + manualExportToken}
          compact={compact}
          exportQuery={exportQuery}
          onDownload={onDownload}
          onExportBusyChange={handleExportBusyChange}
          options={options}
          reportType={reportType}
          services={services}
          viewportWidth={viewportWidth}
        />
      )}

      <ReportSavedViewSummaryModal
        view={savedViews.viewSummary}
        onClose={savedViews.closeViewSummary}
        onApply={(view) => {
          savedViews.applyView(view);
          setActivePanel(null);
        }}
      />
    </section>
  );
});
ReportPhase3Actions.displayName = "ReportPhase3Actions";

export default ReportPhase3Actions;
