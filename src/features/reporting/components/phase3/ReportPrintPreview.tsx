import { DefaultButton, type IButton, PrimaryButton, Stack } from "@fluentui/react";
import * as React from "react";

import Modal from "@core/ui/Modal/Modal";

import type { IReportPrintPayload } from "../../domain/models/ReportExport";
import type { IReportFilterOptionSnapshot } from "../../domain/models/ReportFilterOptions";
import type { ReportType } from "../../domain/models/ReportSavedView";
import styles from "../../styles/ReportPhase3.module.scss";
import ReportDataQualityNotice from "../ReportDataQualityNotice";

export interface IReportPrintPreviewProps {
  readonly payload: IReportPrintPayload;
  readonly options: IReportFilterOptionSnapshot;
  onClose(): void;
}

interface IReportPrintFilter {
  readonly label: string;
  readonly value: string;
}

const REPORT_TYPE_LABELS: Readonly<Record<ReportType, string>> = {
  Dashboard: "Tổng quan",
  Workload: "Khối lượng công việc",
  Customer: "Khách hàng",
  SLA: "SLA",
  SlaRisk: "Nguy cơ vi phạm SLA",
};

const filterLabel = (
  label: string,
  keys: readonly string[],
  options: readonly { readonly key: string; readonly label: string }[],
): IReportPrintFilter | undefined => {
  if (keys.length === 0) return undefined;
  const labelsByKey = new Map(options.map((option) => [option.key, option.label]));
  return {
    label,
    value: keys.map((key) => labelsByKey.get(key) || key).join(", "),
  };
};

export const getReportPrintFilters = (
  payload: IReportPrintPayload,
  options: IReportFilterOptionSnapshot,
): readonly IReportPrintFilter[] => {
  const { filter } = payload.query;
  return [
    filterLabel("Khu vực", filter.regionKeys, options.regions),
    filterLabel("Khách hàng", filter.customerCodes, options.customers),
    filterLabel("Dự án", filter.projectCodes, options.projects),
    filterLabel("Nhóm hỗ trợ", filter.teamKeys, options.teams),
    filterLabel("Người xử lý", filter.assigneeEmails, options.assignees),
    filterLabel("Loại phiếu", filter.ticketTypeKeys, options.ticketTypes),
    filterLabel("Mức độ", filter.severityKeys, options.severities),
    filterLabel("Trạng thái", filter.statusKeys, options.statuses),
    filterLabel("Trạng thái SLA", filter.slaStatusKeys, options.slaStatuses),
  ].filter((item): item is IReportPrintFilter => item !== undefined);
};

const displayCell = (value: string | number | boolean | null): string => {
  if (value === null) return "";
  if (typeof value === "boolean") return value ? "Có" : "Không";
  if (typeof value === "number") return value.toLocaleString("vi-VN");
  return value;
};

const displayDateTime = (value: string): string => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
};

const printOrientation = (reportType: ReportType): "portrait" | "landscape" =>
  reportType === "Dashboard" ? "portrait" : "landscape";

export const ReportPrintPreview: React.FC<IReportPrintPreviewProps> = ({ payload, options, onClose }) => {
  const printButtonRef = React.useRef<IButton | null>(null);
  const previousFocusRef = React.useRef<HTMLElement | null>(null);
  const [printError, setPrintError] = React.useState<string>();
  const filters = React.useMemo(() => getReportPrintFilters(payload, options), [options, payload]);
  const orientation = printOrientation(payload.reportType);

  const cleanupPrintFlag = React.useCallback((): void => {
    document.body.removeAttribute("data-report-print-active");
  }, []);

  const close = React.useCallback((): void => {
    cleanupPrintFlag();
    onClose();
  }, [cleanupPrintFlag, onClose]);

  React.useEffect(() => {
    if (typeof document === "undefined") return undefined;
    previousFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    printButtonRef.current?.focus();
    return () => {
      cleanupPrintFlag();
      previousFocusRef.current?.focus();
    };
  }, [cleanupPrintFlag]);

  React.useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const onAfterPrint = (): void => close();
    window.addEventListener("afterprint", onAfterPrint);
    return () => window.removeEventListener("afterprint", onAfterPrint);
  }, [close]);

  const print = React.useCallback((): void => {
    if (typeof window.print !== "function") {
      setPrintError("Trình duyệt không hỗ trợ in hoặc lưu PDF.");
      return;
    }
    setPrintError(undefined);
    document.body.setAttribute("data-report-print-active", "true");
    try {
      window.print();
    } catch (_error) {
      cleanupPrintFlag();
      setPrintError("Không thể mở hộp thoại in. Vui lòng thử lại.");
    }
  }, [cleanupPrintFlag]);

  const footerContent = (
    <Stack horizontal horizontalAlign="space-between" verticalAlign="center" style={{ width: "100%" }}>
      {printError ? <p className={styles.printPreviewError} role="alert">{printError}</p> : <div />}
      <Stack horizontal tokens={{ childrenGap: 8 }}>
        <PrimaryButton componentRef={printButtonRef} onClick={print} text="In hoặc lưu PDF" iconProps={{ iconName: "Print" }} />
        <DefaultButton onClick={close} text="Đóng" />
      </Stack>
    </Stack>
  );

  return (
    <>
      <style>{`@page { size: A4 ${orientation}; margin: 12mm; }`}</style>
      <Modal
        isOpen={true}
        onClose={close}
        title={`Báo cáo ${REPORT_TYPE_LABELS[payload.reportType]}`}
        headerIcon="ReportDocument"
        size="xlarge"
        footer={footerContent}
        className={styles.printModalContent}
      >
        <article className={styles.printDocument}>
          <header className={styles.printHeaderCard}>
            <dl className={styles.printMetadata}>
              <div><dt>Kỳ báo cáo</dt><dd>{displayDateTime(payload.query.dateRange.fromInclusive)} đến {displayDateTime(payload.query.dateRange.toExclusive)}</dd></div>
              <div><dt>Thời điểm tạo</dt><dd>{displayDateTime(payload.generatedAtIso)}</dd></div>
              <div><dt>Số dòng</dt><dd>{payload.rowCount.toLocaleString("vi-VN")}</dd></div>
            </dl>
          </header>
          <ReportDataQualityNotice dataQuality={payload.dataset.dataQuality} />
          <section aria-label="Bộ lọc đã áp dụng" className={styles.printFiltersCard}>
            <h2>Bộ lọc đã áp dụng</h2>
            {filters.length === 0 ? <p className={styles.printEmptyFilter}>Không có bộ lọc bổ sung.</p> : (
              <dl className={styles.printFilters}>
                {filters.map((filter) => <div className={styles.filterBadge} key={filter.label}><dt>{filter.label}:</dt><dd>{filter.value}</dd></div>)}
              </dl>
            )}
          </section>
          {payload.dataset.rows.length === 0 ? (
            <p className={styles.printEmptyState}>Không có dữ liệu phù hợp với bộ lọc hiện tại.</p>
          ) : (
            <div className={styles.printTableCard}>
              <div className={styles.printTableWrap}>
                <table className={styles.printTable}>
                  <thead><tr>{payload.dataset.columns.map((column) => <th key={column.key} scope="col">{column.label}</th>)}</tr></thead>
                  <tbody>
                    {payload.dataset.rows.map((row, index) => (
                      <tr key={index}>
                        {payload.dataset.columns.map((column) => (
                          <td data-label={column.label} key={column.key}>{displayCell(row[column.key])}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </article>
      </Modal>
    </>
  );
};

export default ReportPrintPreview;
