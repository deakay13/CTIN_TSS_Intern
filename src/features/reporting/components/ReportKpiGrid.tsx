import * as React from "react";
import { Icon } from "@fluentui/react";

import type { ReportMetricKey } from "../domain/models/ReportDetailModels";
import type { IReportMetrics } from "../domain/models/ReportMetrics";

import styles from "../styles/ReportDashboardPage.module.scss";

export interface IReportKpiGridProps {
  readonly metrics: IReportMetrics;
  readonly slaAssessmentAvailable?: boolean;
  onMetricSelect?(metric: ReportMetricKey): void;
}

export const ReportKpiGrid: React.FC<IReportKpiGridProps> = ({ metrics, onMetricSelect, slaAssessmentAvailable = true }) => {
  const isSlaSafe = slaAssessmentAvailable && metrics.atRisk === 0 && metrics.breached === 0;
  const slaNoticeText = !slaAssessmentAvailable
    ? "Chưa đủ dữ liệu cập nhật để đánh giá SLA trong phạm vi báo cáo."
    : isSlaSafe
    ? "Không ghi nhận nguy cơ hoặc vi phạm SLA trong phạm vi báo cáo."
    : `Có ${metrics.atRisk} phiếu có nguy cơ trễ tại thời điểm chốt; ${metrics.breached} phiếu ghi nhận vi phạm SLA trong kỳ.`;

  const renderCard = (key: ReportMetricKey, label: string, subtext?: string) => {
    const content = (
      <>
        <div className={styles.kpiCardHeader}>
          <span className={styles.kpiLabel}>{label}</span>
        </div>
        <strong className={styles.kpiValue}>{metrics[key].toLocaleString("vi-VN")}</strong>
        {subtext && <span className={styles.kpiSubtext}>{subtext}</span>}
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
            <span className={styles.kpiGroupBadge}>Phát sinh & Kết quả trong kỳ</span>
            <span className={styles.kpiGroupHint}>Theo sự kiện</span>
          </div>
          <ul className={styles.kpiGridGroup} role="list" aria-label="Phát sinh và kết quả trong kỳ">
            {renderCard("new", "Mới", "Phiếu tạo trong kỳ")}
            {renderCard("resolved", "Đã giải quyết", "Giải quyết trong kỳ")}
            {renderCard("closed", "Đã đóng", "Đã đóng trong kỳ")}
          </ul>
        </div>

        {/* Nhóm 2: Tồn tại tại thời điểm chốt */}
        <div className={styles.kpiGroupContainer}>
          <div className={styles.kpiGroupHeader}>
            <span className={styles.kpiGroupBadge}>Tồn tại thời điểm chốt</span>
            <span className={styles.kpiGroupHint}>Trạng thái mở</span>
          </div>
          <ul className={styles.kpiGridGroup} role="list" aria-label="Tồn tại tại thời điểm chốt">
            {renderCard("open", "Đang mở", "Tổng chưa đóng")}
            {renderCard("inProgress", "Đang xử lý", "Trong nhóm đang mở")}
            {renderCard("waiting", "Đang chờ", "Trong nhóm đang mở")}
          </ul>
        </div>

        {/* Nhóm 3: Cảnh báo vận hành & SLA */}
        <div className={`${styles.kpiGroupContainer} ${styles.kpiAlertGroupContainer}`}>
          <div className={styles.kpiGroupHeader}>
            <span className={`${styles.kpiGroupBadge} ${styles.alertBadge}`}>Cảnh báo vận hành & SLA</span>

          </div>
          <ul className={`${styles.kpiGridGroup} ${styles.kpiAlertGridGroup}`} role="list" aria-label="Cảnh báo vận hành và SLA">
            {renderCard("critical", "Nghiêm trọng", "Ưu tiên cao")}
            {renderCard("unassigned", "Chưa phân công", "Cần tiếp nhận")}
            {renderCard("atRisk", "Nguy cơ SLA", "Tại thời điểm chốt")}
            {renderCard("breached", "Vi phạm SLA", "Ghi nhận trong kỳ")}
          </ul>
            <div className={`${styles.slaGroundedNotice} ${isSlaSafe ? styles.slaSafeNotice : styles.slaDangerNotice}`}>
              <Icon iconName={isSlaSafe ? "CheckMark" : "Warning"} className={styles.slaNoticeIcon} aria-hidden="true" />
              <span>{slaNoticeText}</span>
            </div>
        </div>
      </div>
    </section>
  );
};

export default ReportKpiGrid;
