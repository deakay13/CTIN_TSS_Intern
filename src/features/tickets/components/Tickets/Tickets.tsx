import * as React from "react";

import { ActionButton } from "@core/ui/buttons";
import { DropdownField } from "@core/ui/fields";
import { InlineAlert } from "@core/ui/InlineAlert";
import { PageLayout } from "@core/ui/page/PageLayout";
import { SidePanel } from "@core/ui/SidePanel";
import { SearchBox } from "@core/ui/SearchBox";

import type {
  ITicketQueueItem,
  TicketQueueKind,
} from "../../viewmodels/useTicketListVM";
import { TicketQueue } from "../TicketQueue/TicketQueue";
import { TicketActionPanel, type ITicketActionPanelProps, type TicketActionType } from "../TicketActionPanel/TicketActionPanel";
import styles from "./Tickets.module.scss";

export interface ITicketsProps {
  queue: TicketQueueKind;
  isLoading: boolean;
  error?: string;
  items: readonly ITicketQueueItem[];
  actionPanelProps?: Omit<ITicketActionPanelProps, "isOpen" | "onClose" | "ticket" | "onNavigateToDetail">;
  onQueueChange(queue: TicketQueueKind): void;
  onOpenTicket(ticket: ITicketQueueItem): void;
  onCreateTicket(): void;
  onRetry?(): void;
}

const includesAny = (value: string | undefined | null, candidates: readonly string[]): boolean => {
  if (!value) return false;
  const normalized = value.toLocaleLowerCase("vi");
  return candidates.some((candidate) => normalized.includes(candidate));
};

const metricClassByTone = {
  info: styles.metricInfo,
  neutral: styles.metricNeutral,
  primary: styles.metricPrimary,
  danger: styles.metricDanger,
};

