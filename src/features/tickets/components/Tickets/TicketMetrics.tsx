import * as React from "react";
import { Icon } from "@fluentui/react";
import styles from "../../styles/Tickets.module.scss";

type TicketMetricKind = "all" | "new" | "in_progress" | "at_risk" | "breached";

export interface ITicketMetricsValues {
  total: number;
  newItems: number;
  inProgress: number;
  atRisk: number;
  breached: number;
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
  { id: "all", countKey: "total", label: "Tổng phiếu", icon: "Ticket", accent: styles.accentBlue, iconClass: styles.iconBlue },
  { id: "new", countKey: "newItems", label: "Mới", icon: "Clock", accent: styles.accentYellow, iconClass: styles.iconYellow },
  { id: "in_progress", countKey: "inProgress", label: "Đang xử lý", icon: "Sync", accent: styles.accentIndigo, iconClass: styles.iconIndigo },
  { id: "at_risk", countKey: "atRisk", label: "Sắp quá hạn SLA", icon: "Warning", accent: styles.accentOrange, iconClass: styles.iconOrange },
  { id: "breached", countKey: "breached", label: "Đã quá hạn SLA", icon: "ErrorBadge", accent: styles.accentRed, iconClass: styles.iconRed },
];

export const TicketMetrics: React.FC<ITicketMetricsProps> = ({
  metrics,
  onSelectMetric,
}) => (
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
