import * as React from "react";
import styles from "../../styles/Tickets.module.scss";

export interface ITicketMetricsValues {
  total: number;
  newItems: number;
  inProgress: number;
  atRisk: number;
  breached: number;
}

export interface ITicketMetricsProps {
  metrics: ITicketMetricsValues;
  onSelectMetric(metric: "all" | "new" | "in_progress" | "at_risk" | "breached"): void;
}

const metricClassByTone = {
  info: styles.metricInfo,
  neutral: styles.metricNeutral,
  primary: styles.metricPrimary,
  warning: styles.metricWarning,
  danger: styles.metricDanger,
};

export const TicketMetrics: React.FC<ITicketMetricsProps> = ({
  metrics,
  onSelectMetric,
}) => (
  <section className={styles.metrics} aria-label="Tổng quan phiếu yêu cầu">
    <MetricCard label="Tổng phiếu" value={metrics.total} tone="info" onClick={() => onSelectMetric("all")} />
    <MetricCard label="Mới" value={metrics.newItems} tone="neutral" onClick={() => onSelectMetric("new")} />
    <MetricCard label="Đang xử lý" value={metrics.inProgress} tone="primary" onClick={() => onSelectMetric("in_progress")} />
    <MetricCard label="Sắp quá hạn" value={metrics.atRisk} tone="warning" onClick={() => onSelectMetric("at_risk")} />
    <MetricCard label="Đã hết hạn" value={metrics.breached} tone="danger" onClick={() => onSelectMetric("breached")} />
  </section>
);

const MetricCard: React.FC<{
  label: string;
  value: number;
  tone: "info" | "neutral" | "primary" | "warning" | "danger";
  onClick?(): void;
}> = ({ label, value, tone, onClick }) => (
  <article
    className={`${styles.metricCard} ${metricClassByTone[tone]}`}
    onClick={onClick}
    role={onClick ? "button" : undefined}
    tabIndex={onClick ? 0 : undefined}
    onKeyDown={onClick ? (e) => { if (e.key === "Enter" || e.key === " ") onClick(); } : undefined}
  >
    <span>{label}</span>
    <strong>{value}</strong>
  </article>
);
