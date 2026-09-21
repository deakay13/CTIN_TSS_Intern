import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";

import styles from "../../styles/SlaManagementPage.module.scss";

export interface ISlaMetric {
  label: string;
  value: React.ReactNode;
  detail?: React.ReactNode;
  tone?: "default" | "info" | "success" | "warning" | "danger" | "neutral" | "primary";
  icon?: string;
  onClick?(): void;
}

export const SlaMetricStrip: React.FC<{
  metrics: ReadonlyArray<ISlaMetric>;
}> = ({ metrics }) => (
  <section className={styles.metricStrip} aria-label="Tổng quan chỉ số SLA">
    {metrics.map((metric) => (
      <article
        className={styles.metricCard}
        data-tone={metric.tone || "default"}
        key={metric.label}
        onClick={metric.onClick}
        role={metric.onClick ? "button" : undefined}
        tabIndex={metric.onClick ? 0 : undefined}
        onKeyDown={
          metric.onClick
            ? (e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  metric.onClick!();
                }
              }
            : undefined
        }
      >
        <div className={styles.metricCardHeader}>
          {metric.icon && (
            <Icon
              iconName={metric.icon}
              className={styles.metricCardIcon}
              aria-hidden="true"
            />
          )}
          <span className={styles.metricCardLabel} title={metric.label}>
            {metric.label}
          </span>
        </div>
        <div className={styles.metricCardBottom}>
          <strong className={styles.metricCardValue}>{metric.value}</strong>
          {metric.detail && (
            <small className={styles.metricCardDetail}>{metric.detail}</small>
          )}
        </div>
      </article>
    ))}
  </section>
);

export default SlaMetricStrip;
