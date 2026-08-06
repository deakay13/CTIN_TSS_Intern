import * as React from "react";

import { ActionButton } from "@core/ui/buttons";
import { DropdownField } from "@core/ui/fields";
import { PageLayout } from "@core/ui/page/PageLayout";
import { SidePanel } from "@core/ui/SidePanel";
import { SearchBox } from "@core/ui/SearchBox";

import type {
  ITicketQueueCounts,
  ITicketQueueItem,
  TicketQueueKind,
} from "../../viewmodels/useTicketListVM";
import type { TktStatus } from "../../contracts/ITicketContracts";
import type { ITicketListServerFilters } from "../../viewmodels/useTicketListVM";
import { TicketQueue } from "../TicketQueue/TicketQueue";
import { TicketActionPanel, type ITicketActionPanelProps, type TicketActionType } from "../TicketActionPanel/TicketActionPanel";
import { TicketMetrics } from "./TicketMetrics";
import { TicketQueueTabs } from "./TicketQueueTabs";
import { TicketFilterChips, type ITicketFilterChipItem } from "./TicketFilterChips";
import styles from "./Tickets.module.scss";

export interface ITicketsProps {
  queue: TicketQueueKind;
  isLoading: boolean;
  error?: string;
  items: readonly ITicketQueueItem[];
  counts?: ITicketQueueCounts;
  canCreateTicket?: boolean;
  lastRefreshedAt?: Date;
  actionPanelProps?: Omit<ITicketActionPanelProps, "isOpen" | "onClose" | "ticket" | "onNavigateToDetail">;
  onQueueChange(queue: TicketQueueKind): void;
  onOpenTicket(ticket: ITicketQueueItem): void;
  onCreateTicket(): void;
  onRetry?(): void;
  onSearchChange?(value: string): void;
  onServerFiltersChange?(filters: ITicketListServerFilters): void;
}

const includesAny = (value: string | undefined | null, candidates: readonly string[]): boolean => {
  if (!value) return false;
  const normalized = value.toLocaleLowerCase("vi");
  return candidates.some((candidate) => normalized.includes(candidate));
};

