import * as React from "react";

import styles from "../../styles/SlaManagementPage.module.scss";

export interface ISlaMetric {
  label: string;
  value: React.ReactNode;
  detail?: React.ReactNode;
  tone?: "default" | "success" | "warning" | "danger";
}

export const SlaMetricStrip: React.FC<{
  metrics: ReadonlyArray<ISlaMetric>;
}> = ({ metrics }) => (
  <section className={styles.metricStrip} aria-label="Tổng quan danh mục">
    {metrics.map((metric) => (
      <article
        className={styles.metricCard}
        data-tone={metric.tone || "default"}
        key={metric.label}
      >
        <span>{metric.label}</span>
        <strong>{metric.value}</strong>
        {metric.detail && <small>{metric.detail}</small>}
      </article>
    ))}
  </section>
);

export default SlaMetricStrip;