export const Tickets: React.FC<ITicketsProps> = ({
  queue,
  isLoading,
  error,
  items,
  actionPanelProps,
  onQueueChange,
  onOpenTicket,
  onCreateTicket,
  onRetry = () => undefined,
}) => {
  const [searchTerm, setSearchTerm] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("all");
  const [isMoreFiltersOpen, setIsMoreFiltersOpen] = React.useState(false);
  const [activeActionState, setActiveActionState] = React.useState<{ ticket: ITicketQueueItem; action?: TicketActionType } | undefined>();

  const metrics = React.useMemo(
    () => ({
      total: items.length,
      newItems: items.filter((ticket) =>
        includesAny(ticket.status, ["new", "open", "mới"]),
      ).length,
      inProgress: items.filter((ticket) =>
        includesAny(ticket.status, ["progress", "assign", "xử lý"]),
      ).length,
      slaRisk: items.filter((ticket) =>
        includesAny(ticket.slaState, ["breach", "at risk", "warning", "quá hạn", "vi phạm", "sắp"]),
      ).length,
    }),
    [items],
  );

  const visibleItems = React.useMemo(() => {
    const normalizedSearch = searchTerm.trim().toLocaleLowerCase("vi");

    return items.filter((ticket) => {
      const matchesSearch =
        !normalizedSearch ||
        `${ticket.ticketNumber} ${ticket.summary} ${ticket.assigneeEmail || ""}`
          .toLocaleLowerCase("vi")
          .includes(normalizedSearch);

      if (statusFilter === "all") return matchesSearch;

      const matchesStatus =
        (statusFilter === "new" && includesAny(ticket.status, ["new", "open", "mới"])) ||
        (statusFilter === "in_progress" &&
          includesAny(ticket.status, ["progress", "assign", "xử lý"])) ||
        (statusFilter === "pending" && includesAny(ticket.status, ["pend", "hold", "chờ"])) ||
        (statusFilter === "resolved" &&
          includesAny(ticket.status, ["resolve", "close", "giải quyết", "đóng"]));

      return matchesSearch && matchesStatus;
    });
  }, [items, searchTerm, statusFilter]);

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

  return (
    <PageLayout
      title="Phiếu yêu cầu"
      description="Theo dõi và xử lý các phiếu yêu cầu hỗ trợ kỹ thuật theo phạm vi được cấp."
      actions={(
        <ActionButton
          aria-label="Tạo phiếu yêu cầu"
          iconName="Add"
          label="Tạo phiếu yêu cầu"
          onClick={onCreateTicket}
          size="medium"
          variant="full"
        />
      )}
    >
      <section className={styles.metrics} aria-label="Tổng quan phiếu yêu cầu">
        <MetricCard label="Tổng phiếu" value={metrics.total} tone="info" />
        <MetricCard label="Mới" value={metrics.newItems} tone="neutral" />
        <MetricCard label="Đang xử lý" value={metrics.inProgress} tone="primary" />
        <MetricCard label="Có rủi ro / quá SLA" value={metrics.slaRisk} tone="danger" />
      </section>

      <section className={styles.content} aria-label="Danh sách phiếu yêu cầu">
        <div className={styles.queueNavigation} role="tablist" aria-label="Chọn hàng đợi">
          <button
            aria-controls="ticket-queue-panel"
            aria-selected={queue === "active"}
            className={queue === "active" ? styles.queueActive : styles.queueTab}
            id="team-queue-tab"
            onClick={() => onQueueChange("active")}
            role="tab"
            type="button"
          >
            Hàng đợi nhóm
          </button>
          <button
            aria-controls="ticket-queue-panel"
            aria-selected={queue === "all"}
            className={queue === "all" ? styles.queueActive : styles.queueTab}
            id="all-tickets-tab"
            onClick={() => onQueueChange("all")}
            role="tab"
            type="button"
          >
            Tất cả phiếu
          </button>
        </div>

        <div className={styles.toolbar}>
          <SearchBox
            value={searchTerm}
            onChange={setSearchTerm}
            placeholder="Tìm theo mã, tiêu đề hoặc người xử lý"
          />
          <DropdownField
            label="Trạng thái"
            value={statusFilter}
            options={statusOptions}
            onChange={setStatusFilter}
          />
          <ActionButton
            aria-label="Mở bộ lọc thêm"
            iconName="Filter"
            label="Bộ lọc thêm"
            onClick={() => setIsMoreFiltersOpen(true)}
            variant="ghost"
          />
        </div>

        <div
          aria-labelledby={queue === "active" ? "team-queue-tab" : "all-tickets-tab"}
          id="ticket-queue-panel"
          role="tabpanel"
        >
          <TicketQueue
            error={error}
            hasActiveSearch={Boolean(searchTerm.trim()) || statusFilter !== "all"}
            isLoading={isLoading}
            items={visibleItems}
            onOpenTicket={onOpenTicket}
            onActionTicket={(ticket, action) => setActiveActionState({ ticket, action })}
            onRetry={onRetry}
          />
        </div>
      </section>

      <TicketActionPanel
        isOpen={Boolean(activeActionState)}
        onClose={() => setActiveActionState(undefined)}
        ticket={activeActionState?.ticket}
        initialAction={activeActionState?.action}
        onNavigateToDetail={(ticketId) => {
          const target = activeActionState?.ticket;
          setActiveActionState(undefined);
          if (target) onOpenTicket(target);
        }}
        {...actionPanelProps}
      />

      <SidePanel
        headerIcon="Filter"
        isOpen={isMoreFiltersOpen}
        onClose={() => setIsMoreFiltersOpen(false)}
        title="Bộ lọc thêm"
        width="medium"
      >
        <div className={styles.filterPanel}>
          <InlineAlert
            type="info"
            message="Bộ lọc theo SLA, mức ưu tiên, loại phiếu, khách hàng, dự án, người xử lý và thời gian sẽ được bật khi data source đã hỗ trợ truy vấn phân trang phía máy chủ."
          />
          <DropdownField
            disabled
            label="Trạng thái SLA"
            options={[]}
            onChange={() => undefined}
            placeholder="Chưa sẵn sàng kết nối"
          />
          <DropdownField
            disabled
            label="Mức ưu tiên / Loại phiếu"
            options={[]}
            onChange={() => undefined}
            placeholder="Chưa sẵn sàng kết nối"
          />
        </div>
      </SidePanel>
    </PageLayout>
  );
};

const MetricCard: React.FC<{
  label: string;
  value: number;
  tone: "info" | "neutral" | "primary" | "danger";
}> = ({ label, value, tone }) => (
  <article className={`${styles.metricCard} ${metricClassByTone[tone]}`}>
    <span>{label}</span>
    <strong>{value}</strong>
  </article>
);
