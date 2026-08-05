import {
  DefaultButton,
  DetailsList,
  Icon,
  type IColumn,
  MessageBar,
  MessageBarType,
  PrimaryButton,
  ProgressIndicator,
  SelectionMode,
  Stack,
} from "@fluentui/react";
import * as React from "react";

import type { IReportSlaRiskRow } from "../../domain/models/ReportDetailModels";
import ReportSlaRiskPresentationPolicy from "../../domain/policies/ReportSlaRiskPresentationPolicy";
import type { IReportSlaRiskState } from "../../viewmodels/useReportDrilldownVM";
import type { ReportPhase2LayoutMode } from "./ReportDrilldownList";
import { REPORT_UNAVAILABLE_DISPLAY } from "./ReportUnavailableDisplay";
import styles from "./ReportPhase2.module.scss";

export interface IReportSlaRiskWidgetProps {
  readonly state: IReportSlaRiskState;
  readonly layoutMode: ReportPhase2LayoutMode;
  onOpenTicket(ticketId: number): void;
  onRetry(): void;
}

const safeErrorMessage = (message?: string): string => message === "Không thể tải nguy cơ vi phạm SLA."
  ? message
  : "Không thể tải dữ liệu nguy cơ vi phạm SLA. Vui lòng thử lại.";

const formatSlaStatus = (status: IReportSlaRiskRow["slaStatus"]): string => status === "Breached"
  ? "Vi phạm SLA"
  : "Có nguy cơ vi phạm SLA";

const formatRemaining = (remainingMinutes: number | undefined): string =>
  remainingMinutes === undefined ? REPORT_UNAVAILABLE_DISPLAY : `${remainingMinutes.toLocaleString("vi-VN")} phút`;

const presentationPolicy = new ReportSlaRiskPresentationPolicy();

const formatAssignee = (row: IReportSlaRiskRow): string => presentationPolicy.isUnassigned(row)
  ? "Chưa phân công"
  : row.assigneeEmail!.trim();

export const formatSlaDeadline = (value: string | undefined): string => {
  if (!value) return REPORT_UNAVAILABLE_DISPLAY;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? REPORT_UNAVAILABLE_DISPLAY : new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(date);
};

const renderSeverity = (severityCode: string): React.ReactNode => severityCode === "Critical" ? (
  <span className={`${styles.badge} ${styles.badgeCritical}`} data-severity="critical">
    <Icon aria-hidden iconName="Warning" /> Nghiêm trọng
  </span>
) : <span>{severityCode}</span>;

const SlaRiskRow: React.FC<{ readonly row: IReportSlaRiskRow; readonly onOpenTicket: (ticketId: number) => void }> = ({ row, onOpenTicket }) => (
  <li className={styles.card} data-report-row="sla-risk-card">
    <Stack horizontal horizontalAlign="space-between" verticalAlign="center" wrap>
      <strong className={styles.cardTitle}>{row.ticketCode}</strong>
      <span className={`${styles.badge} ${row.slaStatus === "Breached" ? styles.badgeBreached : styles.badgeRisk}`}>{formatSlaStatus(row.slaStatus)}</span>
    </Stack>
    <dl className={styles.fieldGrid}>
      <div><dt>Mức độ</dt><dd>{renderSeverity(row.severityCode)}</dd></div>
      <div><dt>Dự án</dt><dd>{row.projectCode}</dd></div>
      <div><dt>Thời gian còn lại</dt><dd>{formatRemaining(row.remainingMinutes)}</dd></div>
      <div><dt>Hạn xử lý</dt><dd>{formatSlaDeadline(row.resolutionDueAt)}</dd></div>
      <div><dt>Người xử lý</dt><dd>{formatAssignee(row)}</dd></div>
      <div><dt>Gợi ý</dt><dd>{presentationPolicy.guidance(row)}</dd></div>
    </dl>
    <PrimaryButton aria-label={`Mở phiếu ${row.ticketCode}`} className={styles.actionButton} data-ticket-action={row.ticketId} onClick={() => onOpenTicket(row.ticketId)} text="Mở phiếu" />
  </li>
);

