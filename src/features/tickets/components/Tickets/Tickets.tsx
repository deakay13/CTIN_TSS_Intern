import * as React from "react";

import type { ITicketQueueItem, TicketQueueKind } from "../../viewmodels/useTicketListVM";
import { TicketQueue } from "../TicketQueue/TicketQueue";
import styles from "./Tickets.module.scss";

export interface ITicketsProps {
  queue: TicketQueueKind;
  isLoading: boolean;
  error?: string;
  items: readonly ITicketQueueItem[];
  onQueueChange(queue: TicketQueueKind): void;
  onOpenTicket(ticket: ITicketQueueItem): void;
}

export const Tickets: React.FC<ITicketsProps> = ({
  queue,
  isLoading,
  error,
  items,
  onQueueChange,
  onOpenTicket,
}) => (
  <section className={styles.page} aria-labelledby="ticket-page-title">
    <div className={styles.heading}>
      <div>
        <h1 id="ticket-page-title">Yêu cầu hỗ trợ</h1>
        <p>Theo dõi và xử lý yêu cầu HTKT theo phạm vi được cấp.</p>
      </div>
      <label>
        Hàng đợi
        <select value={queue} onChange={(event) => onQueueChange(event.target.value as TicketQueueKind)}>
          <option value="active">Đang xử lý</option>
          <option value="all">Tất cả</option>
        </select>
      </label>
    </div>
    <TicketQueue isLoading={isLoading} error={error} items={items} onOpenTicket={onOpenTicket} />
  </section>
);