export const Tickets: React.FC<ITicketsProps> = ({
  queue,
  isLoading,
  error,
  items,
  counts,
  canCreateTicket = true,
  lastRefreshedAt,
  actionPanelProps,
  onQueueChange,
  onOpenTicket,
  onCreateTicket,
  onRetry = () => undefined,
  onSearchChange,
  onServerFiltersChange,
}) => {
  const [searchTerm, setSearchTerm] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("all");
  const [slaFilter, setSlaFilter] = React.useState("all");
  const [isMoreFiltersOpen, setIsMoreFiltersOpen] = React.useState(false);
  const [activeActionState, setActiveActionState] = React.useState<{ ticket: ITicketQueueItem; action?: TicketActionType } | undefined>();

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
      default: return undefined;
    }
  }, []);

  const publishServerFilters = React.useCallback((nextSearch: string, nextStatus: string): void => {
    onServerFiltersChange?.({
      search: nextSearch.trim() || undefined,
      status: toServerStatus(nextStatus),
    });
  }, [onServerFiltersChange, toServerStatus]);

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
      atRisk: items.filter((ticket) => ticket.slaState === "AtRisk" || ticket.slaState === "Warning").length,
      breached: items.filter((ticket) => ticket.slaState === "Breached").length,
    };
  }, [counts, items]);

  const queueCounts = React.useMemo(() => {
    if (counts) return counts;
    return {
      myTickets: items.filter((t) => includesAny(t.status, ["new", "open"])).length,
      teamQueue: items.filter((t) => t.status !== "Closed" && t.status !== "Cancelled").length,
      slaRisk: items.filter((t) => t.slaState === "AtRisk" || t.slaState === "Breached" || t.slaState === "Warning").length,
      pendingApproval: items.filter((t) => (t.status as string) === "PendingApproval").length,
      all: items.length,
    };
  }, [counts, items]);

  const visibleItems = React.useMemo(() => {
    const normalizedSearch = searchTerm.trim().toLocaleLowerCase("vi");

    return items.filter((ticket) => {
      const matchesSearch =
        !normalizedSearch ||
        `${ticket.ticketNumber} ${ticket.summary} ${ticket.requesterName || ""} ${ticket.requesterEmail || ""} ${ticket.serialNumber || ""} ${ticket.assigneeEmail || ""}`
          .toLocaleLowerCase("vi")
          .includes(normalizedSearch);

      const matchesStatus =
        statusFilter === "all" ||
        (statusFilter === "new" && includesAny(ticket.status, ["new", "open", "mới"])) ||
        (statusFilter === "in_progress" && includesAny(ticket.status, ["progress", "assign", "xử lý"])) ||
        (statusFilter === "pending" && (ticket.status as string) === "PendingApproval") ||
        (statusFilter === "resolved" && includesAny(ticket.status, ["resolve", "close", "giải quyết", "đóng"]));

      const matchesSla =
        slaFilter === "all" ||
        (slaFilter === "at_risk" && (ticket.slaState === "AtRisk" || ticket.slaState === "Warning")) ||
        (slaFilter === "breached" && ticket.slaState === "Breached") ||
        (slaFilter === "on_track" && ticket.slaState === "OnTrack");

      return matchesSearch && matchesStatus && matchesSla;
    });
  }, [items, searchTerm, statusFilter, slaFilter]);

  const statusOptions = React.useMemo(
    () => [
      { value: "all", label: "Tất cả trạng thái" },
      { value: "new", label: "Mới tạo / Chưa nhận" },
      { value: "in_progress", label: "Đang xử lý" },
      { value: "pending", label: "Chờ phản hồi" },
      { value: "resolved", label: "Đã giải quyết / Đóng" },
    ],
    [],
  );

  const slaOptions = React.useMemo(
    () => [
      { value: "all", label: "Tất cả SLA" },
      { value: "on_track", label: "An toàn (On Track)" },
      { value: "at_risk", label: "Sắp vi phạm (At Risk)" },
      { value: "breached", label: "Đã quá hạn (Breached)" },
    ],
    [],
  );

  const chips = React.useMemo<ITicketFilterChipItem[]>(() => {
    const list: ITicketFilterChipItem[] = [];
    if (searchTerm.trim()) {
      list.push({ id: "search", label: `Từ khóa: "${searchTerm}"`, onRemove: () => { setSearchTerm(""); publishServerFilters("", statusFilter); } });
    }
    if (statusFilter !== "all") {
      const opt = statusOptions.find((o) => o.value === statusFilter);
      list.push({ id: "status", label: `Trạng thái: ${opt?.label || statusFilter}`, onRemove: () => { setStatusFilter("all"); publishServerFilters(searchTerm, "all"); } });
    }
    if (slaFilter !== "all") {
      const opt = slaOptions.find((o) => o.value === slaFilter);
      list.push({ id: "sla", label: `SLA: ${opt?.label || slaFilter}`, onRemove: () => setSlaFilter("all") });
    }
    return list;
  }, [publishServerFilters, searchTerm, statusFilter, slaFilter, statusOptions, slaOptions]);

  const clearAllFilters = () => {
    setSearchTerm("");
    setStatusFilter("all");
    setSlaFilter("all");
    publishServerFilters("", "all");
  };

  const handleMetricSelect = (metric: "all" | "new" | "in_progress" | "at_risk" | "breached") => {
    switch (metric) {
      case "all":
        onQueueChange("all");
        break;
      case "new":
        onQueueChange("active");
        setStatusFilter("new");
        publishServerFilters(searchTerm, "new");
        break;
      case "in_progress":
        onQueueChange("active");
        setStatusFilter("in_progress");
        publishServerFilters(searchTerm, "in_progress");
        break;
      case "at_risk":
        onQueueChange("sla_risk");
        setSlaFilter("at_risk");
        break;
      case "breached":
        onQueueChange("sla_risk");
        setSlaFilter("breached");
        break;
    }
  };

  return (
    <PageLayout
      title="Phiếu yêu cầu"
      description="Theo dõi và xử lý các phiếu yêu cầu hỗ trợ kỹ thuật theo phạm vi được cấp."
      actions={(
        <div className={styles.headerActions}>
          {lastRefreshedAt && (
            <span className={styles.lastRefreshed}>
              Cập nhật: {lastRefreshedAt.toLocaleTimeString("vi-VN")}
            </span>
          )}
          <ActionButton
            aria-label="Tải lại danh sách"
            iconName="Refresh"
            label="Làm mới"
            onClick={onRetry}
            variant="ghost"
          />
          {canCreateTicket && (
            <ActionButton
              aria-label="Tạo phiếu yêu cầu"
              iconName="Add"
              label="Tạo phiếu yêu cầu"
              onClick={onCreateTicket}
              size="medium"
              variant="full"
            />
          )}
        </div>
      )}
    >
      <TicketMetrics metrics={metrics} onSelectMetric={handleMetricSelect} />

      <section className={styles.content} aria-label="Danh sách phiếu yêu cầu">
        <TicketQueueTabs queue={queue} counts={queueCounts} onQueueChange={onQueueChange} />

        <div className={styles.toolbar}>
          <SearchBox
            value={searchTerm}
            onChange={(value) => {
              setSearchTerm(value);
              onSearchChange?.(value);
              publishServerFilters(value, statusFilter);
            }}
            placeholder="Tìm theo mã phiếu, tiêu đề, người yêu cầu, serial..."
          />
          <DropdownField
            label="Trạng thái"
            value={statusFilter}
            options={statusOptions}
            onChange={(value) => {
              setStatusFilter(value);
              publishServerFilters(searchTerm, value);
            }}
          />
          <ActionButton
            aria-label="Mở bộ lọc thêm"
            iconName="Filter"
            label="Bộ lọc thêm"
            onClick={() => setIsMoreFiltersOpen(true)}
            variant="ghost"
          />
        </div>

        <TicketFilterChips chips={chips} onClearAll={clearAllFilters} />

        <div aria-labelledby={`${queue}-tab`} id="ticket-queue-panel" role="tabpanel">
          <TicketQueue
            error={error}
            hasActiveSearch={chips.length > 0}
            isLoading={isLoading}
            items={visibleItems}
            onOpenTicket={onOpenTicket}
            onActionTicket={(ticket, action) => {
              setActiveActionState({ ticket, action });
              onRetry();
            }}
            onRetry={onRetry}
          />
        </div>
      </section>

      <TicketActionPanel
        isOpen={Boolean(activeActionState)}
        onClose={() => setActiveActionState(undefined)}
        ticket={activeActionState?.ticket}
        initialAction={activeActionState?.action}
        onNavigateToDetail={(ticketId: number | string) => {
          const target = activeActionState?.ticket;
          setActiveActionState(undefined);
          if (target) onOpenTicket(target);
        }}
        onEditTicket={(ticket) => {
          setActiveActionState(undefined);
          onOpenTicket(ticket);
        }}
        {...actionPanelProps}
      />

      <SidePanel
        headerIcon="Filter"
        isOpen={isMoreFiltersOpen}
        onClose={() => setIsMoreFiltersOpen(false)}
        title="Bộ lọc nâng cao"
        width="medium"
      >
        <div className={styles.filterPanel}>
          <DropdownField
            label="Tình trạng SLA"
            options={slaOptions}
            value={slaFilter}
            onChange={setSlaFilter}
          />
          <DropdownField
            label="Trạng thái xử lý"
            options={statusOptions}
            value={statusFilter}
            onChange={(value) => {
              setStatusFilter(value);
              publishServerFilters(searchTerm, value);
            }}
          />
        </div>
      </SidePanel>
    </PageLayout>
  );
};
