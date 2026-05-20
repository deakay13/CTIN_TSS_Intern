import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import { Callout, DirectionalHint } from "@fluentui/react/lib/Callout";
import type { IEmployeeColumn } from "./ProjectPanelShared";
import type { IWorklog } from "@features/reports/models/IWorklog";
import { formatEffortWithDayUnit } from "@core/helper";
import styles from "./ProjectReportColumnView.module.scss";

export interface IProjectReportColumnViewProps {
  columns: IEmployeeColumn[];
  weekKeys: string[];
  weekLabels: Record<string, string>;
}

export const ProjectReportColumnView: React.FC<IProjectReportColumnViewProps> = ({
  columns,
  weekKeys,
  weekLabels,
}) => {
  const [activeReport, setActiveReport] = React.useState<IWorklog | null>(null);
  const [calloutTarget, setCalloutTarget] = React.useState<HTMLElement | null>(null);

  const handleCardClick = (event: React.MouseEvent<HTMLDivElement>, report: IWorklog) => {
    event.stopPropagation();
    setActiveReport(report);
    setCalloutTarget(event.currentTarget);
  };

  const handleDismissCallout = () => {
    setActiveReport(null);
    setCalloutTarget(null);
  };

  if (columns.length === 0) {
    return (
      <div className={styles.columnViewContainer} style={{ padding: 24, textAlign: "center", color: "#6b7280" }}>
        Không có dữ liệu báo cáo để hiển thị theo cột.
      </div>
    );
  }

  return (
    <div className={styles.columnViewContainer}>
      <table className={styles.columnTable}>
        <thead>
          <tr className={styles.headerRow}>
            <th className={styles.weekColHeader}>Tuần</th>
            {columns.map((col) => (
              <th key={col.email} className={styles.employeeCol} title={col.email}>
                {col.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weekKeys.map((weekKey) => (
            <tr key={weekKey}>
              <td className={styles.weekCell}>{weekLabels[weekKey] || weekKey}</td>
              {columns.map((col) => {
                const cellData = col.weeks.find((w) => w.weekKey === weekKey);
                const reports = cellData?.reports ?? [];

                if (reports.length === 0) {
                  return (
                    <td key={col.email}>
                      <div className={styles.cellEmpty}>
                        <Icon iconName="Warning" />
                        <span>Chưa BC</span>
                      </div>
                    </td>
                  );
                }

                return (
                  <td key={col.email}>
                    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                      {reports.map((report) => (
                        <div
                          key={report.id}
                          className={styles.cellReportCard}
                          onClick={(e) => handleCardClick(e, report)}
                        >
                          <div className={styles.cardHeader}>
                            <span
                              style={{
                                fontSize: "11px",
                                padding: "2px 6px",
                                borderRadius: "4px",
                                fontWeight: 600,
                                backgroundColor: "#eff6ff",
                                color: "#1d4ed8",
                                border: "1px solid #bfdbfe",
                              }}
                            >
                              {report.phaseTitle || "Công việc"}
                            </span>
                            <span
                              className={`${styles.effortBadge} ${
                                report.effort < 1 ? styles.effortLow : ""
                              }`}
                            >
                              {formatEffortWithDayUnit(report.effort)}
                            </span>
                          </div>
                          <div className={styles.cardTitle}>{report.description || "—"}</div>
                        </div>
                      ))}
                    </div>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>

      {/* Callout hiển thị chi tiết khi click */}
      {activeReport && calloutTarget && (
        <Callout
          target={calloutTarget}
          onDismiss={handleDismissCallout}
          directionalHint={DirectionalHint.rightTopEdge}
          coverTarget={false}
          styles={{
            root: { zIndex: 1000 },
            calloutMain: { padding: 16, maxWidth: 360, minWidth: 300 },
          }}
        >
          <div className={styles.calloutContainer}>
            <div className={styles.calloutHeader}>
              <div className={styles.calloutTitle}>{activeReport.employeeName}</div>
              <div className={styles.calloutMeta}>
                Cập nhật:{" "}
                {new Date(activeReport.modifiedAt || activeReport.createdAt).toLocaleDateString("vi-VN", {
                  day: "2-digit",
                  month: "2-digit",
                  year: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </div>
            </div>

            <div className={styles.calloutRow}>
              <span className={styles.calloutLabel}>Giai đoạn & Kết quả</span>
              <div className={styles.calloutValue}>
                <strong>{activeReport.phaseTitle || "—"}</strong>
                {" • "}
                <span>{activeReport.statusTitle || "—"}</span>
              </div>
            </div>

            {activeReport.scopeTitles && activeReport.scopeTitles.length > 0 && (
              <div className={styles.calloutRow}>
                <span className={styles.calloutLabel}>Phạm vi</span>
                <div className={styles.calloutValue}>
                  <span
                    style={{
                      color: "#1d4ed8",
                      backgroundColor: "#eff6ff",
                      border: "1px solid #bfdbfe",
                      borderRadius: 4,
                      padding: "1px 6px",
                      fontSize: 11,
                      fontWeight: 600,
                    }}
                  >
                    {activeReport.scopeTitles.join(", ")}
                  </span>
                </div>
              </div>
            )}

            <div className={styles.calloutRow}>
              <span className={styles.calloutLabel}>Mô tả công việc ({formatEffortWithDayUnit(activeReport.effort)})</span>
              <div className={styles.calloutValue} style={{ whiteSpace: "pre-wrap" }}>
                {activeReport.description || "—"}
              </div>
            </div>

            {activeReport.risk && (
              <div
                style={{
                  backgroundColor: "#fef2f2",
                  color: "#991b1b",
                  padding: "8px 10px",
                  borderRadius: 6,
                  fontSize: 12,
                  borderLeft: "3px solid #ef4444",
                }}
              >
                <strong>⚠️ Rủi ro / Khó khăn:</strong>
                <div style={{ whiteSpace: "pre-wrap", marginTop: 4 }}>{activeReport.risk}</div>
              </div>
            )}

            {activeReport.recommendation && (
              <div
                style={{
                  backgroundColor: "#eff6ff",
                  color: "#1e40af",
                  padding: "8px 10px",
                  borderRadius: 6,
                  fontSize: 12,
                  borderLeft: "3px solid #3b82f6",
                }}
              >
                <strong>💡 Đề xuất:</strong>
                <div style={{ whiteSpace: "pre-wrap", marginTop: 4 }}>{activeReport.recommendation}</div>
              </div>
            )}

            {activeReport.nextPlan && (
              <div
                style={{
                  backgroundColor: "#f0fdf4",
                  color: "#166534",
                  padding: "8px 10px",
                  borderRadius: 6,
                  fontSize: 12,
                  borderLeft: "3px solid #22c55e",
                }}
              >
                <strong>🎯 Kế hoạch tuần tới:</strong>
                <div style={{ whiteSpace: "pre-wrap", marginTop: 4 }}>{activeReport.nextPlan}</div>
              </div>
            )}
          </div>
        </Callout>
      )}
    </div>
  );
};
