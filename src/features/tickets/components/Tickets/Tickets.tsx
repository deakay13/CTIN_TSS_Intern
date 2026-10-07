import * as React from "react";

import { ActionButton } from "@core/ui/buttons";
import { DropdownField } from "@core/ui/fields";
import { PageLayout } from "@core/ui/page/PageLayout";
import { PageState } from "@core/ui/page/PageState";
import { SidePanel } from "@core/ui/SidePanel";
import { SearchBox } from "@core/ui/SearchBox";
import { InlineAlert } from "@core/ui/InlineAlert";

import type {
  ITicketQueueCounts,
  ITicketQueueItem,
  TicketQueueKind,
} from "../../viewmodels/useTicketListVM";
import type { TktStatus } from "../../contracts/ITicketContracts";
import type { ITicketListServerFilters } from "../../viewmodels/useTicketListVM";
import { TicketQueue, type TicketQueueActionAvailability } from "../TicketQueue/TicketQueue";
import { TicketActionPanel, type ITicketActionPanelProps, type TicketActionType } from "../TicketActionPanel/TicketActionPanel";
import { getTicketStatusAction } from "../TicketActionPanel/TicketStatusAction";
import { toTicketUserMessage } from "../../viewmodels/ticketUserMessage";
import { TicketMetrics } from "./TicketMetrics";
import { TicketQueueTabs, type ITicketQueueCountsHeader } from "./TicketQueueTabs";
import { TicketFilterChips, type ITicketFilterChipItem } from "./TicketFilterChips";
import styles from "../../styles/Tickets.module.scss";
import { USER_SEARCH_DEBOUNCE_MS } from "@core/config/AppConfig";
import { useDebounce, useIsMobile } from "@core/hooks";
import { formatRegionDisplay, formatTicketTypeDisplay } from "@features/supportCore";

export interface ITicketsProps {
  queue: TicketQueueKind;
  isLoading: boolean;
  error?: string;
  items: readonly ITicketQueueItem[];
  counts?: ITicketQueueCounts;
  isCountLoading?: boolean;
  countError?: string;
  dataQualityIssueCount?: number;
  canCreateTicket?: boolean;
  lastRefreshedAt?: Date;
  actionPanelProps?: Omit<ITicketActionPanelProps, "isOpen" | "onClose" | "ticket" | "onNavigateToDetail">;
  renderActionExtension?(ticket: ITicketQueueItem): React.ReactNode;
  onQueueChange(queue: TicketQueueKind): void;
  onOpenTicket(ticket: ITicketQueueItem): void;
  onCreateTicket(): void;
  onRetry?(): void;
  onSearchChange?(value: string): void;
  onServerFiltersChange?(filters: ITicketListServerFilters): void;
  currentPage?: number;
  pageSize?: number;
  hasNextPage?: boolean;
  onNextPage?(): void;
  onPreviousPage?(): void;
  onPageSizeChange?(pageSize: number): void;
  loadTicketForAction?(ticketId: number): Promise<ITicketQueueItem | undefined>;
  isMoreFiltersOpen?: boolean;
  onMoreFiltersOpen?(): void;
  onMoreFiltersClose?(): void;
}

interface IActiveTicketActionState {
  ticket: ITicketQueueItem;
  action?: TicketActionType;
  isActionContextLoading: boolean;
  actionContextError?: string;
}

const includesAny = (value: string | undefined | null, candidates: readonly string[]): boolean => {
  if (!value) return false;
  const normalized = value.toLocaleLowerCase("vi");
  return candidates.some((candidate) => normalized.includes(candidate));
};

const toStartOfDay = (value: string): Date | undefined => value ? new Date(`${value}T00:00:00`) : undefined;
const toEndOfDay = (value: string): Date | undefined => value ? new Date(`${value}T23:59:59.999`) : undefined;

