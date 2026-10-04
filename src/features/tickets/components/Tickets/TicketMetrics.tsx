import * as React from "react";
import { Icon } from "@fluentui/react";
import styles from "../../styles/Tickets.module.scss";

type TicketMetricKind = "all" | "my_tickets" | "in_progress" | "resolved" | "waiting" | "cancelled" | "closed";

export interface ITicketMetricsValues {
  all: number;
  myTickets: number;
  processing: number;
  resolved: number;
  waiting: number;
  cancelled: number;
  closed: number;
}

export interface ITicketMetricsProps {
  metrics: ITicketMetricsValues;
  onSelectMetric(metric: TicketMetricKind): void;
}

const metricConfig: ReadonlyArray<{
  id: TicketMetricKind;
  countKey: keyof ITicketMetricsValues;
  label: string;
  icon: string;
  accent: string;
  iconClass: string;
}> = [
  { id: "all", countKey: "all", label: "Tất cả", icon: "Ticket", accent: styles.accentBlue, iconClass: styles.iconBlue },
  { id: "my_tickets", countKey: "myTickets", label: "Phiếu của tôi", icon: "Contact", accent: styles.accentYellow, iconClass: styles.iconYellow },
  { id: "in_progress", countKey: "processing", label: "Đang xử lý", icon: "Sync", accent: styles.accentIndigo, iconClass: styles.iconIndigo },
  { id: "resolved", countKey: "resolved", label: "Đã xử lý", icon: "Completed", accent: styles.accentBlue, iconClass: styles.iconBlue },
  { id: "waiting", countKey: "waiting", label: "Đang chờ", icon: "Clock", accent: styles.accentOrange, iconClass: styles.iconOrange },
  { id: "cancelled", countKey: "cancelled", label: "Đã huỷ", icon: "Cancel", accent: styles.accentRed, iconClass: styles.iconRed },
  { id: "closed", countKey: "closed", label: "Đã đóng", icon: "Lock", accent: styles.accentIndigo, iconClass: styles.iconIndigo },
];

export const TicketMetrics: React.FC<ITicketMetricsProps> = ({ metrics, onSelectMetric }) => (
  <section className={styles.metrics} aria-label="Tổng quan phiếu yêu cầu">
    {metricConfig.map(({ id, countKey, ...metric }) => (
      <MetricCard
        key={id}
        {...metric}
        value={metrics[countKey]}
        onClick={() => onSelectMetric(id)}
      />
    ))}
  </section>
);

const MetricCard: React.FC<{
  label: string;
  icon: string;
  accent: string;
  iconClass: string;
  value: number;
  onClick(): void;
}> = ({ label, icon, accent, iconClass, value, onClick }) => (
  <article
    className={`${styles.metricCard} ${accent}`}
    onClick={onClick}
    role="button"
    tabIndex={0}
    onKeyDown={(event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        onClick();
      }
    }}
  >
    <div className={styles.cardHeader}>
      <Icon iconName={icon} className={`${styles.cardIcon} ${iconClass}`} />
      <span className={styles.cardLabel} title={label}>{label}</span>
    </div>
    <div className={styles.cardBottomRow}>
      <strong className={styles.cardValue}>{value}</strong>
    </div>
  </article>
);
