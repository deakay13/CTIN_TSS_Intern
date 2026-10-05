import { Icon, MessageBar, MessageBarType, PrimaryButton, Spinner, SpinnerSize, Stack } from "@fluentui/react";
import * as React from "react";

import { DropdownField } from "@core";

import type { ReportExportFormat } from "../../domain/models/ReportExport";
import type { IReportFilterOptionSnapshot } from "../../domain/models/ReportFilterOptions";
import type { ReportType } from "../../domain/models/ReportSavedView";
import type { IReportExportVM } from "../../viewmodels/useReportExportVM";
import ReportExportConfirmDialog, {
  getReportPhase3LayoutMode,
  REPORT_EXPORT_FORMAT_OPTIONS,
  useReportPhase3ViewportWidth,
} from "./ReportExportConfirmDialog";
import styles from "../../styles/ReportPhase3.module.scss";
import ReportPrintPreview from "./ReportPrintPreview";

export interface IReportExportActionProps {
  readonly format: ReportExportFormat;
  readonly reportType: ReportType;
  readonly vm: IReportExportVM;
  readonly options: IReportFilterOptionSnapshot;
  readonly viewportWidth?: number;
  readonly compact?: boolean;
  readonly confirmationOnly?: boolean;
  onFormatChange(format: ReportExportFormat): void;
}

const getStatusMessage = (vm: IReportExportVM): string | undefined => {
  switch (vm.state) {
    case "counting": return undefined;
    case "exporting": return "Đang chuẩn bị nội dung xuất...";
    case "ready": return "Tệp xuất đã sẵn sàng để tải xuống.";
    case "print-ready": return "Bản xem trước đã sẵn sàng.";
    case "limit": return "Dữ liệu vượt giới hạn xuất đồng bộ. Vui lòng thu hẹp bộ lọc và thử lại.";
    case "error": return vm.error || "Không thể xuất báo cáo. Vui lòng thử lại.";
    default: return undefined;
  }
};

export const ReportExportAction: React.FC<IReportExportActionProps> = ({
  format,
  reportType,
  vm,
  options,
  viewportWidth,
  compact = false,
  confirmationOnly = false,
  onFormatChange,
}) => {
  const layoutMode = getReportPhase3LayoutMode(useReportPhase3ViewportWidth(viewportWidth));
  const isBusy = vm.state === "counting" || vm.state === "exporting";
  const statusMessage = getStatusMessage(vm);
  return (
    <section
      aria-label={confirmationOnly ? "Xác nhận xuất báo cáo" : compact ? "Tùy chọn xuất báo cáo" : undefined}
      aria-labelledby={confirmationOnly || compact ? undefined : "report-export-title"}
      className={`${styles.exportSection} ${compact ? styles.compactSection : ""}`}
      data-layout-mode={layoutMode}
    >
      {!confirmationOnly && (
        <>
          <Stack
            data-responsive-actions="header"
            horizontal={layoutMode !== "mobile"}
            horizontalAlign="space-between"
            tokens={{ childrenGap: 8 }}
            verticalAlign="center"
            wrap={layoutMode === "tablet"}
          >
            {!compact && <h2 id="report-export-title" className={styles.heading}>Xuất báo cáo</h2>}
            <PrimaryButton
              className={styles.primaryActionButton}
              disabled={isBusy}
              onRenderIcon={() => (
                isBusy ? (
                  <Spinner size={SpinnerSize.xSmall} className={styles.buttonSpinner} />
                ) : (
                  <Icon iconName="Download" />
                )
              )}
              onClick={() => { void vm.prepare(); }}
              text={vm.state === "counting" ? "Đang kiểm tra..." : vm.state === "exporting" ? "Đang xuất..." : "Xuất báo cáo"}
            />
          </Stack>
          <DropdownField
            className={styles.exportDropdown}
            disabled={isBusy}
            label="Định dạng xuất"
            onChange={(val) => {
              if (val === "xlsx" || val === "print") onFormatChange(val);
            }}
            options={REPORT_EXPORT_FORMAT_OPTIONS}
            value={format}
          />
        </>
      )}
      {statusMessage && (
        <MessageBar
          messageBarType={vm.state === "error" ? MessageBarType.error : MessageBarType.info}
          role={vm.state === "error" ? "alert" : "status"}
        >
          {statusMessage}
        </MessageBar>
      )}
      <ReportExportConfirmDialog
        isExporting={vm.state === "exporting"}
        isOpen={vm.state === "confirm" || vm.state === "exporting"}
        format={format}
        onCancel={vm.cancel}
        onConfirm={() => { void vm.confirm(); }}
        onFormatChange={onFormatChange}
        rowCount={vm.rowCount || 0}
        reportType={reportType}
        viewportWidth={viewportWidth}
      />
      {vm.state === "print-ready" && vm.printPayload && (
        <ReportPrintPreview onClose={vm.dismissPrint} options={options} payload={vm.printPayload} />
      )}
    </section>
  );
};

export default ReportExportAction;
