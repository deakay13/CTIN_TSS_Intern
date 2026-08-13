import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import { IconButton } from "@fluentui/react/lib/Button";
import { ContextualMenuItemType, DirectionalHint } from "@fluentui/react/lib/ContextualMenu";

import { useIsMobile } from "@core/hooks";
import { PageState } from "@core/ui/page/PageState";
import { PaginationControls } from "@core/ui/pagination";
import DataTable, { type Column } from "@core/ui/table/DataTable";

import type { ITicketQueueItem } from "../../viewmodels/useTicketListVM";
import type { TicketActionType } from "../TicketActionPanel/TicketActionPanel";
import { getTicketStatusAction, getTicketStatusActionLabel } from "../TicketActionPanel/TicketStatusAction";
import { getTicketStatusPresentation, type TicketStatusTone } from "../ticketStatusPresentation";
import styles from "./TicketQueue.module.scss";

export interface ITicketQueueProps {
  isLoading: boolean;
  error?: string;
  items: readonly ITicketQueueItem[];
  currentPage?: number;
  pageSize?: number;
  totalItems?: number;
  hasNextPage?: boolean;
  hasActiveSearch?: boolean;
  onOpenTicket(ticket: ITicketQueueItem): void;
  onActionTicket?(ticket: ITicketQueueItem, action?: TicketActionType): void;
  canRunStatusAction?: boolean;
  executingTicketId?: number;
  onRetry?(): void;
  onNextPage?(): void;
  onPreviousPage?(): void;
  onPageSizeChange?(pageSize: number): void;
}

type BadgeTone = TicketStatusTone;

const badgeClassByTone: Record<BadgeTone, string> = {
  success: styles.badgeSuccess,
  info: styles.badgeInfo,
  warning: styles.badgeWarning,
  danger: styles.badgeDanger,
  neutral: styles.badgeNeutral,
  primary: styles.badgePrimary,
  purple: styles.badgePurple,
  closed: styles.badgeClosed,
};

const getSlaTone = (
  slaState: string | undefined | null,
  relationState?: ITicketQueueItem["slaRelationState"],
  configurationError?: string,
): BadgeTone => {
  if (configurationError || relationState === "Invalid" || relationState === "Unavailable") return "danger";
  if (!slaState) return "neutral";
  const normalized = slaState.toLocaleLowerCase("vi");
  if (/(breach|quá hạn|vi phạm)/.test(normalized)) return "danger";
  if (/(risk|warning|sắp)/.test(normalized)) return "warning";
  return "success";
};

const Badge: React.FC<{ label: string; tone: BadgeTone; iconName: string }> = ({
  label,
  tone,
  iconName,
}) => (
  <span className={`${styles.badge} ${badgeClassByTone[tone]}`}>
    <Icon aria-hidden="true" iconName={iconName} />
    {label}
  </span>
);

const getSlaLabel = (
  slaState: string | undefined | null,
  relationState?: ITicketQueueItem["slaRelationState"],
  configurationError?: string,
): string => {
  if (relationState === "Missing") return "Chưa khởi tạo SLA";
  if (relationState === "Invalid" || configurationError) return "Lỗi liên kết SLA";
  if (relationState === "Unavailable") return "Không thể kiểm tra SLA";
  if (!slaState) return "Chưa khởi tạo SLA";
  switch (slaState) {
    case "Breached":
      return "Đã hết hạn";
    case "AtRisk":
      return "Sắp quá hạn";
    case "NotStarted":
      return "Chưa bắt đầu";
    case "OnTrack":
      return "An toàn";
    case "Met":
      return "Đạt SLA";
    default:
      return slaState;
  }
};

function getQueueStatusItems(
  ticket: ITicketQueueItem,
  onActionTicket: ITicketQueueProps["onActionTicket"],
  canRunStatusAction: boolean,
): readonly {
  key: string;
  text: string;
  iconProps: { iconName: string };
  onClick(): void;
}[] {
  const action = getTicketStatusAction(ticket, ticket.workflowCapabilities, canRunStatusAction);
  if (!action) return [];
  return [{
    key: "status",
    text: getTicketStatusActionLabel(action),
    iconProps: { iconName: "Sync" },
    onClick: () => onActionTicket?.(ticket, "status"),
  }];
}

