import * as React from "react";
import { InlineAlert } from "@core/ui/InlineAlert";
import styles from "../pages/HomePage.module.scss";
import { HomeCell } from "./HomeCell";
import type { IHomeWidgetProps } from "./homeDashboard.types";

export const EffortBreakdownWidget: React.FC<IHomeWidgetProps> = ({
  size,
  loading,
  effortError,
  personalEffort,
  effortBreakdown,
}) => {
  const segments = [
    {
      key: "project",
      label: "Dự án",
      value: effortBreakdown.Project,
      segmentClass: styles.segmentProject,
      swatchClass: styles.legendSwatchProject,
    },
    {
      key: "learning",
      label: "Học tập",
      value: effortBreakdown.Learning,
      segmentClass: styles.segmentLearning,
      swatchClass: styles.legendSwatchLearning,
    },
    {
      key: "seminar",
      label: "Hội thảo",
      value: effortBreakdown.Seminar,
      segmentClass: styles.segmentSeminar,
      swatchClass: styles.legendSwatchSeminar,
    },
    {
      key: "other",
      label: "Khác",
      value: effortBreakdown.Other,
      segmentClass: styles.segmentOther,
      swatchClass: styles.legendSwatchOther,
    },
  ];

  return (
    <HomeCell title="Phân bổ effort" iconName="DonutChart" size={size} isLoading={loading}>
      {effortError ? (
        <InlineAlert type="error" message={effortError} className={styles.widgetAlert} />
      ) : personalEffort === 0 ? (
        <p className={styles.emptyState}>Chưa có dữ liệu effort tuần này.</p>
      ) : (
        <>
          <div className={styles.widgetStatCompact}>
            <div className={styles.widgetStatCompactValue}>{personalEffort.toFixed(1)} ngày</div>
            <p className={styles.widgetStatMeta}>Tỷ trọng effort theo từng nhóm hoạt động.</p>
          </div>

          <div className={styles.segmentedBar} aria-hidden="true">
            {segments.map((segment) =>
              segment.value > 0 ? (
                <div
                  key={segment.key}
                  className={`${styles.segment} ${segment.segmentClass}`}
                  style={{ width: `${(segment.value / personalEffort) * 100}%` }}
                  title={`${segment.label}: ${segment.value.toFixed(1)} ngày`}
                />
              ) : null,
            )}
          </div>

          <div className={styles.breakdownLegend}>
            {segments.map((segment) => (
              <div key={segment.key} className={styles.legendItem}>
                <span className={`${styles.legendSwatch} ${segment.swatchClass}`} />
                <span className={styles.legendLabel}>{segment.label}</span>
                <span className={styles.legendValue}>{segment.value.toFixed(1)}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </HomeCell>
  );
};