export const ReportSlaRiskWidget: React.FC<IReportSlaRiskWidgetProps> = ({ state, layoutMode, onOpenTicket, onRetry }) => {
  const focusTargetRef = React.useRef<HTMLElement | null>(null);
  const focusIntentRef = React.useRef(false);
  React.useEffect(() => {
    if (focusIntentRef.current && (state.kind === "ready" || state.kind === "empty" || state.kind === "error")) {
      focusTargetRef.current?.focus();
      focusIntentRef.current = false;
    }
  }, [state.kind]);

  const retryWithFocus = (): void => {
    focusIntentRef.current = true;
    onRetry();
  };

  if (state.kind !== "ready") {
    if (state.kind === "loading") return <ProgressIndicator aria-label="Đang tải nguy cơ vi phạm SLA" label="Đang tải nguy cơ vi phạm SLA" />;
    if (state.kind === "empty") return <div data-focus-target="sla-risk-empty" ref={focusTargetRef as React.RefObject<HTMLDivElement>} tabIndex={-1}>
      <MessageBar role="status">Không có phiếu có nguy cơ vi phạm SLA trong phạm vi đã áp dụng.</MessageBar>
    </div>;
    return (
      <div data-focus-target="sla-risk-error" ref={focusTargetRef as React.RefObject<HTMLDivElement>} tabIndex={-1}>
      <MessageBar actions={<DefaultButton onClick={retryWithFocus} text="Thử lại nguy cơ vi phạm SLA" />} messageBarType={MessageBarType.error} role="alert">
        {safeErrorMessage(state.message)}
      </MessageBar>
      </div>
    );
  }

  const summary = presentationPolicy.summarize(state.rows);
  const columns: IColumn[] = [
    { key: "ticket", name: "Mã phiếu", fieldName: "ticketCode", minWidth: 104, isResizable: true },
    {
      key: "sla", name: "Trạng thái SLA", minWidth: 110,
      onRender: (row: IReportSlaRiskRow) => <span className={`${styles.badge} ${row.slaStatus === "Breached" ? styles.badgeBreached : styles.badgeRisk}`}>{formatSlaStatus(row.slaStatus)}</span>,
    },
    { key: "severity", name: "Mức độ", minWidth: 85, onRender: (row: IReportSlaRiskRow) => renderSeverity(row.severityCode) },
    { key: "project", name: "Dự án", fieldName: "projectCode", minWidth: 90, isResizable: true },
    { key: "remaining", name: "Thời gian còn lại", minWidth: 125, onRender: (row: IReportSlaRiskRow) => formatRemaining(row.remainingMinutes) },
    { key: "deadline", name: "Hạn xử lý", minWidth: 135, onRender: (row: IReportSlaRiskRow) => formatSlaDeadline(row.resolutionDueAt) },
    { key: "assignee", name: "Người xử lý", minWidth: 150, onRender: (row: IReportSlaRiskRow) => formatAssignee(row) },
    { key: "guidance", name: "Gợi ý", minWidth: 205, onRender: (row: IReportSlaRiskRow) => presentationPolicy.guidance(row) },
    {
      key: "action", name: "Thao tác", minWidth: 110,
      onRender: (row: IReportSlaRiskRow) => <PrimaryButton aria-label={`Mở phiếu ${row.ticketCode}`} className={styles.actionButton} data-ticket-action={row.ticketId} onClick={() => onOpenTicket(row.ticketId)} text="Mở phiếu" />,
    },
  ];

  return (
    <div data-layout={layoutMode === "mobile" ? "phase2-mobile" : "phase2-desktop"}>
      <div aria-label="Tóm tắt nguy cơ vi phạm SLA" className={styles.slaRiskSummary} role="group">
        <div aria-label={`Đã vi phạm SLA: ${summary.breached}`} className={`${styles.slaRiskSummaryCard} ${styles.slaRiskSummaryBreached}`} data-sla-risk-summary="breached" data-summary-count={summary.breached}>
          <Icon aria-hidden iconName="Warning" />
          <span className={styles.slaRiskSummaryValue}>{summary.breached}</span>
          <span className={styles.slaRiskSummaryLabel}>Đã vi phạm SLA</span>
        </div>
        <div aria-label={`Có nguy cơ: ${summary.atRisk}`} className={`${styles.slaRiskSummaryCard} ${styles.slaRiskSummaryRisk}`} data-sla-risk-summary="at-risk" data-summary-count={summary.atRisk}>
          <Icon aria-hidden iconName="Warning" />
          <span className={styles.slaRiskSummaryValue}>{summary.atRisk}</span>
          <span className={styles.slaRiskSummaryLabel}>Có nguy cơ</span>
        </div>
        <div aria-label={`Nghiêm trọng: ${summary.critical}`} className={`${styles.slaRiskSummaryCard} ${styles.slaRiskSummaryCritical}`} data-sla-risk-summary="critical" data-summary-count={summary.critical}>
          <Icon aria-hidden iconName="Warning" />
          <span className={styles.slaRiskSummaryValue}>{summary.critical}</span>
          <span className={styles.slaRiskSummaryLabel}>Nghiêm trọng</span>
        </div>
        <div aria-label={`Chưa phân công: ${summary.unassigned}`} className={`${styles.slaRiskSummaryCard} ${styles.slaRiskSummaryUnassigned}`} data-sla-risk-summary="unassigned" data-summary-count={summary.unassigned}>
          <Icon aria-hidden iconName="Contact" />
          <span className={styles.slaRiskSummaryValue}>{summary.unassigned}</span>
          <span className={styles.slaRiskSummaryLabel}>Chưa phân công</span>
        </div>
      </div>
      {layoutMode === "mobile" ? (
        <ul aria-label="Danh sách phiếu có nguy cơ vi phạm SLA" className={styles.cardList} data-focus-target="sla-risk-mobile" ref={focusTargetRef as React.RefObject<HTMLUListElement>} tabIndex={-1}>
          {state.rows.map((row) => <SlaRiskRow key={row.ticketId} onOpenTicket={onOpenTicket} row={row} />)}
        </ul>
      ) : (
        <div
          aria-label="Danh sách phiếu có nguy cơ vi phạm SLA, có thể cuộn ngang"
          className={styles.tableRegion}
          data-report-region="sla-risk-table"
          ref={focusTargetRef as React.RefObject<HTMLDivElement>}
          role="region"
          tabIndex={0}
        >
          <DetailsList columns={columns} items={[...state.rows]} selectionMode={SelectionMode.none} />
        </div>
      )}
    </div>
  );
};

export default ReportSlaRiskWidget;
