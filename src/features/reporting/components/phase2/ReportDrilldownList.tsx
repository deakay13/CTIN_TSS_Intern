import {
  DefaultButton,
  Icon,
  MessageBar,
  MessageBarType,
  PrimaryButton,
  ProgressIndicator,
  Stack,
} from "@fluentui/react";
import * as React from "react";

import type { IReportDrilldownRow } from "../../domain/models/ReportDetailModels";
import type { ReportTicketStatus } from "../../domain/models/ReportFacts";
import type { IReportDrilldownState } from "../../viewmodels/useReportDrilldownVM";
import { REPORT_UNAVAILABLE_DISPLAY } from "./ReportUnavailableDisplay";
import { EmptyState } from "@core";
import { CompactPagination } from "../CompactPagination";
import DataTable, { type Column } from "@core/ui/table/DataTable";
import { formatSlaStateDisplay } from "@features/supportCore";
import styles from "../../styles/ReportPhase2.module.scss";
import ReportDataQualityNotice from "../ReportDataQualityNotice";

export type ReportPhase2LayoutMode = "mobile" | "tablet" | "desktop";

export interface IReportDrilldownListProps {
  readonly state: IReportDrilldownState;
  readonly layoutMode: ReportPhase2LayoutMode;
  readonly canPrevious?: boolean;
  readonly currentPage?: number;
  readonly pageSize?: number;
  readonly totalItems?: number;
  onPageSizeChange?(pageSize: number): void;
  onOpenTicket(ticketId: number): void;
  onNext(): void;
  onPrevious(): void;
  onRetry(): void;
}

const publicErrorMessage = (): string => "Không thể tải danh sách phiếu. Vui lòng thử lại.";

const renderStatus = (value: string | undefined): string => value || REPORT_UNAVAILABLE_DISPLAY;

const TICKET_STATUS_LABELS: Readonly<Record<ReportTicketStatus, string>> = {
  New: "Mới",
  Triage: "Phân loại",
  Assigned: "Đã phân công",
  "In Progress": "Đang xử lý",
  Waiting: "Đang chờ",
  Resolved: "Đã giải quyết",
  "Pending Approval": "Chờ phê duyệt",
  Closed: "Đã đóng",
  Cancelled: "Đã hủy",
  "Soft Deleted": "Đã xóa tạm",
};

const renderTicketStatus = (value: ReportTicketStatus): React.ReactNode => (
  <span className={styles.badge}>{TICKET_STATUS_LABELS[value]}</span>
);

const renderSlaStatus = (value: string | undefined): string => formatSlaStateDisplay(value) || renderStatus(value);

const renderSlaBadge = (value: string | undefined): React.ReactNode => {
  if (!value || value === "unavailable") {
    return REPORT_UNAVAILABLE_DISPLAY;
  }
  const text = renderSlaStatus(value);
  if (text === REPORT_UNAVAILABLE_DISPLAY) {
    return REPORT_UNAVAILABLE_DISPLAY;
  }
  return <span className={styles.badge}>{text}</span>;
};

const renderSeverity = (severityLevelName: string | undefined, severityCode: string): React.ReactNode => {
  const value = severityLevelName || severityCode || REPORT_UNAVAILABLE_DISPLAY;
  return value.toLowerCase() === "critical" ? (
    <span className={`${styles.badge} ${styles.badgeCritical}`} data-severity="critical">
      <Icon aria-hidden iconName="Warning" /> {value}
    </span>
  ) : <span>{value}</span>;
};

const DrilldownCard: React.FC<{
  readonly row: IReportDrilldownRow;
  readonly onOpenTicket: (ticketId: number) => void;
}> = ({ row, onOpenTicket }) => (
  <li className={styles.card} data-report-row="drilldown-card">
    <Stack horizontal horizontalAlign="space-between" verticalAlign="center" wrap>
      <strong className={styles.cardTitle}>{row.ticketCode}</strong>
      {renderSlaBadge(row.slaStatus)}
    </Stack>
    <dl className={styles.fieldGrid}>
      <div><dt>Trạng thái</dt><dd>{renderTicketStatus(row.status)}</dd></div>
      <div><dt>Phạm vi</dt><dd>{row.scopeResolutionState === "OutOfScope" ? "Ngoài phạm vi" : "Trong phạm vi"}</dd></div>
      <div><dt>Mức độ</dt><dd>{renderSeverity(row.severityLevelName, row.severityCode)}</dd></div>
      <div><dt>Số sê-ri</dt><dd>{row.serialNumber || REPORT_UNAVAILABLE_DISPLAY}</dd></div>
      <div><dt>Khách hàng</dt><dd>{row.customerCode || REPORT_UNAVAILABLE_DISPLAY}</dd></div>
      <div><dt>Dự án</dt><dd>{row.projectCode || REPORT_UNAVAILABLE_DISPLAY}</dd></div>
      <div><dt>Người xử lý</dt><dd>{row.assigneeEmail || "Chưa phân công"}</dd></div>
    </dl>
    <PrimaryButton
      aria-label={`Mở phiếu ${row.ticketCode}`}
      className={styles.actionButton}
      data-ticket-action={row.ticketId}
      iconProps={{ iconName: "OpenInNewWindow" }}
      onClick={() => onOpenTicket(row.ticketId)}
      text="Mở phiếu"
    />
  </li>
);

