import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import type { IWorklog } from "@features/reports/models/IWorklog";
import { formatEffortWithDayUnit } from "@core/helper";
import type { IReportWeekGroup } from "./ProjectPanelShared";
import styles from "../ListPage.module.scss";

// ── Local shared atoms (only used in this file) ───────────────────────────────

const ProjectPanelBadge: React.FC<{
  children: React.ReactNode;
  tone?: "blue" | "green" | "amber" | "gray";
}> = ({ children, tone = "gray" }) => {
  const toneClass =
    tone === "blue"
      ? styles.projectPanelBadgeBlue
      : tone === "green"
        ? styles.projectPanelBadgeGreen
        : tone === "amber"
          ? styles.projectPanelBadgeAmber
          : styles.projectPanelBadgeGray;
  return (
    <span className={`${styles.projectPanelBadge} ${toneClass}`}>{children || "—"}</span>
  );
};

const ProjectPanelField: React.FC<{
  label: string;
  value: React.ReactNode;
  fullWidth?: boolean;
}> = ({ label, value, fullWidth }) => (
  <div className={`${styles.projectPanelField} ${fullWidth ? styles.projectPanelFieldFull : ""}`}>
    <span className={styles.projectPanelFieldLabel}>{label}</span>
    <div className={styles.projectPanelFieldValue}>{value || "—"}</div>
  </div>
);

// ── Worklog card ──────────────────────────────────────────────────────────────

const WorklogCard: React.FC<{ report: IWorklog }> = ({ report: evt }) => (
  <article
    className={styles.historyEventCard}
    style={{
      backgroundColor: "#fff",
      border: "1px solid #e5e7eb",
      borderRadius: 8,
      padding: 16,
      width: "100%",
      boxShadow: "0 1px 3px rgba(0,0,0,0.05)",
    }}
  >
    {/* Header: timestamp + employee */}
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 6,
        marginBottom: 12,
        paddingBottom: 12,
        borderBottom: "1px dashed #e5e7eb",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <Icon iconName="Clock" style={{ color: "#2563eb", fontSize: 14 }} />
        <span style={{ color: "#4b5563", fontSize: 13 }}>Cập nhật:</span>
        <strong style={{ color: "#1d4ed8", fontSize: 14 }}>
          {new Date(evt.modifiedAt || evt.createdAt).toLocaleDateString("vi-VN", {
            day: "2-digit",
            month: "2-digit",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          })}
        </strong>
        {evt.effort > 0 && (
          <span
            style={{
              fontSize: 12,
              fontWeight: 600,
              color: "#374151",
              backgroundColor: "#f3f4f6",
              border: "1px solid #e5e7eb",
              borderRadius: 999,
              padding: "2px 8px",
            }}
          >
            {formatEffortWithDayUnit(evt.effort)}
          </span>
        )}
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 6, paddingLeft: 2 }}>
        <Icon iconName="Contact" style={{ color: "#6b7280", fontSize: 14 }} />
        <span style={{ color: "#4b5563", fontSize: 14, fontWeight: 500 }}>
          {evt.employeeName}
        </span>
      </div>
    </div>

    {/* Body fields */}
    <div style={{ fontSize: 13, marginBottom: 12 }}>
      <div style={{ display: "flex", alignItems: "flex-start", gap: 6, marginBottom: 6 }}>
        <Icon iconName="Flag" style={{ color: "#3b82f6", marginTop: 2 }} />
        <div>
          <span style={{ fontWeight: 600, color: "#374151" }}>Giai đoạn: </span>
          <span style={{ color: "#111827" }}>{evt.phaseTitle || "—"}</span>
        </div>
      </div>

      <div style={{ display: "flex", alignItems: "flex-start", gap: 6, marginBottom: 6 }}>
        <Icon iconName="SkypeCircleCheck" style={{ color: "#3b82f6", marginTop: 2 }} />
        <div>
          <span style={{ fontWeight: 600, color: "#374151" }}>Kết quả: </span>
          <span style={{ color: "#111827" }}>{evt.statusTitle || "—"}</span>
        </div>
      </div>

      <div style={{ display: "flex", alignItems: "flex-start", gap: 6, marginBottom: 6 }}>
        <Icon iconName="BulletedList" style={{ color: "#3b82f6", marginTop: 2 }} />
        <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
          <span style={{ fontWeight: 600, color: "#374151" }}>Phạm vi: </span>
          <span
            style={{
              color: "#1d4ed8",
              backgroundColor: "#eff6ff",
              border: "1px solid #bfdbfe",
              borderRadius: 999,
              padding: "1px 8px",
              fontSize: 12,
              fontWeight: 600,
            }}
          >
            {evt.scope || evt.scopeTitles?.join(", ") || "—"}
          </span>
        </div>
      </div>
    </div>

    {/* Description */}
    {evt.description && (
      <div
        style={{
          backgroundColor: "#f0f9ff",
          color: "#0c4a6e",
          padding: "10px 12px",
          borderRadius: 6,
          fontSize: 13,
          marginBottom: 8,
          borderLeft: "3px solid #0ea5e9",
        }}
      >
        <strong style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 4, color: "#0369a1" }}>
          <Icon iconName="TaskList" style={{ fontSize: 13 }} /> Công việc thực hiện trong Tuần:
        </strong>
        <div style={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}>{evt.description}</div>
      </div>
    )}
    {evt.risk && (
      <div
        style={{
          backgroundColor: "#fef2f2",
          color: "#991b1b",
          padding: "10px 12px",
          borderRadius: 6,
          fontSize: 13,
          marginBottom: 8,
          borderLeft: "3px solid #ef4444",
        }}
      >
        <strong style={{ display: "block", marginBottom: 4, color: "#b91c1c" }}>
          ⚠️ Rủi ro/Khó khăn:
        </strong>
        <div style={{ whiteSpace: "pre-wrap" }}>{evt.risk}</div>
      </div>
    )}

    {/* Recommendation */}
    {evt.recommendation && (
      <div
        style={{
          backgroundColor: "#eff6ff",
          color: "#1e40af",
          padding: "10px 12px",
          borderRadius: 6,
          fontSize: 13,
          marginBottom: 8,
          borderLeft: "3px solid #3b82f6",
        }}
      >
        <strong style={{ display: "block", marginBottom: 4, color: "#1d4ed8" }}>
          💡 Đề xuất:
        </strong>
        <div style={{ whiteSpace: "pre-wrap" }}>{evt.recommendation}</div>
      </div>
    )}

    {/* Next plan */}
    {evt.nextPlan && (
      <div
        style={{
          fontSize: 13,
          color: "#4b5563",
          marginTop: 8,
          padding: "8px 12px",
          backgroundColor: "#f9fafb",
          borderRadius: 6,
        }}
      >
        <strong style={{ color: "#374151" }}>⏭ Kế hoạch tới:</strong>
        <div style={{ whiteSpace: "pre-wrap", marginTop: 4 }}>{evt.nextPlan}</div>
      </div>
    )}
  </article>
);

