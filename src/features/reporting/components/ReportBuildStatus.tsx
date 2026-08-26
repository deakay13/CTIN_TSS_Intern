import * as React from "react";

import type { IReportDashboardVM } from "../viewmodels/useReportDashboardVM";

import styles from "../styles/ReportDashboardPage.module.scss";

export interface IReportBuildStatusProps {
  readonly state: IReportDashboardVM["state"];
}

const STATUS_LABELS: Record<IReportDashboardVM["state"], string> = {
  loading: "Đang tải",
  empty: "Chưa có dữ liệu",
  ready: "Đã sẵn sàng",
  calculating: "Đang tính",
  stale: "Dữ liệu cũ",
  error: "Có lỗi",
};

const STATUS_CLASSES: Record<IReportDashboardVM["state"], string> = {
  loading: styles.status_loading,
  empty: styles.status_empty,
  ready: styles.status_ready,
  calculating: styles.status_calculating,
  stale: styles.status_stale,
  error: styles.status_error,
};

export const ReportBuildStatus: React.FC<IReportBuildStatusProps> = ({ state }) => (
  <span
    className={`${styles.statusBadge} ${STATUS_CLASSES[state]}`}
    data-report-status={state}
    role="status"
  >
    {STATUS_LABELS[state]}
  </span>
);

export default ReportBuildStatus;
