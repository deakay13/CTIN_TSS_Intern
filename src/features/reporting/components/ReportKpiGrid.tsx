import * as React from "react";

import type { ReportMetricKey } from "../domain/models/ReportDetailModels";
import type { IReportMetrics } from "../domain/models/ReportMetrics";

import styles from "../styles/ReportDashboardPage.module.scss";

export interface IReportKpiGridProps {
  readonly metrics: IReportMetrics;
  readonly slaAssessmentAvailable?: boolean;
  onMetricSelect?(metric: ReportMetricKey): void;
}

export const ReportKpiGrid: React.FC<IReportKpiGridProps> = ({ metrics, onMetricSelect }) => {
  const renderCard = (key: ReportMetricKey, label: string) => {
    const content = (
      <>
        <div className={styles.kpiCardHeader}>
          <span className={styles.kpiLabel}>{label}</span>
        </div>
        <strong className={styles.kpiValue}>{metrics[key].toLocaleString("vi-VN")}</strong>
      </>
    );

    return (
      <li className={styles.kpiItem} key={key}>
        {onMetricSelect ? (
          <button
            aria-label={`Mở danh sách ${label}`}
            className={`${styles.kpiCard} ${styles.kpiAction}`}
            data-metric={key}
            onClick={() => onMetricSelect(key)}
            type="button"
          >
            {content}
          </button>
        ) : (
          <div className={styles.kpiCard} data-metric={key}>{content}</div>
        )}
      </li>
    );
  };

  return (
    <section aria-labelledby="report-kpi-title" className={styles.kpiOverviewSection}>
      <div className={styles.visuallyHidden}>
        <h2 className={styles.sectionTitle} id="report-kpi-title">
          Tổng quan chỉ số hoạt động
        </h2>
        <span className={styles.kpiSectionSubtitle}>
          Phân định theo phát sinh trong kỳ, tồn đọng tại thời điểm chốt và cảnh báo vận hành.
        </span>
      </div>

      <div className={styles.kpiCategorizedLayout} data-layout="responsive-kpi-grid">
        {/* Nhóm 1: Phát sinh & Kết quả trong kỳ */}
        <div className={styles.kpiGroupContainer}>
          <div className={styles.kpiGroupHeader}>
            <span className={styles.kpiGroupBadge}>Kết quả trong kỳ</span>
          </div>
          <ul className={styles.kpiGridGroup} role="list" aria-label="Kết quả trong kỳ">
            {renderCard("new", "Mới")}
            {renderCard("resolved", "Đã giải quyết")}
            {renderCard("closed", "Đã đóng")}
          </ul>
        </div>

        {/* Nhóm 2: Tồn tại tại thời điểm chốt */}
        <div className={styles.kpiGroupContainer}>
          <div className={styles.kpiGroupHeader}>
            <span className={styles.kpiGroupBadge}>Tồn tại thời điểm chốt</span>
          </div>
          <ul className={styles.kpiGridGroup} role="list" aria-label="Tồn tại tại thời điểm chốt">
            {renderCard("open", "Đang mở")}
            {renderCard("inProgress", "Đang xử lý")}
            {renderCard("waiting", "Đang chờ")}
          </ul>
        </div>

        {/* Nhóm 3: Cảnh báo vận hành & SLA */}
        <div className={`${styles.kpiGroupContainer} ${styles.kpiAlertGroupContainer}`}>
          <div className={styles.kpiGroupHeader}>
            <span className={`${styles.kpiGroupBadge} ${styles.alertBadge}`}>Cảnh báo vận hành & SLA</span>

          </div>
          <ul className={`${styles.kpiGridGroup} ${styles.kpiAlertGridGroup}`} role="list" aria-label="Cảnh báo vận hành và SLA">
            {renderCard("critical", "Nghiêm trọng")}
            {renderCard("atRisk", "Nguy cơ SLA")}
            {renderCard("breached", "Vi phạm SLA")}
          </ul>
        </div>
      </div>
    </section>
  );
};

export default ReportKpiGrid;