export const TicketQueue: React.FC<ITicketQueueProps> = ({
  isLoading,
  error,
  items,
  currentPage = 1,
  pageSize = 10,
  totalItems,
  hasNextPage = false,
  hasActiveSearch = false,
  onOpenTicket,
  onActionTicket,
  canRunStatusAction = Boolean(onActionTicket),
  executingTicketId,
  onRetry = () => undefined,
  onNextPage = () => undefined,
  onPreviousPage = () => undefined,
  onPageSizeChange = () => undefined,
}) => {
  const isMobile = useIsMobile(768);

  const columns = React.useMemo<Column<ITicketQueueItem>[]>(
    () => [
      {
        id: "ticketNumber",
        title: "Mã phiếu",
        width: "150px",
        sortAccessor: (ticket) => ticket.ticketNumber,
        render: (ticket) => (
          <button
            aria-label={`Mở chi tiết ${ticket.ticketNumber}`}
            className={styles.ticketLink}
            onClick={(event) => {
              event.stopPropagation();
              onOpenTicket(ticket);
            }}
            type="button"
          >
            {ticket.ticketNumber}
          </button>
        ),
      },
      {
        id: "summary",
        title: "Tiêu đề yêu cầu hỗ trợ",
        width: "320px",
        wrapText: true,
        sortAccessor: (ticket) => ticket.summary,
        render: (ticket) => (
          <span className={styles.summary} data-ticket-summary={ticket.ticketNumber}>
            {ticket.summary}
          </span>
        ),
      },
      {
        id: "scope",
        title: "Khách hàng / Dự án",
        width: "180px",
        sortAccessor: (ticket) => ticket.customerSnapshot?.name || ticket.projectSnapshot?.name || "",
        render: (ticket) => {
          const customerName = ticket.customerSnapshot?.name || (ticket.customerId ? `KH #${ticket.customerId}` : "");
          const projectName = ticket.projectSnapshot?.name || (ticket.supportProjectId ? `Dự án #${ticket.supportProjectId}` : "");
          if (!customerName && !projectName) return <span className={styles.assigneeEmpty}>Chưa xác định</span>;
          return (
            <span className={styles.assignee}>
              {customerName ? <strong>{customerName}</strong> : null}
              {customerName && projectName ? " · " : ""}
              {projectName}
            </span>
          );
        },
      },
      {
        id: "assignee",
        title: "Người xử lý",
        width: "180px",
        sortAccessor: (ticket) => ticket.assigneeEmail || "",
        render: (ticket) => (
          ticket.assigneeEmail ? (
            <span className={styles.assignee}>{ticket.assigneeEmail}</span>
          ) : (
            <Badge label="Chưa phân công" tone="warning" iconName="Contact" />
          )
        ),
      },
      {
        id: "slaState",
        title: "SLA",
        width: "150px",
        sortAccessor: (ticket) => ticket.slaState || "",
        render: (ticket) => (
          <span title={ticket.slaRelationMessage || ticket.slaConfigurationError}>
            <Badge
              label={getSlaLabel(ticket.slaState, ticket.slaRelationState, ticket.slaConfigurationError)}
              tone={getSlaTone(ticket.slaState, ticket.slaRelationState, ticket.slaConfigurationError)}
              iconName="Clock"
            />
          </span>
        ),
      },
      {
        id: "status",
        title: "Trạng thái",
        width: "140px",
        sortAccessor: (ticket) => ticket.status || "",
        render: (ticket) => {
          const presentation = getTicketStatusPresentation(ticket.status);
          return <Badge label={presentation.label} tone={presentation.tone} iconName="CircleFill" />;
        },
      },
      {
        id: "actions",
        title: "Thao tác",
        width: "76px",
        align: "center",
        sticky: "right",
        render: (ticket) => (
          <IconButton
            ariaLabel={`Thao tác cho phiếu ${ticket.ticketNumber}`}
            disabled={executingTicketId === ticket.id}
            iconProps={{ iconName: "Edit" }}
            menuProps={{
              directionalHint: DirectionalHint.bottomRightEdge,
              items: [
                ...((ticket.status as string) === "PendingApproval" && ticket.workflowCapabilities?.canApprove
                  ? [{
                      key: "approve",
                      text: "Phê duyệt và đóng phiếu",
                      iconProps: { iconName: "Completed" },
                      onClick: () => onActionTicket?.(ticket, "approve"),
                    }]
                  : []),
                ...((ticket.status as string) === "PendingApproval" && ticket.workflowCapabilities?.canReject
                  ? [{
                      key: "reject",
                      text: "Từ chối phê duyệt",
                      iconProps: { iconName: "Blocked" },
                      onClick: () => onActionTicket?.(ticket, "reject"),
                    }]
                  : []),
                ...(((ticket.status as string) === "New" || (ticket.status as string) === "Triage") && ticket.workflowCapabilities?.canTriage
                  ? [{
                      key: "triage",
                      text: "Phân loại phiếu",
                      iconProps: { iconName: "Tag" },
                      onClick: () => onActionTicket?.(ticket, "triage"),
                    }]
                  : []),
                ...((ticket.status as string) === "Triage" && ticket.workflowCapabilities?.canAssign
                  ? [{
                      key: "assign",
                      text: "Phân bổ nhân sự",
                      iconProps: { iconName: "Contact" },
                      onClick: () => onActionTicket?.(ticket, "assign"),
                    }]
                  : []),
                ...getQueueStatusItems(ticket, onActionTicket, canRunStatusAction),
                ...((ticket.status as string) === "InProgress" && ticket.workflowCapabilities?.canResolve
                  ? [{
                      key: "resolve",
                      text: "Hoàn tất xử lý",
                      iconProps: { iconName: "Completed" },
                      onClick: () => onActionTicket?.(ticket, "resolve"),
                    }]
                  : []),
                ...((ticket.status as string) === "Resolved" && ticket.workflowCapabilities?.canClose
                  ? [{
                      key: "close",
                      text: "Đóng phiếu yêu cầu",
                      iconProps: { iconName: "Lock" },
                      onClick: () => onActionTicket?.(ticket, "close"),
                    }]
                  : []),
                {
                  key: "div1",
                  itemType: ContextualMenuItemType.Divider,
                },
                {
                  key: "detail",
                  text: "Xem chi tiết đầy đủ",
                  iconProps: { iconName: "NavigateExternalInline" },
                  onClick: () => onOpenTicket(ticket),
                },
              ],
            }}
            title="Thao tác nhanh"
          />
        ),
      },
    ],
    [canRunStatusAction, executingTicketId, onOpenTicket, onActionTicket],
);

  if (isLoading) {
    return <PageState kind="loading" message="Đang tải danh sách phiếu yêu cầu..." />;
  }

  if (error) {
    return <PageState action={{ label: "Thử lại", onClick: onRetry }} kind="error" message={error} />;
  }

  if (items.length === 0) {
    return (
      <PageState
        kind="empty"
        message={hasActiveSearch ? "Không tìm thấy phiếu phù hợp với điều kiện lọc." : "Hiện chưa có phiếu yêu cầu nào trong danh sách."}
      />
    );
  }

  if (!isMobile) {
    return (
      <div className={styles.queue}>
        <DataTable
          columns={columns}
          emptyDescription="Thử thay đổi hàng đợi hoặc điều kiện lọc."
          emptyTitle="Chưa có phiếu yêu cầu"
          items={[...items]}
          onRowClick={onOpenTicket}
        />
        <PaginationControls
          mode="cursor"
          canNext={hasNextPage}
          canPrevious={currentPage > 1}
          pageItemCount={items.length}
          currentPage={currentPage}
          onNext={onNextPage}
          onPrevious={onPreviousPage}
          onPageSizeChange={onPageSizeChange}
          pageSize={pageSize}
          pageSizeOptions={[10, 20, 50]}
          totalItems={totalItems ?? items.length}
          unit="phiếu"
        />
      </div>
    );
  }

  return (
    <div className={styles.queue}>
      <div className={styles.mobileCards}>
        {items.map((ticket) => (
          <button
            aria-label={`Mở chi tiết ${ticket.ticketNumber}`}
            className={styles.ticketCard}
            key={ticket.id}
            onClick={() => onOpenTicket(ticket)}
            type="button"
          >
            <span className={styles.cardHeader}>
              <strong>{ticket.ticketNumber}</strong>
              <Badge
                label={getTicketStatusPresentation(ticket.status).label}
                tone={getTicketStatusPresentation(ticket.status).tone}
                iconName="CircleFill"
              />
            </span>
            <span className={styles.summary}>{ticket.summary}</span>
            <span className={styles.cardMeta}>
              <span>{ticket.assigneeEmail || "Chưa gán chuyên viên"}</span>
              <span title={ticket.slaRelationMessage || ticket.slaConfigurationError}>
                <Badge
                  label={`SLA: ${getSlaLabel(ticket.slaState, ticket.slaRelationState, ticket.slaConfigurationError)}`}
                  tone={getSlaTone(ticket.slaState, ticket.slaRelationState, ticket.slaConfigurationError)}
                  iconName="Clock"
                />
              </span>
            </span>
          </button>
        ))}
      </div>
      <PaginationControls
        mode="cursor"
        canNext={hasNextPage}
        canPrevious={currentPage > 1}
        pageItemCount={items.length}
        currentPage={currentPage}
        onNext={onNextPage}
        onPrevious={onPreviousPage}
        onPageSizeChange={onPageSizeChange}
        pageSize={pageSize}
        pageSizeOptions={[10, 20, 50]}
        totalItems={totalItems ?? items.length}
        unit="phiếu"
      />
    </div>
  );
};
