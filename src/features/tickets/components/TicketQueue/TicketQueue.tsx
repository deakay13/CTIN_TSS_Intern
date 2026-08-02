import * as React from "react";

import { useIsMobile } from "@core/hooks";
import { PageState } from "@core/ui/page/PageState";
import DataTable, { type Column } from "@core/ui/table/DataTable";

import type { ITicketQueueItem } from "../../viewmodels/useTicketListVM";
import styles from "./TicketQueue.module.scss";

export interface ITicketQueueProps {
  isLoading: boolean;
  error?: string;
  items: readonly ITicketQueueItem[];
  hasActiveSearch?: boolean;
  onOpenTicket(ticket: ITicketQueueItem): void;
}

export const TicketQueue: React.FC<ITicketQueueProps> = ({
  isLoading,
  error,
  items,
  hasActiveSearch = false,
  onOpenTicket,
}) => {
  const isMobile = useIsMobile(768);
  const columns = React.useMemo<Column<ITicketQueueItem>[]>(
    () => [
      {
        id: "ticket",
        title: "Ticket / Tiêu đề",
        width: "44%",
        wrapText: true,
        sortAccessor: (ticket) => ticket.ticketNumber,
        render: (ticket) => (
          <div className={styles.ticketIdentity}>
            <strong>{ticket.ticketNumber}</strong>
            <span data-ticket-summary={ticket.ticketNumber}>{ticket.summary}</span>
          </div>
        ),
      },
      {
        id: "assignee-sla",
        title: "Người xử lý · SLA",
        width: "34%",
        wrapText: true,
        render: (ticket) => <span>{ticket.assigneeEmail || "Chưa gán"} · {ticket.slaState}</span>,
      },
      {
        id: "status",
        title: "Trạng thái",
        width: "22%",
        render: (ticket) => <span className={styles.status}>{ticket.status}</span>,
      },
    ],
    [],
  );

  if (isLoading) return <PageState kind="loading" message="Đang tải yêu cầu hỗ trợ..." />;
  if (error) return <PageState kind="error" message={error} />;
  if (items.length === 0) {
    return <PageState
      kind="empty"
      message={hasActiveSearch ? "Không có Ticket phù hợp với từ khóa tìm kiếm." : "Không có yêu cầu phù hợp."}
    />;
  }

  if (!isMobile) {
    return (
      <section className={styles.table} aria-label="Danh sách Ticket">
        <DataTable
          items={[...items]}
          columns={columns}
          onRowClick={onOpenTicket}
          emptyTitle="Chưa có Ticket"
          emptyDescription="Thử thay đổi hàng đợi hoặc từ khóa tìm kiếm."
        />
      </section>
    );
  }

  return (
    <div className={styles.queue} role="list">
      {items.map((ticket) => (
        <article
          key={ticket.id}
          className={styles.ticket}
          data-ticket-number={ticket.ticketNumber}
          role="listitem"
        >
          <div>
            <strong>{ticket.ticketNumber}</strong>
            <div data-ticket-summary={ticket.ticketNumber}>{ticket.summary}</div>
          </div>
          <div className={styles.metadata}>
            <span>{ticket.assigneeEmail || "Chưa gán"} · {ticket.slaState}</span>
            <span className={styles.status}>{ticket.status}</span>
          </div>
          <button
            type="button"
            aria-label={`Mở Ticket ${ticket.ticketNumber}`}
            onClick={() => onOpenTicket(ticket)}
          >
            Mở
          </button>
        </article>
      ))}
    </div>
  );
};
