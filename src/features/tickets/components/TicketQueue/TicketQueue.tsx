import * as React from "react";

import { PageState } from "@core/ui/page/PageState";

import type { ITicketQueueItem } from "../../viewmodels/useTicketListVM";
import styles from "./TicketQueue.module.scss";

export interface ITicketQueueProps {
  isLoading: boolean;
  error?: string;
  items: readonly ITicketQueueItem[];
  onOpenTicket(ticket: ITicketQueueItem): void;
}

export const TicketQueue: React.FC<ITicketQueueProps> = ({
  isLoading,
  error,
  items,
  onOpenTicket,
}) => {
  if (isLoading) return <PageState kind="loading" message="Đang tải yêu cầu hỗ trợ..." />;
  if (error) return <PageState kind="error" message={error} />;
  if (items.length === 0) return <PageState kind="empty" message="Không có yêu cầu phù hợp." />;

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
            <span>{ticket.region}</span>
            <span>{ticket.status}</span>
            <span>{ticket.slaState}</span>
          </div>
          <button
            type="button"
            aria-label={`Mở yêu cầu ${ticket.ticketNumber}`}
            onClick={() => onOpenTicket(ticket)}
          >
            Mở
          </button>
        </article>
      ))}
    </div>
  );
};
