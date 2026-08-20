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
import styles from "../../styles/TicketQueue.module.scss";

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
  const isCompact = useIsMobile(1024);

  const getTicketActionItems = React.useCallback(
    (ticket: ITicketQueueItem) => [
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
    [canRunStatusAction, onActionTicket, onOpenTicket],
  );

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
        width: "360px",
        sortAccessor: (ticket) => ticket.summary,
        render: (ticket) => (
          <span className={styles.summary} data-ticket-summary={ticket.ticketNumber} title={ticket.summary}>
            {ticket.summary}
          </span>
        ),
      },
      {
        id: "customer",
        title: "Khách hàng",
        width: "165px",
        sortAccessor: (ticket) => ticket.customerSnapshot?.name || "",
        render: (ticket) => <span className={styles.scopeText} title={ticket.customerSnapshot?.name}>
          {ticket.customerSnapshot?.name || (ticket.customerId ? `KH #${ticket.customerId}` : "Chưa xác định")}
        </span>,
      },
      {
        id: "project",
        title: "Dự án",
        width: "165px",
        sortAccessor: (ticket) => ticket.projectSnapshot?.name || "",
        render: (ticket) => <span className={styles.scopeText} title={ticket.projectSnapshot?.name}>
          {ticket.projectSnapshot?.name || ticket.projectSnapshot?.code || "Chưa xác định"}
        </span>,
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
            className={styles.overflowActionButton}
            disabled={executingTicketId === ticket.id}
            iconProps={{ iconName: "MoreVertical" }}
            menuProps={{
              directionalHint: DirectionalHint.bottomRightEdge,
              items: getTicketActionItems(ticket),
            }}
            title="Thao tác nhanh"
          />
        ),
      },
    ],
    [executingTicketId, getTicketActionItems, onOpenTicket],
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

  if (!isCompact) {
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
          className={styles.paginationShell}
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
        {items.map((ticket) => {
          const presentation = getTicketStatusPresentation(ticket.status);
          const scopeCustomer = ticket.customerSnapshot?.name || (ticket.customerId ? `KH #${ticket.customerId}` : "");
          const scopeProject = ticket.projectSnapshot?.name || ticket.projectSnapshot?.code || "";
          const hasScope = Boolean(scopeCustomer || scopeProject);

          return (
            <article
              aria-label={`Phiếu ${ticket.ticketNumber}: ${ticket.summary}`}
              className={styles.ticketCard}
              key={ticket.id}
            >
              <div className={styles.cardHeader}>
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
                <div className={styles.cardHeaderActions}>
                  <Badge
                    label={presentation.label}
                    tone={presentation.tone}
                    iconName="CircleFill"
                  />
                  <div className={styles.cardActionWrapper}>
                    <IconButton
                      ariaLabel={`Thao tác cho phiếu ${ticket.ticketNumber}`}
                      className={styles.overflowActionButton}
                      disabled={executingTicketId === ticket.id}
                      iconProps={{ iconName: "MoreVertical" }}
                      menuProps={{
                        directionalHint: DirectionalHint.bottomRightEdge,
                        items: getTicketActionItems(ticket),
                      }}
                      title="Thao tác nhanh"
                    />
                  </div>
                </div>
              </div>
              <span
                className={styles.summary}
                data-ticket-summary={ticket.ticketNumber}
                title={ticket.summary}
              >
                {ticket.summary}
              </span>
              {hasScope && (
                <div className={styles.cardScope}>
                  {scopeCustomer && <span className={styles.scopeCustomer}>{scopeCustomer}</span>}
                  {scopeCustomer && scopeProject && <span className={styles.scopeDivider}> • </span>}
                  {scopeProject && <span className={styles.scopeProject}>{scopeProject}</span>}
                </div>
              )}
              <div className={styles.cardMeta}>
                <span className={styles.assignee}>
                  {ticket.assigneeEmail ? (
                    ticket.assigneeEmail
                  ) : (
                    <span className={styles.assigneeEmpty}>Chưa phân công</span>
                  )}
                </span>
                <span title={ticket.slaRelationMessage || ticket.slaConfigurationError}>
                  <Badge
                    label={`SLA: ${getSlaLabel(ticket.slaState, ticket.slaRelationState, ticket.slaConfigurationError)}`}
                    tone={getSlaTone(ticket.slaState, ticket.slaRelationState, ticket.slaConfigurationError)}
                    iconName="Clock"
                  />
                </span>
              </div>
            </article>
          );
        })}
      </div>
      <PaginationControls
        className={styles.paginationShell}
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
