import * as React from "react";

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
  if (isLoading) return <p className={styles.message}>Đang tải yêu cầu hỗ trợ...</p>;
  if (error) return <p className={styles.error}>{error}</p>;
  if (items.length === 0) return <p className={styles.message}>Không có yêu cầu phù hợp.</p>;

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