export const ReportDrilldownList: React.FC<IReportDrilldownListProps> = ({
  state,
  layoutMode,
  canPrevious = false,
  currentPage = 1,
  pageSize = layoutMode === "mobile" ? 5 : 10,
  totalItems,
  onPageSizeChange,
  onOpenTicket,
  onNext,
  onPrevious,
  onRetry,
}) => {
  const focusTargetRef = React.useRef<HTMLElement | null>(null);
  const focusIntentRef = React.useRef(false);
  const previousStateKindRef = React.useRef(state.kind);
  const setFocusTarget = (element: HTMLElement | null): void => {
    focusTargetRef.current = element;
  };

  React.useLayoutEffect(() => {
    if (previousStateKindRef.current === "closed" && state.kind === "loading") {
      focusIntentRef.current = true;
    }
    if (focusIntentRef.current && (state.kind === "ready" || state.kind === "empty" || state.kind === "error")) {
      focusTargetRef.current?.focus();
      focusIntentRef.current = false;
    }
    previousStateKindRef.current = state.kind;
  }, [state.kind]);

  const markTransition = (callback: () => void): void => {
    focusIntentRef.current = true;
    callback();
  };

  if (state.kind !== "ready") {
    if (state.kind === "closed") {
      return null;
    }
    if (state.kind === "loading") return <ProgressIndicator aria-label="Đang tải danh sách phiếu" label="Đang tải danh sách phiếu" />;
    if (state.kind === "empty") return (
      <div data-focus-target="drilldown-empty" ref={setFocusTarget} tabIndex={-1}>
        <EmptyState
          description="Không tìm thấy dữ liệu phiếu nào thỏa mãn chỉ số hoặc bộ lọc hiện tại."
          iconName="Table"
          title="Không có phiếu phù hợp"
        />
      </div>
    );
    return (
      <div>
        <MessageBar
          actions={
            <DefaultButton
              className={styles.retryButton}
              iconProps={{ iconName: "Refresh" }}
              onClick={() => markTransition(onRetry)}
              text="Thử lại danh sách"
            />
          }
          className={styles.errorMessageBar}
          isMultiline={false}
          messageBarType={MessageBarType.error}
          role="alert"
        >
          {publicErrorMessage()}
        </MessageBar>
      </div>
    );
  }

  const columns: Column<IReportDrilldownRow>[] = [
    { id: "ticketCode", title: "Mã phiếu", width: "150px", render: (row) => row.ticketCode, sortAccessor: (row) => row.ticketCode },
    { id: "status", title: "Trạng thái", width: "110px", render: (row) => renderTicketStatus(row.status), sortAccessor: (row) => row.status },
    { id: "scope", title: "Phạm vi", width: "120px", render: (row) => row.scopeResolutionState === "OutOfScope" ? "Ngoài phạm vi" : "Trong phạm vi", sortAccessor: (row) => row.scopeResolutionState || "Matched" },
    { id: "severity", title: "Mức độ", width: "140px", render: (row) => renderSeverity(row.severityLevelName, row.severityCode), sortAccessor: (row) => row.severityLevelName || row.severityCode },
    { id: "serial", title: "Số sê-ri", width: "150px", render: (row) => row.serialNumber || REPORT_UNAVAILABLE_DISPLAY, sortAccessor: (row) => row.serialNumber || "" },
    { id: "customer", title: "Khách hàng", width: "100px", render: (row) => row.customerCode || REPORT_UNAVAILABLE_DISPLAY, sortAccessor: (row) => row.customerCode || "" },
    { id: "project", title: "Dự án", width: "110px", render: (row) => row.projectCode || REPORT_UNAVAILABLE_DISPLAY, sortAccessor: (row) => row.projectCode || "" },
    { id: "assignee", title: "Người xử lý", width: "170px", render: (row) => row.assigneeEmail || "Chưa phân công", sortAccessor: (row) => row.assigneeEmail || "" },
    {
      id: "sla", title: "SLA", width: "140px",
      render: (row) => renderSlaBadge(row.slaStatus),
      sortAccessor: (row) => row.slaStatus,
    },
    {
      id: "action", title: "Thao tác", width: "120px", sticky: "right",
      render: (row) => (
        <PrimaryButton
          aria-label={`Mở phiếu ${row.ticketCode}`}
          className={styles.actionButton}
          data-ticket-action={row.ticketId}
          iconProps={{ iconName: "OpenInNewWindow" }}
          onClick={() => onOpenTicket(row.ticketId)}
          text="Mở phiếu"
        />
      ),
    },
  ];

  return (
    <div data-layout={layoutMode === "mobile" ? "phase2-mobile" : "phase2-desktop"}>
      <ReportDataQualityNotice compact dataQuality={state.page.dataQuality} />
      {layoutMode === "mobile" ? (
        <ul aria-label="Danh sách phiếu" className={styles.cardList} data-focus-target="drilldown-mobile" ref={setFocusTarget} tabIndex={-1}>{state.page.rows.map((row: IReportDrilldownRow) => (
          <DrilldownCard key={row.ticketId} onOpenTicket={onOpenTicket} row={row} />
        ))}</ul>
      ) : (
        <div
          aria-label="Danh sách phiếu, có thể cuộn ngang"
          className={styles.tableRegion}
          data-report-region="drilldown-table"
          ref={setFocusTarget}
          role="region"
          tabIndex={0}
        >
          <DataTable columns={columns} items={[...state.page.rows]} scrollMode="page" />
        </div>
      )}
      <CompactPagination
        canNext={Boolean(state.page.nextLink)}
        canPrevious={canPrevious}
        currentPage={currentPage}
        mode="cursor"
        onNext={() => { if (state.page.nextLink) markTransition(onNext); }}
        onPrevious={() => { if (canPrevious) markTransition(onPrevious); }}
        pageItemCount={state.page.rows.length}
        pageSize={pageSize}
        totalItems={totalItems ?? state.page.totalItems ?? ((currentPage - 1) * pageSize + state.page.rows.length)}
        onPageSizeChange={(nextPageSize) => onPageSizeChange?.(nextPageSize)}
        unit="phiếu"
      />
    </div>
  );
};

export default ReportDrilldownList;
