import * as React from "react";
import { formatEffortDaysFromHours } from "@core/helper";
import styles from "./EffortBreakdownWidget.module.scss";
import { HomeCell } from "../../ui/HomeCell/HomeCell";
import type { IHomeWidgetProps } from "../../../models/IHomeWidget";
import { useHomeDashboard } from "../../../context/HomeDashboardContext";

export const EffortBreakdownWidget: React.FC<IHomeWidgetProps> = ({ size }) => {
  const { loading, effortError, personalEffort, effortBreakdown } = useHomeDashboard();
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
    <HomeCell
      title="Phân bổ effort"
      iconName="DonutChart"
      size={size}
      isLoading={loading}
      errorMessage={effortError}
      emptyMessage={personalEffort === 0 ? "Chưa có dữ liệu effort kỳ báo cáo." : null}
    >
      <>
          <div className={styles.widgetStatCompact}>
            <div className={styles.widgetStatCompactValue}>{formatEffortDaysFromHours(personalEffort)} ngày</div>
            <p className={styles.widgetStatMeta}>Tỷ trọng effort theo từng nhóm hoạt động.</p>
          </div>

          <div className={styles.segmentedBar} aria-hidden="true">
            {segments.map((segment) =>
              segment.value > 0 ? (
                <div
                  key={segment.key}
                  className={`${styles.segment} ${segment.segmentClass}`}
                  style={{ width: `${(segment.value / personalEffort) * 100}%` }}
                  title={`${segment.label}: ${formatEffortDaysFromHours(segment.value)} ngày`}
                />
              ) : null,
            )}
          </div>

          <div className={styles.breakdownLegend}>
            {segments.map((segment) => (
              <div key={segment.key} className={styles.legendItem}>
                <span className={`${styles.legendSwatch} ${segment.swatchClass}`} />
                <span className={styles.legendLabel}>{segment.label}</span>
                <span className={styles.legendValue}>{formatEffortDaysFromHours(segment.value)}</span>
              </div>
            ))}
          </div>
        </>
    </HomeCell>
  );
};
