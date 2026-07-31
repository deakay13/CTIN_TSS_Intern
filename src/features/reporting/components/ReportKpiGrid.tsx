import * as React from "react";

import type { IReportMetrics } from "../domain/models/ReportMetrics";

import styles from "../pages/ReportDashboardPage.module.scss";

export interface IReportKpiGridProps {
  readonly metrics: IReportMetrics;
}

interface IReportKpiDefinition {
  readonly key: keyof IReportMetrics;
  readonly label: string;
}

const KPI_DEFINITIONS: readonly IReportKpiDefinition[] = [
  { key: "new", label: "Mới" },
  { key: "open", label: "Đang mở" },
  { key: "inProgress", label: "Đang xử lý" },
  { key: "waiting", label: "Đang chờ" },
  { key: "resolved", label: "Đã giải quyết" },
  { key: "closed", label: "Đã đóng" },
  { key: "critical", label: "Nghiêm trọng" },
  { key: "unassigned", label: "Chưa phân công" },
  { key: "atRisk", label: "Có nguy cơ trễ SLA" },
  { key: "breached", label: "Vi phạm SLA" },
];

export const ReportKpiGrid: React.FC<IReportKpiGridProps> = ({ metrics }) => (
  <section aria-labelledby="report-kpi-title">
    <h2 className={styles.sectionTitle} id="report-kpi-title">Tổng quan phiếu hỗ trợ</h2>
    <ul
      aria-label="Các chỉ số báo cáo"
      className={styles.kpiGrid}
      data-layout="responsive-kpi-grid"
      role="list"
    >
      {KPI_DEFINITIONS.map(({ key, label }) => (
        <li className={styles.kpiCard} data-metric={key} key={key}>
          <span className={styles.kpiLabel}>{label}</span>
          <strong className={styles.kpiValue}>{metrics[key].toLocaleString("vi-VN")}</strong>
        </li>
      ))}
    </ul>
  </section>
);

export default ReportKpiGrid;
