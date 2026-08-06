import { Icon, MessageBar, MessageBarType, PrimaryButton, Spinner, SpinnerSize, Stack } from "@fluentui/react";
import * as React from "react";

import { DropdownField } from "@core";

import type { ReportExportFormat } from "../../domain/models/ReportExport";
import type { IReportFilterOptionSnapshot } from "../../domain/models/ReportFilterOptions";
import type { ReportType } from "../../domain/models/ReportSavedView";
import type { IReportExportVM } from "../../viewmodels/useReportExportVM";
import ReportExportConfirmDialog, {
  getReportPhase3LayoutMode,
  useReportPhase3ViewportWidth,
} from "./ReportExportConfirmDialog";
import styles from "./ReportPhase3.module.scss";
import ReportPrintPreview from "./ReportPrintPreview";

export interface IReportExportActionProps {
  readonly format: ReportExportFormat;
  readonly reportType: ReportType;
  readonly vm: IReportExportVM;
  readonly options: IReportFilterOptionSnapshot;
  readonly viewportWidth?: number;
  onFormatChange(format: ReportExportFormat): void;
}

const EXPORT_FORMAT_OPTIONS = [
  { value: "csv", label: "CSV (.csv)" },
  { value: "xlsx", label: "Excel (.xlsx)" },
  { value: "print", label: "PDF (In/Lưu PDF)" },
];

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
  onFormatChange,
}) => {
  const layoutMode = getReportPhase3LayoutMode(useReportPhase3ViewportWidth(viewportWidth));
  const isBusy = vm.state === "counting" || vm.state === "exporting";
  const statusMessage = getStatusMessage(vm);
  return (
    <section className={styles.exportSection} aria-labelledby="report-export-title">
      <h2 className={styles.heading} id="report-export-title">Xuất báo cáo</h2>
      <DropdownField
        disabled={isBusy}
        label="Định dạng xuất"
        onChange={(val) => {
          if (val === "csv" || val === "xlsx" || val === "print") onFormatChange(val);
        }}
        options={EXPORT_FORMAT_OPTIONS}
        value={format}
      />
      <Stack
        className={styles.exportActions}
        data-layout="report-export-action"
        data-layout-mode={layoutMode}
        data-responsive-actions="export"
        horizontal={layoutMode !== "mobile"}
        tokens={{ childrenGap: 8 }}
        wrap={layoutMode === "tablet"}
      >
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
