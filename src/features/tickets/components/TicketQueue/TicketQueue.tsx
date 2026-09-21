import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import { IconButton } from "@fluentui/react/lib/Button";
import { ContextualMenuItemType, DirectionalHint } from "@fluentui/react/lib/ContextualMenu";

import { useIsMobile } from "@core/hooks";
import { getInitials } from "@core/helper/dataHelper";
import { PageState } from "@core/ui/page/PageState";
import { PaginationControls } from "@core/ui/pagination";
import DataTable, { type Column } from "@core/ui/table/DataTable";
import { formatRegionDisplay, formatSlaStateDisplay } from "@features/supportCore";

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

const SlaBadge: React.FC<{ label: string; tone: BadgeTone }> = ({ label, tone }) => {
  if (tone === "success") {
    return <span className={styles.slaNormal}>{label}</span>;
  }
  if (tone === "neutral") {
    return <span className={styles.slaNeutral}>{label}</span>;
  }
  return <Badge label={label} tone={tone} iconName={tone === "warning" ? "Warning" : "ErrorBadge"} />;
};

const getSlaLabel = (
  slaState: string | undefined | null,
  relationState?: ITicketQueueItem["slaRelationState"],
  configurationError?: string,
): string => {
  if (relationState === "Missing") return "Chưa khởi tạo SLA";
  if (relationState === "Invalid" || configurationError) return "Lỗi liên kết SLA";
  if (relationState === "Unavailable") return "Không thể kiểm tra SLA";
  if (!slaState) return "Chưa khởi tạo SLA";
  return formatSlaStateDisplay(slaState);
};

const ASSIGNEE_AVATAR_PALETTE = [
  { bg: "#e0f2fe", text: "#0369a1", border: "#bae6fd" }, // Sky
  { bg: "#f3e8ff", text: "#7e22ce", border: "#e9d5ff" }, // Purple
  { bg: "#ecfdf5", text: "#047857", border: "#a7f3d0" }, // Emerald
  { bg: "#fef3c7", text: "#b45309", border: "#fde68a" }, // Amber
  { bg: "#ffe4e6", text: "#be123c", border: "#fecdd3" }, // Rose
  { bg: "#e0e7ff", text: "#4338ca", border: "#c7d2fe" }, // Indigo
  { bg: "#ccfbf1", text: "#0f766e", border: "#99f6e4" }, // Teal
  { bg: "#ffedd5", text: "#c2410c", border: "#fed7aa" }, // Orange
] as const;

function getAssigneeAvatarColor(name: string): typeof ASSIGNEE_AVATAR_PALETTE[number] {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  const index = Math.abs(hash) % ASSIGNEE_AVATAR_PALETTE.length;
  return ASSIGNEE_AVATAR_PALETTE[index];
}

interface IAssigneeAvatarProps {
  name: string;
  email?: string;
  size?: number;
}