export const Tickets: React.FC<ITicketsProps> = ({
  queue,
  isLoading,
  error,
  items,
  counts,
  isCountLoading = false,
  countError,
  dataQualityIssueCount,
  canCreateTicket = true,
  lastRefreshedAt,
  actionPanelProps,
  renderActionExtension,
  onQueueChange,
  onOpenTicket,
  onCreateTicket,
  onRetry = () => undefined,
  onSearchChange,
  onServerFiltersChange,
  currentPage = 1,
  pageSize = 10,
  hasNextPage = false,
  onNextPage = () => undefined,
  onPreviousPage = () => undefined,
  onPageSizeChange = () => undefined,
  loadTicketForAction,
  isMoreFiltersOpen: controlledMoreFiltersOpen,
  onMoreFiltersOpen,
  onMoreFiltersClose,
}) => {
  const isMobile = useIsMobile();
  const isTabletOrMobile = useIsMobile(1024);
  const [searchTerm, setSearchTerm] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("all");
  const [slaFilter, setSlaFilter] = React.useState("all");
  const [priorityFilter, setPriorityFilter] = React.useState("all");
  const [ticketTypeFilter, setTicketTypeFilter] = React.useState("all");
  const [regionFilter, setRegionFilter] = React.useState("all");
  const [assigneeFilter, setAssigneeFilter] = React.useState("");
  const [requesterFilter, setRequesterFilter] = React.useState("");
  const [createdFromFilter, setCreatedFromFilter] = React.useState("");
  const [createdToFilter, setCreatedToFilter] = React.useState("");
  const [internalMoreFiltersOpen, setInternalMoreFiltersOpen] = React.useState(false);
  const skipNextDebouncedSearchRef = React.useRef<string | undefined>(searchTerm);
  const isMoreFiltersOpen = controlledMoreFiltersOpen ?? internalMoreFiltersOpen;
  const openMoreFilters = React.useCallback(() => {
    if (onMoreFiltersOpen) onMoreFiltersOpen();
    else setInternalMoreFiltersOpen(true);
  }, [onMoreFiltersOpen]);
  const closeMoreFilters = React.useCallback(() => {
    if (onMoreFiltersClose) onMoreFiltersClose();
    else setInternalMoreFiltersOpen(false);
  }, [onMoreFiltersClose]);
  const [activeActionState, setActiveActionState] = React.useState<IActiveTicketActionState | undefined>();
  const [executingTicketId, setExecutingTicketId] = React.useState<number | undefined>();
  const [quickActionError, setQuickActionError] = React.useState<string | undefined>();
  const quickStatusInFlightRef = React.useRef(new Set<number>());
  const actionContextRequestRef = React.useRef(0);
  const [hasLoadedOnce, setHasLoadedOnce] = React.useState(false);

  React.useEffect(() => {
    if (!isLoading && !isCountLoading) {
      setHasLoadedOnce(true);
    }
  }, [isLoading, isCountLoading]);

  const isInitialLoading = !hasLoadedOnce && (isLoading || isCountLoading) && (!items || items.length === 0);
  const isInitialError = !hasLoadedOnce && !isInitialLoading && !!error && (!items || items.length === 0);

  React.useEffect(() => {
    setActiveActionState((current) => {
      if (!current) return current;
      const refreshedTicket = items.find((item) => item.id === current.ticket.id);
      if (!refreshedTicket || refreshedTicket === current.ticket) return current;
      return { ...current, ticket: refreshedTicket };
    });
  }, [items]);

  const toServerStatus = React.useCallback((filter: string): TktStatus | readonly TktStatus[] | undefined => {
    switch (filter) {
      case "new": return ["New", "Triage"];
      case "in_progress": return ["Assigned", "InProgress", "Waiting"];
      case "pending": return "PendingApproval";
      case "resolved": return ["Resolved", "Closed"];
      case "cancelled": return "Cancelled";
      default: return undefined;
    }
  }, []);

  const publishServerFilters = React.useCallback((overrides?: {
    search?: string;
    status?: string;
    priority?: string;
    ticketType?: string;
    region?: string;
    assignee?: string;
    requester?: string;
    createdFrom?: string;
    createdTo?: string;
    sla?: string;
  }): void => {
    const nextSearch = overrides?.search ?? searchTerm;
    const nextStatus = overrides?.status ?? statusFilter;
    const nextPriority = overrides?.priority ?? priorityFilter;
    const nextTicketType = overrides?.ticketType ?? ticketTypeFilter;
    const nextRegion = overrides?.region ?? regionFilter;
    const nextAssignee = overrides?.assignee ?? assigneeFilter;
    const nextRequester = overrides?.requester ?? requesterFilter;
    const nextCreatedFrom = overrides?.createdFrom ?? createdFromFilter;
    const nextCreatedTo = overrides?.createdTo ?? createdToFilter;
    const nextSla = overrides?.sla ?? slaFilter;
    if (overrides?.search === undefined) {
      skipNextDebouncedSearchRef.current = searchTerm;
    }
    onServerFiltersChange?.({
      search: nextSearch.trim() || undefined,
      status: toServerStatus(nextStatus),
      priority: nextPriority === "all" ? undefined : nextPriority,
      ticketType: nextTicketType === "all" ? undefined : nextTicketType,
      region: nextRegion === "all" ? undefined : nextRegion,
      assigneeId: nextAssignee.trim() || undefined,
      requesterEmail: nextRequester.trim() || undefined,
      createdFrom: toStartOfDay(nextCreatedFrom),
      createdTo: toEndOfDay(nextCreatedTo),
      slaState: nextSla === "all" ? undefined : nextSla === "at_risk" ? "AtRisk" : nextSla === "breached" ? "Breached" : "OnTrack",
    });
  }, [assigneeFilter, createdFromFilter, createdToFilter, onServerFiltersChange, priorityFilter, regionFilter, requesterFilter, searchTerm, slaFilter, statusFilter, ticketTypeFilter, toServerStatus]);

  const debouncedSearchTerm = useDebounce(searchTerm, USER_SEARCH_DEBOUNCE_MS);
  const publishServerFiltersRef = React.useRef(publishServerFilters);

  React.useEffect(() => {
    publishServerFiltersRef.current = publishServerFilters;
  }, [publishServerFilters]);

  React.useEffect(() => {
    if (skipNextDebouncedSearchRef.current === debouncedSearchTerm) {
      skipNextDebouncedSearchRef.current = undefined;
      return;
    }
    skipNextDebouncedSearchRef.current = undefined;
    publishServerFiltersRef.current({ search: debouncedSearchTerm });
  }, [debouncedSearchTerm]);

  const metrics = React.useMemo(() => {
    if (counts) {
      return {
        total: counts.total,
        newItems: counts.newItems,
        inProgress: counts.inProgress,
        atRisk: counts.atRisk,
        breached: counts.breached,
      };
    }
    return {
      total: items.length,
      newItems: items.filter((ticket) => includesAny(ticket.status, ["new", "open", "mới"])).length,
      inProgress: items.filter((ticket) => includesAny(ticket.status, ["progress", "assign", "xử lý"])).length,
      atRisk: items.filter((ticket) => ticket.slaState === "AtRisk").length,
      breached: items.filter((ticket) => ticket.slaState === "Breached").length,
    };
  }, [counts, items]);

  const queueCounts = React.useMemo<ITicketQueueCountsHeader>(() => {
    if (counts) {
      return {
        myTickets: counts.myTickets,
        teamQueue: counts.teamQueue,
        slaRisk: counts.slaRisk,
        pendingApproval: counts.pendingApproval,
        all: counts.all,
        processing: counts.newItems + counts.inProgress,
        waiting: counts.waiting + counts.pendingApproval,
        resolved: counts.resolved,
        cancelled: counts.cancelled,
        closed: counts.closed,
      };
    }
    return {
      myTickets: items.filter((t) => includesAny(t.status, ["new", "open"])).length,
      teamQueue: items.filter((t) => t.status !== "Closed" && t.status !== "Cancelled").length,
      slaRisk: items.filter((t) => t.slaState === "AtRisk" || t.slaState === "Breached").length,
      pendingApproval: items.filter((t) => (t.status as string) === "PendingApproval").length,
      all: items.length,
      processing: items.filter((t) => ["New", "Triage", "Assigned", "InProgress"].includes(t.status as string)).length,
      waiting: items.filter((t) => ["Waiting", "PendingApproval"].includes(t.status as string)).length,
      resolved: items.filter((t) => t.status === "Resolved").length,
      cancelled: items.filter((t) => t.status === "Cancelled").length,
      closed: items.filter((t) => t.status === "Closed").length,
    };
  }, [counts, items]);

  const visibleItems = items;

  const queueActionAvailability = React.useMemo<TicketQueueActionAvailability>(() => ({
    triage: Boolean(actionPanelProps?.onTriage || actionPanelProps?.onSubmitTriage),
    assign: Boolean(actionPanelProps?.onAssign || actionPanelProps?.onSubmitAssignment),
    status: Boolean(actionPanelProps?.onChangeStatus || actionPanelProps?.onStatusChange),
    waitApproval: Boolean(actionPanelProps?.onApproveWaiting || actionPanelProps?.onRejectWaiting),
    resolve: Boolean(actionPanelProps?.onResolve),
    resolutionContent: Boolean(actionPanelProps?.onUpdateResolutionContent),
    correctScope: Boolean(actionPanelProps?.onCorrectScope),
    editMetadata: Boolean(actionPanelProps?.onUpdateMetadata),
    close: Boolean(actionPanelProps?.onCloseTicket),
    approve: Boolean(actionPanelProps?.onApprove),
    reject: Boolean(actionPanelProps?.onReject),
    reopen: Boolean(actionPanelProps?.onReopen),
    cancel: Boolean(actionPanelProps?.onCancel),
    escalate: Boolean(actionPanelProps?.onEscalate),
    worklog: Boolean(actionPanelProps?.onWorklog),
    milestone: Boolean(actionPanelProps?.onMilestone),
  }), [actionPanelProps]);
  const activeQueueTabId = queue === "all"
    ? "all-tickets-tab"
    : `${queue.replace(/_/g, "-")}-tab`;

  const statusOptions = React.useMemo(
    () => [
      { value: "all", label: "Tất cả trạng thái" },
      { value: "new", label: "Mới tạo / Chưa nhận" },
      { value: "in_progress", label: "Đang xử lý" },
      { value: "pending", label: "Chờ phê duyệt" },
      { value: "resolved", label: "Đã giải quyết / Đóng" },
      { value: "cancelled", label: "Đã hủy" },
    ],
    [],
  );

  const slaOptions = React.useMemo(
    () => [
      { value: "all", label: "Tất cả SLA" },
      { value: "on_track", label: "Đang đúng hạn" },
      { value: "at_risk", label: "Có nguy cơ quá hạn" },
      { value: "breached", label: "Đã quá hạn" },
    ],
    [],
  );

  const priorityOptions = React.useMemo(() => {
    const values = new Set(items.map((ticket) => ticket.priority).filter((value): value is string => Boolean(value)));
    if (priorityFilter !== "all") values.add(priorityFilter);
    return [{ value: "all", label: "Tất cả mức ưu tiên" }, ...Array.from(values).sort().map((value) => ({ value, label: value }))];
  }, [items, priorityFilter]);

  const ticketTypeOptions = React.useMemo(() => {
    const values = new Set(items.map((ticket) => ticket.ticketType).filter((value): value is string => Boolean(value)));
    if (ticketTypeFilter !== "all") values.add(ticketTypeFilter);
    return [{ value: "all", label: "Tất cả loại phiếu" }, ...Array.from(values).sort().map((value) => ({
      value,
      label: formatTicketTypeDisplay(value) || value,
    }))];
  }, [items, ticketTypeFilter]);

  const regionOptions = React.useMemo(() => [
    { value: "all", label: "Tất cả khu vực" },
    { value: "Miền Bắc", label: "Miền Bắc" },
    { value: "Miền Trung", label: "Miền Trung" },
    { value: "Miền Nam", label: "Miền Nam" },
  ], []);

  const chips = React.useMemo<ITicketFilterChipItem[]>(() => {
    const list: ITicketFilterChipItem[] = [];
    if (searchTerm.trim()) {
      list.push({ id: "search", label: `Từ khóa: "${searchTerm}"`, onRemove: () => { skipNextDebouncedSearchRef.current = ""; setSearchTerm(""); publishServerFilters({ search: "" }); } });
    }
    if (statusFilter !== "all") {
      const opt = statusOptions.find((o) => o.value === statusFilter);
      list.push({ id: "status", label: `Trạng thái: ${opt?.label || statusFilter}`, onRemove: () => { setStatusFilter("all"); publishServerFilters({ status: "all" }); } });
    }
    if (slaFilter !== "all") {
      const opt = slaOptions.find((o) => o.value === slaFilter);
      list.push({ id: "sla", label: `SLA: ${opt?.label || slaFilter}`, onRemove: () => { setSlaFilter("all"); publishServerFilters({ sla: "all" }); } });
    }
    if (priorityFilter !== "all") {
      list.push({ id: "priority", label: `Ưu tiên: ${priorityFilter}`, onRemove: () => { setPriorityFilter("all"); publishServerFilters({ priority: "all" }); } });
    }
    if (ticketTypeFilter !== "all") {
      list.push({ id: "ticketType", label: `Loại phiếu: ${formatTicketTypeDisplay(ticketTypeFilter) || ticketTypeFilter}`, onRemove: () => { setTicketTypeFilter("all"); publishServerFilters({ ticketType: "all" }); } });
    }
    if (regionFilter !== "all") {
      list.push({ id: "region", label: `Khu vực: ${formatRegionDisplay(regionFilter)}`, onRemove: () => { setRegionFilter("all"); publishServerFilters({ region: "all" }); } });
    }
    if (assigneeFilter.trim()) {
      list.push({ id: "assignee", label: `Người xử lý: ${assigneeFilter}`, onRemove: () => { setAssigneeFilter(""); publishServerFilters({ assignee: "" }); } });
    }
    if (requesterFilter.trim()) {
      list.push({ id: "requester", label: `Người yêu cầu: ${requesterFilter}`, onRemove: () => { setRequesterFilter(""); publishServerFilters({ requester: "" }); } });
    }
    if (createdFromFilter) {
      list.push({ id: "createdFrom", label: `Tạo từ: ${createdFromFilter}`, onRemove: () => { setCreatedFromFilter(""); publishServerFilters({ createdFrom: "" }); } });
    }
    if (createdToFilter) {
      list.push({ id: "createdTo", label: `Tạo đến: ${createdToFilter}`, onRemove: () => { setCreatedToFilter(""); publishServerFilters({ createdTo: "" }); } });
    }
    return list;
  }, [assigneeFilter, createdFromFilter, createdToFilter, priorityFilter, publishServerFilters, regionFilter, requesterFilter, searchTerm, slaFilter, slaOptions, statusFilter, statusOptions, ticketTypeFilter]);

  const clearAllFilters = () => {
    skipNextDebouncedSearchRef.current = "";
    setSearchTerm("");
    setStatusFilter("all");
    setSlaFilter("all");
    setPriorityFilter("all");
    setTicketTypeFilter("all");
    setRegionFilter("all");
    setAssigneeFilter("");
    setRequesterFilter("");
    setCreatedFromFilter("");
    setCreatedToFilter("");
    onServerFiltersChange?.({});
  };

  const loadActionContext = React.useCallback((ticketId: number): void => {
    if (!loadTicketForAction) return;
    const requestId = actionContextRequestRef.current + 1;
    actionContextRequestRef.current = requestId;
    setActiveActionState((current) => current && current.ticket.id === ticketId
      ? { ...current, isActionContextLoading: true, actionContextError: undefined }
      : current);
    void loadTicketForAction(ticketId).then((loadedTicket) => {
      if (actionContextRequestRef.current !== requestId) return;
      setActiveActionState((current) => {
        if (!current || current.ticket.id !== ticketId) return current;
        if (!loadedTicket) {
          return {
            ...current,
            isActionContextLoading: false,
            actionContextError: "Không thể tải dữ liệu mới nhất của phiếu yêu cầu.",
          };
        }
        return {
          ...current,
          ticket: loadedTicket,
          isActionContextLoading: false,
          actionContextError: undefined,
        };
      });
    }).catch((error: unknown) => {
      if (actionContextRequestRef.current !== requestId) return;
      setActiveActionState((current) => current && current.ticket.id === ticketId
        ? {
          ...current,
          isActionContextLoading: false,
          actionContextError: toTicketUserMessage(error, "Không thể tải dữ liệu mới nhất của phiếu yêu cầu."),
        }
        : current);
    });
  }, [loadTicketForAction]);

  const openActionImmediately = React.useCallback((ticket: ITicketQueueItem, action?: TicketActionType): void => {
    actionContextRequestRef.current += 1;
    setActiveActionState({
      ticket,
      action,
      isActionContextLoading: Boolean(loadTicketForAction),
    });
    setExecutingTicketId(undefined);
    if (loadTicketForAction) loadActionContext(ticket.id);
  }, [loadActionContext, loadTicketForAction]);

  const retryActionContext = React.useCallback((): void => {
    if (activeActionState && loadTicketForAction) loadActionContext(activeActionState.ticket.id);
  }, [activeActionState, loadActionContext, loadTicketForAction]);

  const closeActionPanel = React.useCallback((): void => {
    actionContextRequestRef.current += 1;
    setActiveActionState(undefined);
  }, []);

  const handleTicketAction = async (ticket: ITicketQueueItem, action?: TicketActionType): Promise<void> => {
    setExecutingTicketId(ticket.id);
    setQuickActionError(undefined);

    const statusActionFromQueue = action === "status"
      ? getTicketStatusAction(ticket, ticket.workflowCapabilities, Boolean(actionPanelProps?.onChangeStatus || actionPanelProps?.onStatusChange))
      : undefined;
    const shouldOpenPanelImmediately = action !== "status"
      || (statusActionFromQueue !== "start" && statusActionFromQueue !== "resume");
    if (shouldOpenPanelImmediately) {
      openActionImmediately(ticket, action);
      return;
    }

    let actionableTicket = ticket;
    try {
      actionableTicket = await loadTicketForAction?.(ticket.id) || ticket;
    } catch (error) {
      setQuickActionError(toTicketUserMessage(error, "Không thể tải đầy đủ dữ liệu phiếu yêu cầu."));
      setExecutingTicketId(undefined);
      return;
    }
    const statusAction = action === "status"
      ? getTicketStatusAction(actionableTicket, actionableTicket.workflowCapabilities, Boolean(actionPanelProps?.onChangeStatus || actionPanelProps?.onStatusChange))
      : undefined;
    if (statusAction !== "start" && statusAction !== "resume") {
      setActiveActionState({ ticket: actionableTicket, action, isActionContextLoading: false });
      setExecutingTicketId(undefined);
      return;
    }

    const changeStatus = actionPanelProps?.onStatusChange || actionPanelProps?.onChangeStatus;
    if (!changeStatus || quickStatusInFlightRef.current.has(ticket.id)) return;
    quickStatusInFlightRef.current.add(ticket.id);
    setExecutingTicketId(ticket.id);
    setQuickActionError(undefined);
    try {
      await changeStatus(actionableTicket.id, "InProgress", undefined, undefined, actionableTicket.version);
    } catch (error) {
      setQuickActionError(toTicketUserMessage(error, "Không thể cập nhật trạng thái phiếu yêu cầu."));
    } finally {
      quickStatusInFlightRef.current.delete(ticket.id);
      setExecutingTicketId((current) => current === ticket.id ? undefined : current);
    }
  };

  const handleMetricSelect = (metric: "all" | "new" | "in_progress" | "at_risk" | "breached") => {
    switch (metric) {
      case "all":
        onQueueChange("all");
        break;
      case "new":
        onQueueChange("in_progress");
        setStatusFilter("new");
        publishServerFilters({ status: "new" });
        break;
      case "in_progress":
        onQueueChange("in_progress");
        setStatusFilter("in_progress");
        publishServerFilters({ status: "in_progress" });
        break;
      case "at_risk":
        onQueueChange("all");
        setSlaFilter("at_risk");
        publishServerFilters({ sla: "at_risk" });
        break;
      case "breached":
        onQueueChange("all");
        setSlaFilter("breached");
        publishServerFilters({ sla: "breached" });
        break;
    }
  };

  const dateRangeError = createdFromFilter && createdToFilter && createdFromFilter > createdToFilter
    ? "Ngày bắt đầu không được sau ngày kết thúc."
    : undefined;

  return (
    <div className={styles.ticketsContainer}>
      <PageLayout
        title="Phiếu hỗ trợ kỹ thuật"
        description="Theo dõi và xử lý các phiếu hỗ trợ kỹ thuật theo phạm vi được cấp."
        actions={!isMobile && (
          <div className={styles.headerActions}>
            <div className={styles.headerActionButtons}>
              <ActionButton
                aria-label="Tải lại danh sách"
                iconName="Refresh"
                label="Làm mới"
                onClick={onRetry}
                variant="ghost"
                loading={isLoading}
                disabled={isLoading}
              />
              {canCreateTicket && (
                <ActionButton
                  aria-label="Tạo phiếu"
                  iconName="Add"
                  label="Tạo phiếu"
                  onClick={onCreateTicket}
                  size="medium"
                  variant="full"
                />
              )}
            </div>
          </div>
        )}
      >
        {isInitialLoading ? (
          <PageState kind="loading" message="Đang tải dữ liệu phiếu hỗ trợ kỹ thuật..." />
        ) : isInitialError ? (
          <PageState
            kind="error"
            message={error || "Không thể tải dữ liệu phiếu hỗ trợ kỹ thuật."}
            action={onRetry ? { label: "Thử lại", onClick: onRetry } : undefined}
          />
        ) : (
          <>
            <TicketMetrics metrics={metrics} onSelectMetric={handleMetricSelect} />
      {isCountLoading && <div className={styles.lastRefreshed} aria-live="polite">Đang cập nhật số liệu tổng hợp...</div>}
      {countError && (
        <div>
          <InlineAlert type="warning" message={countError} />
          <ActionButton iconName="Refresh" label="Thử lại số liệu" onClick={onRetry} variant="ghost" />
        </div>
      )}

      <section className={styles.content} aria-label="Danh sách phiếu hỗ trợ kỹ thuật">
        <TicketQueueTabs queue={queue} counts={queueCounts} onQueueChange={onQueueChange} />

        <div className={styles.toolbar}>
          <div className={styles.filterField}>
            <SearchBox
              value={searchTerm}
              onChange={(value) => {
                setSearchTerm(value);
                onSearchChange?.(value);
              }}
              placeholder="Mã phiếu, tiêu đề, người yêu cầu, dự án, serial..."
            />
          </div>
          <div className={styles.quickFilterControls} role="group" aria-label="Bộ lọc nhanh">
            <DropdownField
              label="Mức ưu tiên"
              placeholder="Tất cả mức ưu tiên"
              value={priorityFilter}
              options={priorityOptions}
              onChange={(value) => {
                setPriorityFilter(value);
                publishServerFilters({ priority: value });
              }}
            />
            <DropdownField
              label="Trạng thái"
              placeholder="Tất cả trạng thái"
              value={statusFilter}
              options={statusOptions}
              onChange={(value) => {
                setStatusFilter(value);
                publishServerFilters({ status: value });
              }}
            />
            {!isMobile && (
              <ActionButton
                aria-label="Mở bộ lọc thêm"
                className={styles.quickFilterButton}
                iconName="Filter"
                label="Bộ lọc nâng cao"
                onClick={openMoreFilters}
                variant="ghost"
              />
            )}
          </div>
        </div>

        <TicketFilterChips chips={chips} onClearAll={clearAllFilters} />

        {(quickActionError || Boolean(dataQualityIssueCount)) && (
          <div className={styles.alertWrapper}>
            {quickActionError && (
              <InlineAlert
                className={styles.tableAlert}
                type="error"
                message={quickActionError}
              />
            )}
            {Boolean(dataQualityIssueCount) && (
              <InlineAlert
                className={styles.tableAlert}
                type="warning"
                message={`Đã bỏ qua ${dataQualityIssueCount} phiếu có dữ liệu SharePoint không hợp lệ. Các phiếu hợp lệ vẫn được hiển thị.`}
              />
            )}
          </div>
        )}

        <div aria-labelledby={activeQueueTabId} id="ticket-queue-panel" role="tabpanel">
          <TicketQueue
            availableActions={queueActionAvailability}
            canRunStatusAction={Boolean(actionPanelProps?.onChangeStatus || actionPanelProps?.onStatusChange)}
            error={error}
            hasActiveSearch={chips.length > 0}
            isLoading={isLoading}
            items={visibleItems}
            currentPage={currentPage}
            pageSize={pageSize}
            hasNextPage={hasNextPage}
            totalItems={queue === "my_tickets"
              ? queueCounts.myTickets
              : queue === "in_progress"
                ? queueCounts.processing
                : queue === "resolved"
                  ? queueCounts.resolved
                  : queue === "waiting"
                    ? queueCounts.waiting
                    : queue === "cancelled"
                      ? queueCounts.cancelled
                      : queue === "closed"
                        ? queueCounts.closed
                        : queue === "active"
                          ? queueCounts.teamQueue
                          : queue === "sla_risk"
                            ? queueCounts.slaRisk
                            : queue === "pending_approval"
                              ? queueCounts.pendingApproval
                              : queueCounts.all}
            executingTicketId={executingTicketId}
            onOpenTicket={onOpenTicket}
            onActionTicket={(ticket, action) => void handleTicketAction(ticket, action)}
            renderActionExtension={renderActionExtension}
            onRetry={onRetry}
            onNextPage={onNextPage}
            onPreviousPage={onPreviousPage}
            onPageSizeChange={onPageSizeChange}
          />
        </div>
      </section>
    </>
  )}

      <TicketActionPanel
        isOpen={Boolean(activeActionState)}
        onClose={closeActionPanel}
        ticket={activeActionState?.ticket ?? null}
        initialAction={activeActionState?.action}
        onNavigateToDetail={(ticketId: number | string) => {
          const target = activeActionState?.ticket;
          closeActionPanel();
          if (target) onOpenTicket(target);
        }}
        {...actionPanelProps}
        isActionContextLoading={Boolean(activeActionState?.isActionContextLoading)}
        actionContextError={activeActionState?.actionContextError}
        onRetryActionContext={activeActionState && loadTicketForAction ? retryActionContext : undefined}
      />

      <SidePanel
        allowFullscreen={true}
        headerIcon="Filter"
        isOpen={isMoreFiltersOpen}
        onClose={closeMoreFilters}
        title="Bộ lọc nâng cao"
        width={isTabletOrMobile ? "medium" : "wide"}
      >
        <div className={styles.filterPanel}>
          <DropdownField
            label="Tình trạng SLA"
            options={slaOptions}
            value={slaFilter}
            onChange={(value) => { setSlaFilter(value); publishServerFilters({ sla: value }); }}
          />
          <DropdownField
            label="Trạng thái xử lý"
            options={statusOptions}
            value={statusFilter}
            onChange={setStatusFilter}
          />
          <DropdownField
            label="Mức ưu tiên"
            options={priorityOptions}
            value={priorityFilter}
            onChange={setPriorityFilter}
          />
          <DropdownField
            label="Loại phiếu yêu cầu"
            options={ticketTypeOptions}
            value={ticketTypeFilter}
            onChange={setTicketTypeFilter}
          />
          <DropdownField
            label="Khu vực"
            options={regionOptions}
            value={regionFilter}
            onChange={setRegionFilter}
          />
          <label className={styles.filterField}>
            <span className={styles.filterLabel}>Email người xử lý</span>
            <input className={styles.filterInput} onChange={(event) => setAssigneeFilter(event.target.value)} placeholder="Ví dụ: engineer@ctin.vn" type="email" value={assigneeFilter} />
          </label>
          <label className={styles.filterField}>
            <span className={styles.filterLabel}>Email người yêu cầu</span>
            <input className={styles.filterInput} onChange={(event) => setRequesterFilter(event.target.value)} placeholder="Ví dụ: requester@ctin.vn" type="email" value={requesterFilter} />
          </label>
          <div className={styles.filterDateGrid}>
            <label className={styles.filterField}>
              <span className={styles.filterLabel}>Ngày tạo từ</span>
              <input className={styles.filterInput} onChange={(event) => setCreatedFromFilter(event.target.value)} type="date" value={createdFromFilter} />
            </label>
            <label className={styles.filterField}>
              <span className={styles.filterLabel}>Ngày tạo đến</span>
              <input className={styles.filterInput} onChange={(event) => setCreatedToFilter(event.target.value)} type="date" value={createdToFilter} />
            </label>
          </div>
          {dateRangeError && <div className={styles.filterError} role="alert">{dateRangeError}</div>}
          <div className={styles.filterActions}>
            <ActionButton iconName="ClearFilter" label="Xóa bộ lọc" onClick={clearAllFilters} variant="ghost" />
            <ActionButton
              iconName="Filter"
              label="Áp dụng bộ lọc"
              disabled={Boolean(dateRangeError)}
              onClick={() => {
                publishServerFilters();
                closeMoreFilters();
              }}
              variant="full"
            />
          </div>
        </div>
      </SidePanel>
    </PageLayout>
  </div>
);
};
