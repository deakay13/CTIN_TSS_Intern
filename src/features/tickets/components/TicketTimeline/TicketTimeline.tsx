import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";

import type { ITicketEvent } from "../../models/ITicketEvent";
import styles from "./TicketTimeline.module.scss";

export interface ITicketTimelineProps { events: readonly ITicketEvent[]; }

const eventDetail = (event: ITicketEvent): string | undefined => {
  const values = Object.entries(event.changes)
    .filter(([, value]) => typeof value === "string" || typeof value === "number" || typeof value === "boolean")
    .slice(0, 3)
    .map(([key, value]) => `${key}: ${String(value)}`);
  return values.length > 0 ? values.join(" · ") : undefined;
};

export const TicketTimeline: React.FC<ITicketTimelineProps> = ({ events }) => (
  <section className={styles.section} aria-labelledby="ticket-activity-title">
    <header><div><span className={styles.eyebrow}>ACTIVITY TIMELINE</span><h2 id="ticket-activity-title">Hoạt động Ticket</h2></div><span>{events.length} hoạt động</span></header>
    {events.length === 0 ? (
      <p className={styles.empty}>Chưa có hoạt động được ghi nhận.</p>
    ) : (
      <ol className={styles.timeline}>
        {events.map((event, index) => (
          <li key={`${event.ticketId}-${event.type}-${event.occurredAt.toISOString()}-${index}`}>
            <span className={styles.dot}><Icon aria-hidden="true" iconName="CircleFill" /></span>
            <div><strong>{event.type}</strong><span>{event.actor.displayName}</span>{eventDetail(event) && <p>{eventDetail(event)}</p>}<time dateTime={event.occurredAt.toISOString()}>{event.occurredAt.toLocaleString("vi-VN")}</time></div>
          </li>
        ))}
      </ol>
    )}
  </section>
);