const AssigneeAvatar: React.FC<IAssigneeAvatarProps> = ({
  name,
  email,
  size = 24,
}) => {
  const [hasPhoto, setHasPhoto] = React.useState<boolean>(false);

  const photoUrl = React.useMemo(() => {
    if (email && email.includes("@")) {
      return `/_layouts/15/userphoto.aspx?size=M&accountname=${encodeURIComponent(email.trim())}`;
    }
    return undefined;
  }, [email]);

  React.useEffect(() => {
    setHasPhoto(false);
  }, [photoUrl]);

  const avatarColor = getAssigneeAvatarColor(name);
  const fallback = (
    <span
      className={styles.assigneeAvatar}
      style={{
        width: `${size}px`,
        height: `${size}px`,
        backgroundColor: avatarColor.bg,
        color: avatarColor.text,
        borderColor: avatarColor.border,
      }}
    >
      {getInitials(name)}
    </span>
  );

  if (!photoUrl) {
    return fallback;
  }

  return (
    <span
      className={styles.assigneeAvatarWrapper}
      style={{ width: `${size}px`, height: `${size}px` }}
    >
      {!hasPhoto && fallback}
      <img
        src={photoUrl}
        alt={name}
        className={styles.assigneePhoto}
        style={{
          width: `${size}px`,
          height: `${size}px`,
          display: hasPhoto ? "block" : "none",
        }}
        onLoad={(e) => {
          const img = e.currentTarget;
          // SharePoint userphoto.aspx returns a 1x1 transparent GIF when the user has no photo
          if (img.naturalWidth > 1 && img.naturalHeight > 1) {
            setHasPhoto(true);
          } else {
            setHasPhoto(false);
          }
        }}
        onError={() => setHasPhoto(false)}
      />
    </span>
  );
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
            text: (ticket.status as string) === "New" ? "Phân loại phiếu" : "Điều chỉnh phân loại",
            iconProps: { iconName: "Tag" },
            onClick: () => onActionTicket?.(ticket, "triage"),
          }]
        : []),
      ...(((ticket.status as string) === "Triage" || (ticket.status as string) === "InProgress") && ticket.workflowCapabilities?.canAssign
        ? [{
            key: "assign",
            text: ticket.assigneeEmail ? "Cập nhật phân bổ" : "Phân công và thực hiện",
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
        id: "region",
        title: "Khu vực",
        width: "120px",
        sortAccessor: (ticket) => ticket.region || "",
        render: (ticket) => (
          <span className={styles.scopeText}>
            {ticket.region ? formatRegionDisplay(ticket.region) : "—"}
          </span>
        ),
      },
      {
        id: "assignee",
        title: "Người xử lý",
        width: "200px",
        sortAccessor: (ticket) => ticket.assigneeName || ticket.assigneeEmail || "",
        render: (ticket) => {
          const displayName = ticket.assigneeName || ticket.assigneeEmail;
          if (!displayName) {
            return (
              <div className={styles.assigneeContainer} title="Chưa phân công">
                <span className={styles.unassignedAvatar}>
                  <Icon iconName="Contact" />
                </span>
                <span className={styles.unassignedName}>Chưa phân công</span>
              </div>
            );
          }
          return (
            <div
              className={styles.assigneeContainer}
              title={ticket.assigneeEmail ? `${displayName} (${ticket.assigneeEmail})` : displayName}
            >
              <AssigneeAvatar
                name={displayName}
                email={ticket.assigneeEmail}
                size={24}
              />
              <span className={styles.assigneeName}>{displayName}</span>
            </div>
          );
        },
      },
      {
        id: "slaState",
        title: "SLA",
        width: "150px",
        sortAccessor: (ticket) => ticket.slaState || "",
        render: (ticket) => (
          <span title={ticket.slaRelationMessage || ticket.slaConfigurationError}>
            <SlaBadge
              label={getSlaLabel(ticket.slaState, ticket.slaRelationState, ticket.slaConfigurationError)}
              tone={getSlaTone(ticket.slaState, ticket.slaRelationState, ticket.slaConfigurationError)}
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
              onClick={() => onOpenTicket(ticket)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  onOpenTicket(ticket);
                }
              }}
              role="button"
              tabIndex={0}
            >
              <div className={styles.cardHeader}>
                <span className={styles.ticketCodeTag}>
                  {ticket.ticketNumber}
                </span>
                <Badge
                  label={presentation.label}
                  tone={presentation.tone}
                  iconName="CircleFill"
                />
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
                  {ticket.region && <span className={styles.scopeDivider}> • </span>}
                  {ticket.region && <span className={styles.scopeProject}>{formatRegionDisplay(ticket.region)}</span>}
                </div>
              )}
              <div className={styles.cardMeta}>
                <span className={styles.assignee}>
                  {ticket.assigneeName || ticket.assigneeEmail ? (
                    <span
                      className={styles.assigneeContainer}
                      title={ticket.assigneeEmail ? `${ticket.assigneeName || ticket.assigneeEmail} (${ticket.assigneeEmail})` : (ticket.assigneeName || ticket.assigneeEmail)}
                    >
                      <AssigneeAvatar
                        name={ticket.assigneeName || ticket.assigneeEmail || ""}
                        email={ticket.assigneeEmail}
                        size={24}
                      />
                      <span className={styles.assigneeName}>
                        {ticket.assigneeName || ticket.assigneeEmail}
                      </span>
                    </span>
                  ) : (
                    <span className={styles.assigneeContainer} title="Chưa phân công">
                      <span className={styles.unassignedAvatar}>
                        <Icon iconName="Contact" />
                      </span>
                      <span className={styles.unassignedName}>Chưa phân công</span>
                    </span>
                  )}
                </span>
                <span title={ticket.slaRelationMessage || ticket.slaConfigurationError}>
                  <SlaBadge
                    label={`SLA: ${getSlaLabel(ticket.slaState, ticket.slaRelationState, ticket.slaConfigurationError)}`}
                    tone={getSlaTone(ticket.slaState, ticket.slaRelationState, ticket.slaConfigurationError)}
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
