import * as React from "react";
import { Icon } from "@fluentui/react";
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

const toneConfig: Record<
  "info" | "neutral" | "primary" | "warning" | "danger",
  {
    accent: string;
    icon: string;
    iconClass: string;
    labelShort: string;
    labelFull: string;
  }
> = {
  info: {
    accent: styles.accentBlue,
    icon: "Ticket",
    iconClass: styles.iconBlue,
    labelShort: "Tổng phiếu",
    labelFull: "Tổng phiếu tiếp nhận",
  },
  neutral: {
    accent: styles.accentYellow,
    icon: "Clock",
    iconClass: styles.iconYellow,
    labelShort: "Mới",
    labelFull: "Phiếu mới",
  },
  primary: {
    accent: styles.accentIndigo,
    icon: "Sync",
    iconClass: styles.iconIndigo,
    labelShort: "Đang xử lý",
    labelFull: "Đang xử lý",
  },
  warning: {
    accent: styles.accentOrange,
    icon: "Warning",
    iconClass: styles.iconOrange,
    labelShort: "Sắp quá hạn",
    labelFull: "Sắp quá hạn SLA",
  },
  danger: {
    accent: styles.accentRed,
    icon: "ErrorBadge",
    iconClass: styles.iconRed,
    labelShort: "Đã hết hạn",
    labelFull: "Đã quá hạn SLA",
  },
};

export const TicketMetrics: React.FC<ITicketMetricsProps> = ({
  metrics,
  onSelectMetric,
}) => (
  <section className={styles.metrics} aria-label="Tổng quan phiếu yêu cầu">
    <MetricCard
      tone="info"
      value={metrics.total}
      onClick={() => onSelectMetric("all")}
    />
    <MetricCard
      tone="neutral"
      value={metrics.newItems}
      onClick={() => onSelectMetric("new")}
    />
    <MetricCard
      tone="primary"
      value={metrics.inProgress}
      onClick={() => onSelectMetric("in_progress")}
    />
    <MetricCard
      tone="warning"
      value={metrics.atRisk}
      onClick={() => onSelectMetric("at_risk")}
    />
    <MetricCard
      tone="danger"
      value={metrics.breached}
      onClick={() => onSelectMetric("breached")}
    />
  </section>
);

const MetricCard: React.FC<{
  tone: "info" | "neutral" | "primary" | "warning" | "danger";
  value: number;
  label?: string;
  onClick?(): void;
}> = ({ tone, value, label, onClick }) => {
  const config = toneConfig[tone];
  const shortLabel = label || config.labelShort;
  const fullLabel = config.labelFull;

  return (
    <article
      className={`${styles.metricCard} ${config.accent}`}
      onClick={onClick}
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={onClick ? (e) => { if (e.key === "Enter" || e.key === " ") onClick(); } : undefined}
    >
      <div className={styles.cardHeader}>
        <Icon iconName={config.icon} className={`${styles.cardIcon} ${config.iconClass}`} />
        <span className={styles.cardLabel} title={fullLabel}>
          <span className={styles.labelFull}>{fullLabel}</span>
          <span className={styles.labelShort}>{shortLabel}</span>
        </span>
      </div>
      <div className={styles.cardBottomRow}>
        <strong className={styles.cardValue}>{value}</strong>
      </div>
    </article>
  );
};
