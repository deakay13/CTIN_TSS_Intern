import { DefaultButton, PrimaryButton, Stack } from "@fluentui/react";
import * as React from "react";

import { DropdownField } from "@core";
import { Modal } from "@core/ui";
import type { ReportExportFormat } from "../../domain/models/ReportExport";
import type { ReportType } from "../../domain/models/ReportSavedView";
import styles from "../../styles/ReportPhase3.module.scss";

export type ReportPhase3LayoutMode = "mobile" | "tablet" | "desktop";

export interface IReportExportConfirmDialogProps {
  readonly isOpen: boolean;
  readonly isExporting: boolean;
  readonly format: ReportExportFormat;
  readonly rowCount: number;
  readonly reportType: ReportType;
  readonly viewportWidth?: number;
  onFormatChange?(format: ReportExportFormat): void;
  onConfirm(): void;
  onCancel(): void;
}

export const getReportPhase3LayoutMode = (viewportWidth: number): ReportPhase3LayoutMode => {
  if (viewportWidth <= 768) return "mobile";
  if (viewportWidth <= 1024) return "tablet";
  return "desktop";
};

const getWindowWidth = (): number => typeof window !== "undefined" && Number.isFinite(window.innerWidth)
  ? window.innerWidth
  : 1025;

export const useReportPhase3ViewportWidth = (override?: number): number => {
  const [windowWidth, setWindowWidth] = React.useState(getWindowWidth);
  React.useEffect(() => {
    if (override !== undefined || typeof window === "undefined") return undefined;
    const update = (): void => setWindowWidth(getWindowWidth());
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, [override]);
  return override === undefined ? windowWidth : override;
};

const formatRowCount = (rowCount: number): string => rowCount.toLocaleString("vi-VN");

const FORMAT_LABELS: Readonly<Record<ReportExportFormat, string>> = {
  xlsx: "Excel (.xlsx)",
  print: "PDF (In/Lưu PDF)",
};

export const REPORT_EXPORT_FORMAT_OPTIONS = [
  { value: "xlsx", label: "Excel (.xlsx)" },
  { value: "print", label: "PDF (In/Lưu PDF)" },
];

const REPORT_TYPE_LABELS: Readonly<Record<ReportType, string>> = {
  Dashboard: "Tổng quan",
  Workload: "Khối lượng công việc",
  Customer: "Khách hàng",
  SLA: "SLA",
  SlaRisk: "Nguy cơ vi phạm SLA",
};

export const ReportExportConfirmDialog: React.FC<IReportExportConfirmDialogProps> = ({
  isOpen,
  isExporting,
  format,
  rowCount,
  reportType,
  viewportWidth,
  onFormatChange,
  onConfirm,
  onCancel,
}) => {
  const layoutMode = getReportPhase3LayoutMode(useReportPhase3ViewportWidth(viewportWidth));
  const canAct = !isExporting;

  return (
    <Modal
      closeOnEscape={canAct}
      closeOnOverlayClick={canAct}
      isOpen={isOpen}
      minWidth="320px"
      onClose={() => { if (canAct) onCancel(); }}
      showCloseButton={canAct}
      size="small"
      title="Xác nhận xuất báo cáo"
      footer={
        <Stack
          className={styles.dialogActions}
          data-layout-mode={layoutMode}
          data-responsive-actions="export-confirm"
          horizontal={layoutMode !== "mobile"}
          tokens={{ childrenGap: 8 }}
          wrap={layoutMode === "tablet"}
        >
          <PrimaryButton
            autoFocus
            disabled={!canAct}
            onClick={onConfirm}
            text={isExporting ? "Đang xuất..." : format === "print" ? "Xem trước" : "Xuất"}
          />
          <DefaultButton disabled={!canAct} onClick={onCancel} text="Hủy" />
        </Stack>
      }
    >
      <p style={{ color: "#64748b", fontSize: "14px", margin: "0 0 12px 0" }}>
        Nội dung xuất chỉ bao gồm phạm vi dữ liệu hiện tại.
      </p>
      <p className={styles.confirmationSummary}>
        Báo cáo có {formatRowCount(rowCount)} dòng.
      </p>
      {onFormatChange && (
        <DropdownField
          className={styles.exportDropdown}
          disabled={isExporting}
          label="Định dạng xuất"
          onChange={(value) => {
            if (value === "xlsx" || value === "print") onFormatChange(value);
          }}
          options={REPORT_EXPORT_FORMAT_OPTIONS}
          value={format}
        />
      )}
      <dl className={styles.confirmationDetails}>
        {!onFormatChange && <div><dt>Định dạng</dt><dd>{FORMAT_LABELS[format]}</dd></div>}
        <div><dt>Loại báo cáo</dt><dd>{REPORT_TYPE_LABELS[reportType]}</dd></div>
      </dl>
    </Modal>
  );
};

export default ReportExportConfirmDialog;

