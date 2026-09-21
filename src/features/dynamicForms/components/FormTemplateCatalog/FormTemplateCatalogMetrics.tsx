import * as React from "react";
import { Icon } from "@fluentui/react";
import styles from "../../styles/FormTemplateCatalog.module.scss";

export type FormTemplateMetricKey = "all" | "published" | "draft" | "default" | "archived";

export interface IFormTemplateMetricsValues {
  total: number;
  published: number;
  draft: number;
  defaultScope: number;
  archived: number;
}

export interface IFormTemplateCatalogMetricsProps {
  metrics: IFormTemplateMetricsValues;
  selectedMetric?: FormTemplateMetricKey;
  onSelectMetric(metric: FormTemplateMetricKey): void;
}

interface IMetricCardConfig {
  key: FormTemplateMetricKey;
  accent: string;
  icon: string;
  iconClass: string;
  labelShort: string;
  labelFull: string;
  getValue(metrics: IFormTemplateMetricsValues): number;
}

const metricConfigs: readonly IMetricCardConfig[] = [
  {
    key: "all",
    accent: styles.accentBlue,
    icon: "Document",
    iconClass: styles.iconBlue,
    labelShort: "Tổng biểu mẫu",
    labelFull: "Tổng biểu mẫu",
    getValue: (m) => m.total,
  },
  {
    key: "published",
    accent: styles.accentGreen,
    icon: "CheckMark",
    iconClass: styles.iconGreen,
    labelShort: "Phát hành",
    labelFull: "Đã phát hành",
    getValue: (m) => m.published,
  },
  {
    key: "draft",
    accent: styles.accentYellow,
    icon: "Clock",
    iconClass: styles.iconYellow,
    labelShort: "Bản nháp",
    labelFull: "Bản nháp",
    getValue: (m) => m.draft,
  },
  {
    key: "default",
    accent: styles.accentIndigo,
    icon: "Org",
    iconClass: styles.iconIndigo,
    labelShort: "Mặc định",
    labelFull: "Mặc định hệ thống",
    getValue: (m) => m.defaultScope,
  },
  {
    key: "archived",
    accent: styles.accentSlate,
    icon: "Archive",
    iconClass: styles.iconSlate,
    labelShort: "Lưu trữ",
    labelFull: "Đã lưu trữ",
    getValue: (m) => m.archived,
  },
];

interface IMetricCardProps {
  config: IMetricCardConfig;
  value: number;
  isActive?: boolean;
  onClick(): void;
}

const MetricCard: React.FC<IMetricCardProps> = ({ config, value, isActive, onClick }) => {
  return (
    <article
      className={`${styles.metricCard} ${config.accent}${isActive ? ` ${styles.activeMetricCard}` : ""}`}
      onClick={onClick}
      role="button"
      tabIndex={0}
      aria-pressed={isActive}
      aria-label={`${config.labelFull}: ${value}`}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onClick();
        }
      }}
    >
      <div className={styles.cardHeader}>
        <Icon iconName={config.icon} className={`${styles.cardIcon} ${config.iconClass}`} />
        <span className={styles.cardLabel} title={config.labelFull}>
          <span className={styles.labelFull}>{config.labelFull}</span>
          <span className={styles.labelShort}>{config.labelShort}</span>
        </span>
      </div>
      <div className={styles.cardBottomRow}>
        <strong className={styles.cardValue}>{value}</strong>
      </div>
    </article>
  );
};

export const FormTemplateCatalogMetrics: React.FC<IFormTemplateCatalogMetricsProps> = ({
  metrics,
  selectedMetric,
  onSelectMetric,
}) => (
  <section className={styles.metrics} aria-label="Tổng quan số liệu biểu mẫu">
    {metricConfigs.map((config) => (
      <MetricCard
        key={config.key}
        config={config}
        value={config.getValue(metrics)}
        isActive={selectedMetric === config.key}
        onClick={() => onSelectMetric(config.key)}
      />
    ))}
  </section>
);