// ── Main export ───────────────────────────────────────────────────────────────

export interface IProjectReportTabProps {
  loading: boolean;
  reports: IWorklog[];
  weekGroups: IReportWeekGroup[];
  scrollTargetWeekKey?: string;
  reportWeekRefs: React.MutableRefObject<Record<string, HTMLDivElement | null>>;
}

export const ProjectReportTab: React.FC<IProjectReportTabProps> = ({
  loading,
  reports,
  weekGroups,
  scrollTargetWeekKey,
  reportWeekRefs,
}) => {
  if (loading) {
    return (
      <div className={styles.projectPanelLoading}>
        <Icon iconName="Sync" style={{ animation: "spin 1s linear infinite" }} />
        <span>Đang tải báo cáo...</span>
      </div>
    );
  }

  if (reports.length === 0) {
    return (
      <div className={styles.historyPanelEmpty}>
        <Icon iconName="ReportDocument" />
        <p>Chưa có báo cáo nào cho dự án này.</p>
      </div>
    );
  }

  const riskCount = reports.filter((r) => r.risk && r.risk.trim() !== "").length;
  const reporterCount = new Set(reports.map((r) => r.employeeEmail)).size;

  return (
    <>
      {/* Summary badges */}
      <div className={styles.projectPanelSyncSummary}>
        <ProjectPanelField
          label="Số rủi ro ghi nhận"
          value={
            <ProjectPanelBadge tone={riskCount > 0 ? "amber" : "green"}>
              {riskCount} rủi ro
            </ProjectPanelBadge>
          }
        />
        <ProjectPanelField
          label="Số nhân sự báo cáo"
          value={<ProjectPanelBadge tone="gray">{reporterCount} người</ProjectPanelBadge>}
        />
      </div>

      {/* Timeline */}
      <div className={styles.historyPanelTimeline}>
        {weekGroups.map((weekGroup) => {
          const isScrollTarget = weekGroup.weekKey === scrollTargetWeekKey;
          return (
            <div
              key={weekGroup.weekKey}
              ref={(el) => { reportWeekRefs.current[weekGroup.weekKey] = el; }}
              className={styles.historyWeekGroup}
              style={{ scrollMarginTop: 16 }}
            >
              <div
                className={styles.weekGroupHeader}
                style={
                  isScrollTarget
                    ? { backgroundColor: "#eff6ff", borderColor: "#93c5fd", color: "#1d4ed8" }
                    : undefined
                }
              >
                <span>{weekGroup.weekLabel}</span>
              </div>

              <div
                style={{ display: "flex", flexDirection: "column", gap: 18, marginTop: 8, paddingLeft: 4 }}
              >
                {weekGroup.reports.map((evt, idx) => (
                  <div key={evt.id} className={styles.historyPanelItem}>
                    {idx < weekGroup.reports.length - 1 && (
                      <div className={styles.historyPanelLine} />
                    )}
                    <div className={styles.historyPanelDot} />
                    <WorklogCard report={evt} />
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
};
