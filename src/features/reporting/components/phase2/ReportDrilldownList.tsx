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
import { PaginationControls } from "@core/ui/pagination";
import DataTable, { type Column } from "@core/ui/table/DataTable";
import styles from "./ReportPhase2.module.scss";

export type ReportPhase2LayoutMode = "mobile" | "tablet" | "desktop";

export interface IReportDrilldownListProps {
  readonly state: IReportDrilldownState;
  readonly layoutMode: ReportPhase2LayoutMode;
  readonly canPrevious?: boolean;
  readonly currentPage?: number;
  readonly focusRequestVersion?: number;
  readonly pageSize?: number;
  readonly totalItems?: number;
  onPageSizeChange?(pageSize: number): void;
  onOpenTicket(ticketId: number): void;
  onNext(): void;
  onPrevious(): void;
  onRetry(): void;
  onClose(): void;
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

const renderTicketStatus = (value: ReportTicketStatus): string => TICKET_STATUS_LABELS[value];

const renderSlaStatus = (value: string | undefined): string => {
  if (value === "Breached") return "Vi phạm SLA";
  if (value === "At Risk") return "Có nguy cơ vi phạm SLA";
  if (value === "Met") return "Đạt SLA";
  if (value === "Not Configured") return "Chưa cấu hình";
  return renderStatus(value);
};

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

const renderSeverity = (severityCode: string): React.ReactNode => severityCode === "Critical" ? (
  <span className={`${styles.badge} ${styles.badgeCritical}`} data-severity="critical">
    <Icon aria-hidden iconName="Warning" /> Nghiêm trọng
  </span>
) : <span>{severityCode}</span>;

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
      <div><dt>Mức độ</dt><dd>{renderSeverity(row.severityCode)}</dd></div>
      <div><dt>Khách hàng</dt><dd>{row.customerCode}</dd></div>
      <div><dt>Dự án</dt><dd>{row.projectCode}</dd></div>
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
  focusRequestVersion = 0,
  pageSize = 10,
  totalItems,
  onPageSizeChange,
  onOpenTicket,
  onNext,
  onPrevious,
  onRetry,
  onClose,
}) => {
  const focusTargetRef = React.useRef<HTMLElement | null>(null);
  const focusIntentRef = React.useRef(false);
  const previousFocusRequestRef = React.useRef(focusRequestVersion);
  React.useEffect(() => {
    if (previousFocusRequestRef.current !== focusRequestVersion) {
      previousFocusRequestRef.current = focusRequestVersion;
      focusIntentRef.current = true;
    }
  }, [focusRequestVersion]);
  React.useEffect(() => {
    if (focusIntentRef.current && (state.kind === "ready" || state.kind === "empty" || state.kind === "error")) {
      focusTargetRef.current?.focus();
      focusIntentRef.current = false;
    }
  }, [state.kind]);

  const requestFocus = (action: () => void): void => {
    focusIntentRef.current = true;
    action();
  };

  if (state.kind !== "ready") {
    if (state.kind === "closed") {
      return (
        <EmptyState
          description="Nhấp vào bất kỳ con số chỉ số hoặc ô bảng biểu nào phía trên để xem danh sách chi tiết các phiếu."
          iconName="Touch"
          title="Chọn một chỉ số để xem danh sách phiếu"
        />
      );
    }
    if (state.kind === "loading") return <ProgressIndicator aria-label="Đang tải danh sách phiếu" label="Đang tải danh sách phiếu" />;
    if (state.kind === "empty") return (
      <div data-focus-target="drilldown-empty" ref={focusTargetRef as React.RefObject<HTMLDivElement>} tabIndex={-1}>
        <EmptyState
          description="Không tìm thấy dữ liệu phiếu nào thỏa mãn chỉ số hoặc bộ lọc hiện tại."
          iconName="Table"
          title="Không có phiếu phù hợp"
        />
      </div>
    );
    return <div data-focus-target="drilldown-error" ref={focusTargetRef as React.RefObject<HTMLDivElement>} tabIndex={-1}>
      <MessageBar actions={<DefaultButton onClick={() => requestFocus(onRetry)} text="Thử lại danh sách" />} messageBarType={MessageBarType.error} role="alert">
        {publicErrorMessage()}
      </MessageBar>
    </div>;
  }

  const columns: Column<IReportDrilldownRow>[] = [
    { id: "ticketCode", title: "Mã phiếu", width: "150px", render: (row) => row.ticketCode, sortAccessor: (row) => row.ticketCode },
    { id: "status", title: "Trạng thái", width: "110px", render: (row) => renderTicketStatus(row.status), sortAccessor: (row) => row.status },
    { id: "severity", title: "Mức độ", width: "140px", render: (row) => renderSeverity(row.severityCode), sortAccessor: (row) => row.severityCode },
    { id: "customer", title: "Khách hàng", width: "100px", render: (row) => row.customerCode, sortAccessor: (row) => row.customerCode },
    { id: "project", title: "Dự án", width: "110px", render: (row) => row.projectCode, sortAccessor: (row) => row.projectCode },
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
      {layoutMode === "mobile" ? (
        <ul aria-label="Danh sách phiếu" className={styles.cardList} data-focus-target="drilldown-mobile" ref={focusTargetRef as React.RefObject<HTMLUListElement>} tabIndex={-1}>{state.page.rows.map((row: IReportDrilldownRow) => (
          <DrilldownCard key={row.ticketId} onOpenTicket={onOpenTicket} row={row} />
        ))}</ul>
      ) : (
        <div
          aria-label="Danh sách phiếu, có thể cuộn ngang"
          className={styles.tableRegion}
          data-report-region="drilldown-table"
          ref={focusTargetRef as React.RefObject<HTMLDivElement>}
          role="region"
          tabIndex={0}
        >
          <DataTable columns={columns} items={[...state.page.rows]} scrollMode="page" />
        </div>
      )}
      <PaginationControls
        canNext={Boolean(state.page.nextLink)}
        canPrevious={canPrevious}
        currentPage={currentPage}
        mode="cursor"
        onNext={() => requestFocus(onNext)}
        onPrevious={() => { if (canPrevious) requestFocus(onPrevious); }}
        pageItemCount={state.page.rows.length}
        pageSize={pageSize}
        totalItems={totalItems ?? state.page.totalItems ?? ((currentPage - 1) * pageSize + state.page.rows.length)}
        onPageSizeChange={(nextPageSize) => onPageSizeChange?.(nextPageSize)}
        unit="phiếu"
      />
      <Stack className={styles.actions} horizontal={layoutMode !== "mobile"} tokens={{ childrenGap: 8 }} wrap>
        <DefaultButton onClick={onClose} text="Đóng danh sách" />
      </Stack>
    </div>
  );
};

export default ReportDrilldownList;
