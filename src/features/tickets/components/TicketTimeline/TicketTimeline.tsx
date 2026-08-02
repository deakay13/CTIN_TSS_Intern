import * as React from "react";

import type { ITicketEvent } from "../../models/ITicketEvent";
import styles from "./TicketTimeline.module.scss";

export interface ITicketTimelineProps {
  events: readonly ITicketEvent[];
}

export const TicketTimeline: React.FC<ITicketTimelineProps> = ({ events }) => (
  <section className={styles.section} aria-labelledby="ticket-activity-title">
    <h2 id="ticket-activity-title">Hoạt động Ticket</h2>
    {events.length === 0 ? (
      <p className={styles.empty}>Chưa có hoạt động được ghi nhận.</p>
    ) : (
      <ol className={styles.timeline}>
        {events.map((event, index) => (
          <li key={`${event.ticketId}-${event.type}-${event.occurredAt.toISOString()}-${index}`}>
            <strong>{event.type}</strong>
            <span>{event.actor.displayName}</span>
            <time dateTime={event.occurredAt.toISOString()}>{event.occurredAt.toLocaleString("vi-VN")}</time>
          </li>
        ))}
      </ol>
    )}
  </section>
);
