import * as React from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { Icon } from "@fluentui/react/lib/Icon";
import { TooltipHost } from "@fluentui/react/lib/Tooltip";
import { Spinner } from "@fluentui/react/lib/Spinner";
import { useProjectContext } from "../../context/ProjectContext";
import { BackButton, DataLoader, InlineAlert, formControlStyles, useToast } from "@core/ui";
import TabBar, { type TabItem } from "@core/ui/tabs/Tab";
import type { IAPCProject, IAPCProjectCode } from "../../models/IApcProject";
import type { IProject, IProjectHistoryEvent, ProjectSyncCodeStatus } from "../../models/IProject";
import type { IWorklog } from "@features/reports/models/IWorklog";
import { convertToVietnameseFormat, formatEffortWithDayUnit } from "@core/helper";
import { useIsMobile } from "@core/hooks";
import type { ISyncTimelineStep } from "../../services/SyncService";
import SyncConfirmDialog from "../../components/SyncConfirmDialog/SyncConfirmDialog";
import SyncTimeline from "../../components/SyncTimeline/SyncTimeline";
import { getProjectTrackingToken } from "../../utils/projectDisplay";
import { formatProjectPerson } from "../../utils/projectPeople";
import DepartmentRepository from "@core/repositories/DepartmentRepository";
import { removeVietnameseTones } from "@core/helper";
import { groupReportsByWeek, getReportWeekScrollTarget, type IReportWeekGroup } from "../listPage/panels/ProjectPanelShared";



// ── Helpers ───────────────────────────────────────────────────────────────────
function matchEmployeeName(empCode: string, employees: { email: string; name: string }[]): string | null {
  const cleanCode = removeVietnameseTones(empCode || "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");
  if (!cleanCode) return null;

  const matchByPrefix = employees.find(e => {
    const prefix = e.email.split("@")[0].toLowerCase().replace(/[^a-z0-9]/g, "");
    return prefix === cleanCode;
  });
  if (matchByPrefix) return matchByPrefix.name;

  const codeWithoutTrailingDigits = cleanCode.replace(/\d+$/, "");
  if (codeWithoutTrailingDigits && codeWithoutTrailingDigits !== cleanCode) {
    const matchByStripped = employees.find(e => {
      const prefix = e.email.split("@")[0].toLowerCase().replace(/[^a-z0-9]/g, "");
      return prefix === codeWithoutTrailingDigits;
    });
    if (matchByStripped) return matchByStripped.name;
  }

  const matchByName = employees.find(e => {
    const cleanName = removeVietnameseTones(e.name).toLowerCase().replace(/[^a-z0-9]/g, "");
    return cleanName === cleanCode;
  });
  if (matchByName) return matchByName.name;

  return null;
}

function getScrollableAncestors(element: HTMLElement | null): HTMLElement[] {
  if (!element || typeof window === "undefined") return [];

  const ancestors: HTMLElement[] = [];
  let current = element.parentElement;

  while (current && current !== document.body) {
    const style = window.getComputedStyle(current);
    const overflow = `${style.overflow} ${style.overflowX} ${style.overflowY}`;
    const canScroll = /(auto|scroll|overlay)/.test(overflow);
    const hasScrollableContent =
      current.scrollHeight > current.clientHeight ||
      current.scrollWidth > current.clientWidth;

    if (canScroll && hasScrollableContent) {
      ancestors.push(current);
    }

    current = current.parentElement;
  }

  return ancestors;
}

// ── Styles ────────────────────────────────────────────────────────────────────
const pageStyle: React.CSSProperties = {
  width: "100%",
  boxSizing: "border-box",
  padding: "24px",
  maxWidth: 980,
  margin: "0 auto",
  paddingBottom: 0,
};

const mobilePageStyle: React.CSSProperties = {
  padding: "0",
  maxWidth: "100%",
  margin: "0 auto",
};

const TABS: TabItem[] = [
  { id: "detail", label: "Chi tiết" },
  { id: "history", label: "Lịch sử" },
];

// ── Field renderer (Desktop) ──────────────────────────────────────────────────
const Field: React.FC<{ label: string; value: React.ReactNode; fullWidth?: boolean }> = ({
  label,
  value,
  fullWidth,
}) => (
  <div style={{ gridColumn: fullWidth ? "1 / -1" : undefined, marginBottom: 16 }}>
    <p style={{ margin: 0, fontSize: 13, color: "#6b7280", fontWeight: 500 }}>
      {label}
    </p>
    <div
      style={{
        margin: "4px 0 0",
        fontSize: 14,
        color: "#111827",
        fontWeight: 500,
        wordBreak: "break-word",
      }}
    >
      {value || "—"}
    </div>
  </div>
);

const DetailTile: React.FC<{
  label: string;
  value: React.ReactNode;
  fullWidth?: boolean;
  muted?: boolean;
}> = ({ label, value, fullWidth, muted }) => (
  <div
    style={{
      gridColumn: fullWidth ? "1 / -1" : undefined,
      minWidth: 0,
      padding: "14px 16px",
      border: "1px solid #e5e7eb",
      borderRadius: 8,
      background: muted ? "#f9fafb" : "#ffffff",
    }}
  >
    <p
      style={{
        margin: "0 0 6px",
        color: "#6b7280",
        fontSize: 12,
        fontWeight: 600,
        lineHeight: 1.35,
      }}
    >
      {label}
    </p>
    <div
      style={{
        minWidth: 0,
        color: "#111827",
        fontSize: 14,
        fontWeight: 600,
        lineHeight: 1.45,
        wordBreak: "break-word",
      }}
    >
      {value || "—"}
    </div>
  </div>
);

// ── Mobile field renderers ────────────────────────────────────────────────────
const MobileField: React.FC<{ label: string; value: React.ReactNode; muted?: boolean; fullWidth?: boolean }> = ({
  label,
  value,
  muted,
  fullWidth,
}) => (
  <div style={{
    gridColumn: fullWidth ? "1 / -1" : undefined,
    display: "flex",
    flexDirection: "column",
    gap: 2,
  }}>
    <span style={{
      fontSize: 10,
      fontWeight: 700,
      textTransform: "uppercase",
      letterSpacing: "0.04em",
      color: muted ? "#9ca3af" : "#6b7280",
    }}>
      {label}
    </span>
    <div style={{
      fontSize: 13,
      color: "#1f2937",
      fontWeight: 500,
      wordBreak: "break-word",
    }}>
      {value || "—"}
    </div>
  </div>
);

// ── SyncStatusBadge ───────────────────────────────────────────────────────────
type SyncCodeStatus = ProjectSyncCodeStatus | "notFound" | "error" | "none";

const SYNC_STATUS_CONFIG: Record<SyncCodeStatus, { label: string; bg: string; color: string; icon: string }> = {
  Approved:           { label: "Đã cấp mã",      bg: "#ecfdf5", color: "#059669", icon: "CheckMark" },
  PendingBUApproval:  { label: "Chờ BU duyệt",   bg: "#fff7ed", color: "#ea580c", icon: "Clock" },
  PendingBODApproval: { label: "Chờ BOD duyệt",  bg: "#fefce8", color: "#ca8a04", icon: "Clock" },
  notFound:           { label: "Không tìm thấy", bg: "#f9fafb", color: "#6b7280", icon: "Unknown" },
  error:              { label: "Lỗi kết nối",    bg: "#fef2f2", color: "#dc2626", icon: "Warning" },
  none:               { label: "Chưa theo dõi",  bg: "#f9fafb", color: "#9ca3af", icon: "Sync" },
};

const SyncStatusBadge: React.FC<{ status: SyncCodeStatus }> = ({ status }) => {
  const cfg = SYNC_STATUS_CONFIG[status];
  return (
    <span style={{
      display: "inline-flex", alignItems: "center", gap: 5,
      padding: "3px 10px", borderRadius: 12, fontSize: 12, fontWeight: 600,
      background: cfg.bg, color: cfg.color,
    }}>
      <Icon iconName={cfg.icon} style={{ fontSize: 11 }} />
      {cfg.label}
    </span>
  );
};

type ProjectBadgeTone = "success" | "progress" | "warning" | "danger" | "neutral";

const PROJECT_BADGE_TONES: Record<ProjectBadgeTone, { bg: string; border: string; color: string; icon: string }> = {
  success:  { bg: "#ecfdf5", border: "#a7f3d0", color: "#047857", icon: "CheckMark" },
  progress: { bg: "#f0fdf4", border: "#bbf7d0", color: "#15803d", icon: "Play" },
  warning:  { bg: "#fffbeb", border: "#fde68a", color: "#b45309", icon: "Clock" },
  danger:   { bg: "#fef2f2", border: "#fecaca", color: "#b91c1c", icon: "Warning" },
  neutral:  { bg: "#f8fafc", border: "#e2e8f0", color: "#475569", icon: "Info" },
};

function normalizeStatusText(value?: string): string {
  return (value || "").trim().toLocaleLowerCase("vi-VN");
}

function getProjectBadgeTone(kind: "result" | "progress" | "phase", value?: string): ProjectBadgeTone {
  const text = normalizeStatusText(value);

  if (!text) return "neutral";
  if (text.includes("rớt") || text.includes("thua") || text.includes("hủy") || text.includes("huỷ")) return "danger";
  if (kind === "phase") return "neutral";
  if (text.includes("chờ") || text.includes("pending") || text.includes("tạm")) return "warning";
  if (text.includes("trúng") || text.includes("hoàn thành") || text.includes("đã")) return "success";
  if (
    kind === "progress" &&
    (text.includes("đang") || text.includes("triển khai") || text.includes("thực hiện"))
  ) {
    return "progress";
  }

  return "neutral";
}

const ProjectStatusBadge: React.FC<{
  label?: string;
  kind: "result" | "progress" | "phase";
}> = ({ label, kind }) => {
  if (!label) return <span>—</span>;

  const toneName = getProjectBadgeTone(kind, label);
  const tone = PROJECT_BADGE_TONES[toneName];
  const showIcon = kind === "result";

  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: showIcon ? 4 : 0,
        maxWidth: "100%",
        padding: "2px 8px",
        border: `1px solid ${tone.border}`,
        borderRadius: 999,
        background: tone.bg,
        color: tone.color,
        fontSize: 12,
        fontWeight: 700,
        lineHeight: 1.25,
        verticalAlign: "middle",
      }}
    >
      {showIcon && <Icon iconName={tone.icon} style={{ fontSize: 10, flexShrink: 0 }} />}
      <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>{label}</span>
    </span>
  );
};

const CustomerHighlight: React.FC<{ value?: string }> = ({ value }) => {
  if (!value) return <span>—</span>;

  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        maxWidth: "100%",
        padding: "4px 10px",
        border: "1px solid #bfdbfe",
        borderRadius: 999,
        background: "#eff6ff",
        color: "#005a96",
        fontSize: 12,
        fontWeight: 800,
        lineHeight: 1.35,
        overflowWrap: "anywhere",
      }}
    >
      {value}
    </span>
  );
};

const BudgetHighlight: React.FC<{ value?: number }> = ({ value }) => {
  if (typeof value !== "number") return <span>—</span>;

  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 8,
        maxWidth: "100%",
        color: "#111827",
        fontSize: 15,
        fontWeight: 800,
        lineHeight: 1.35,
        flexWrap: "wrap",
      }}
    >
      <span style={{ wordBreak: "break-word" }}>{value.toLocaleString("vi-VN")}</span>
      <span
        style={{
          padding: "1px 5px",
          border: "1px solid #e5e7eb",
          borderRadius: 4,
          background: "#f9fafb",
          color: "#4b5563",
          fontSize: 10,
          fontWeight: 800,
          lineHeight: 1.4,
          letterSpacing: "0.02em",
          whiteSpace: "nowrap",
          flexShrink: 0,
        }}
      >
        VND
      </span>
    </span>
  );
};

const CompanyCodeHighlight: React.FC<{
  code?: string;
}> = ({ code }) => {
  if (code) {
    return (
      <span
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 6,
          maxWidth: "100%",
          padding: "4px 10px",
          border: "1px solid #a7f3d0",
          borderRadius: 999,
          background: "#ecfdf5",
          color: "#047857",
          fontSize: 12,
          fontWeight: 800,
          lineHeight: 1.35,
        }}
      >
        <Icon iconName="CheckMark" style={{ fontSize: 11, flexShrink: 0 }} />
        <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>{code}</span>
      </span>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 8 }}>
      <span
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 6,
          padding: "4px 10px",
          border: "1px solid #fde68a",
          borderRadius: 999,
          background: "#fffbeb",
          color: "#b45309",
          fontSize: 12,
          fontWeight: 800,
          lineHeight: 1.35,
        }}
      >
        <Icon iconName="Warning" style={{ fontSize: 11 }} />
        Chưa có mã Công Ty
      </span>

    </div>
  );
};


// ── History Timeline ──────────────────────────────────────────────────────────
const HistoryTimeline: React.FC<{ histories: IProjectHistoryEvent[]; compact?: boolean }> = ({ histories, compact }) => {
  if (!histories || histories.length === 0) {
    return (
      <div style={{ padding: "40px 0", textAlign: "center", color: "#6b7280" }}>
        <Icon
          iconName="History"
          style={{
            fontSize: 32,
            display: "block",
            margin: "0 auto 12px",
            color: "#d1d5db",
          }}
        />
        <p style={{ margin: 0, fontWeight: 500 }}>Chưa có lịch sử hoạt động</p>
      </div>
    );
  }

  const sorted = [...histories].sort(
    (first, second) =>
      new Date(second.timestamp).getTime() - new Date(first.timestamp).getTime(),
  );

  if (compact) {
    return (
      <div style={{ position: "relative", padding: "12px 16px" }}>
        {sorted.map((item, idx, arr) => (
          <div key={idx} style={{ position: "relative", marginBottom: 16, paddingLeft: 30 }}>
            {idx < arr.length - 1 && (
              <div style={{ position: "absolute", left: 2, top: 9, bottom: -25, width: 2, backgroundColor: "#e5e7eb" }} />
            )}
            <div style={{
              position: "absolute", left: -2, top: 4, width: 10, height: 10,
              borderRadius: "50%", border: "2px solid #006aad", backgroundColor: "#fff", zIndex: 1,
            }} />
            <div style={{ backgroundColor: "#f9fafb", border: "1px solid #f0f1f3", borderRadius: 8, padding: "10px 12px" }}>
              <p style={{ margin: "0 0 3px", fontWeight: 600, fontSize: 13, color: "#111827" }}>{item.action}</p>
              <p style={{ margin: 0, fontSize: 11, color: "#9ca3af" }}>
                {new Date(item.timestamp).toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", year: "numeric" })}
                {item.actorName ? ` — ${item.actorName}` : ""}
              </p>
              {item.details && (
                <p style={{ margin: "6px 0 0", fontSize: 12, color: "#4b5563", whiteSpace: "pre-line", wordBreak: "break-word" }}>
                  {item.details}
                </p>
              )}
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div style={{ position: "relative", paddingLeft: 16, paddingTop: 16 }}>
      {sorted.map((item, index, arr) => (
        <div
          key={index}
          style={{ position: "relative", marginBottom: 24, paddingLeft: 32 }}
        >
          {index < arr.length - 1 && (
            <div
              style={{
                position: "absolute",
                left: 4,
                top: 10,
                bottom: -34,
                width: 2,
                backgroundColor: "#e5e7eb",
              }}
            />
          )}
          <div
            style={{
              position: "absolute",
              left: -1,
              top: 4,
              width: 12,
              height: 12,
              borderRadius: "50%",
              border: "2px solid #006aad",
              backgroundColor: "#fff",
              zIndex: 1,
            }}
          />
          <TooltipHost content={item.details || "Không có chi tiết"}>
            <div
              style={{
                backgroundColor: "#fff",
                border: "1px solid #e5e7eb",
                borderRadius: 8,
                padding: 16,
              }}
            >
              <p
                style={{
                  margin: "0 0 6px",
                  fontWeight: 500,
                  fontSize: 14,
                  color: "#111827",
                }}
              >
                {item.action}
              </p>
              <p style={{ margin: 0, fontSize: 13, color: "#9ca3af" }}>
                (
                {new Date(item.timestamp).toLocaleString("vi-VN", {
                  hour: "2-digit",
                  minute: "2-digit",
                  day: "2-digit",
                  month: "2-digit",
                  year: "numeric",
                })}
                ) - {item.actorName}
              </p>
              {item.details && (
                <p
                  style={{
                    margin: "8px 0 0",
                    fontSize: 13,
                    color: "#4b5563",
                    whiteSpace: "pre-line",
                    wordBreak: "break-word",
                  }}
                >
                  {item.details}
                </p>
              )}
            </div>
          </TooltipHost>
        </div>
      ))}
    </div>
  );
};

function getSyncStatusDisplay(project?: IProject): {
  text: string;
  color: string;
} {
  if (!project?.isSyncedFromPMS) {
    return { text: "Chưa theo dõi", color: "#6b7280" };
  }

  if (project.syncCodeStatus === "Approved" && project.projectCode) {
    return { text: "Đã cấp mã", color: "#16a34a" };
  }

  if (
    project.syncCodeStatus === "PendingBUApproval" ||
    project.syncCodeStatus === "PendingBODApproval"
  ) {
    return { text: "Chờ xác nhận", color: "#2563eb" };
  }

  return { text: "Đang theo dõi", color: "#2563eb" };
}

const MOBILE_BASE_TABS: TabItem[] = [
  { id: "detail",   label: "Chi tiết" },
  { id: "history",  label: "Lịch sử" },
];

const MOBILE_SYNC_TAB: TabItem = { id: "sync", label: "Đồng bộ" };
const MOBILE_REPORT_TAB: TabItem = { id: "report", label: "Báo cáo" };

// ── Mobile Detail Content ─────────────────────────────────────────────────────
const MobileDetailTab: React.FC<{ project: IProject; employees: { email: string; name: string }[] }> = ({ project: p, employees }) => (
  <div style={{ padding: "14px 16px", display: "flex", flexDirection: "column", gap: 14 }}>
    {/* Sync status */}
    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
      {!p.projectCode && <SyncStatusBadge status={p.syncCodeStatus ?? "none"} />}
      {p.isSyncedFromPMS && p.projectCode && (
        <span style={{
          fontSize: 12, fontWeight: 700, color: "#059669",
          background: "#ecfdf5", border: "1px solid #a7f3d0",
          borderRadius: 6, padding: "2px 8px",
        }}>
          {p.projectCode}
        </span>
      )}
    </div>

    {/* Info grid 2 cols */}
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: "12px 16px" }}>
      <MobileField label="Mã nội bộ" value={p.internalCode} />
      {!p.projectCode && (
        <MobileField label="Trạng thái đồng bộ" value={<SyncStatusBadge status={p.syncCodeStatus ?? "none"} />} />
      )}
      <MobileField label="Bắt đầu" value={p.startDate ? convertToVietnameseFormat(p.startDate) : undefined} muted />
      <MobileField label="Kết quả dự án" value={p.statusTitle} />
      <MobileField label="Ngân sách" value={<BudgetHighlight value={p.budget} />} />
      <MobileField label="Khách hàng" value={<CustomerHighlight value={p.customer} />} />
      <MobileField label="BU" value={<strong style={{ color: "#006aad" }}>{p.businessUnitCode}</strong>} />
      <MobileField label="AM" value={matchEmployeeName(p.am, employees) || formatProjectPerson(p.am) || "—"} muted />
      <MobileField label="Phụ trách" value={p.leaderName} />
      {p.description && (
        <MobileField label="Mô tả" value={p.description} fullWidth />
      )}
      {p.memberNames && p.memberNames.length > 0 && (
        <MobileField label="Thành viên" value={p.memberNames.join(", ")} fullWidth />
      )}
      {p.technologyTitles && p.technologyTitles.length > 0 && (
        <MobileField label="Công nghệ" value={p.technologyTitles.join(", ")} fullWidth />
      )}
    </div>
  </div>
);

// ── Main component ────────────────────────────────────────────────────────────
const ReorderedMobileDetailTab: React.FC<{
  project: IProject;
  officialProjectCode?: string;
  employees: { email: string; name: string }[];
}> = ({ project, officialProjectCode, employees }) => {
  const companyCode = officialProjectCode || project.projectCode;

  return (
    <div style={{ padding: "14px 16px", display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: "12px 16px" }}>
        <MobileField
          label="Mã Công Ty"
          value={<CompanyCodeHighlight code={companyCode} />}
          fullWidth={!companyCode}
        />
        <MobileField
          label="Cập nhật gần nhất"
          value={project.modifiedAt ? convertToVietnameseFormat(project.modifiedAt) : undefined}
        />
        <MobileField label="Mã nội bộ" value={project.internalCode} />
        <MobileField label="Kết quả dự án" value={<ProjectStatusBadge kind="result" label={project.statusTitle} />} />
        <MobileField label="Tên dự án" value={project.title} fullWidth />
        <MobileField label="Giai đoạn" value={<ProjectStatusBadge kind="phase" label={project.milestoneTitle} />} />
        {project.description && <MobileField label="Mô tả" value={project.description} fullWidth />}
        <MobileField label="Khách hàng" value={<CustomerHighlight value={project.customer} />} />
        <MobileField label="Phụ trách" value={project.leaderName} />
        <MobileField
          label="BU"
          value={<strong style={{ color: "#006aad" }}>{project.businessUnitCode}</strong>}
        />
        {project.memberNames && project.memberNames.length > 0 && (
          <MobileField label="Thành viên" value={project.memberNames.join(", ")} fullWidth />
        )}
        <MobileField label="AM" value={matchEmployeeName(project.am, employees) || formatProjectPerson(project.am) || "—"} muted />
        {project.technologyTitles && project.technologyTitles.length > 0 && (
          <MobileField label="Công nghệ" value={project.technologyTitles.join(", ")} fullWidth />
        )}
        <MobileField
          label="Bắt đầu"
          value={project.startDate ? convertToVietnameseFormat(project.startDate) : undefined}
          muted
        />
        <MobileField
          label="Ngân sách"
          value={<BudgetHighlight value={project.budget} />}
        />
      </div>
    </div>
  );
};

const ReorderedDesktopSidebar: React.FC<{
  project: IProject;
  officialProjectCode?: string;
  employees: { email: string; name: string }[];
}> = ({ project, officialProjectCode, employees }) => {
  return (
    <>
      <Field
        label="Tên dự án"
        value={<span style={{ fontWeight: 700, color: "#006aad" }}>{project.title}</span>}
      />
      <Field
        label="Mã Công Ty"
        value={<CompanyCodeHighlight code={officialProjectCode} />}
      />
      <Field label="Mã nội bộ" value={project.internalCode || "—"} />
      <Field label="Mô tả" value={project.description || "—"} />
      <Field label="BU" value={project.businessUnitCode || "—"} />
      <Field label="AM" value={matchEmployeeName(project.am, employees) || formatProjectPerson(project.am) || "—"} />
      <Field
        label="Bắt đầu"
        value={project.startDate ? convertToVietnameseFormat(project.startDate) : "—"}
      />
    </>
  );
};

const ReorderedDesktopDetailGrid: React.FC<{ project: IProject }> = ({ project }) => (
  <div
    style={{
      display: "grid",
      gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
      gap: 12,
      padding: 16,
      background: "#ffffff",
    }}
  >
    <DetailTile
      label="Cập nhật gần nhất"
      value={project.modifiedAt ? convertToVietnameseFormat(project.modifiedAt) : "—"}
    />
    <DetailTile label="Kết quả dự án" value={<ProjectStatusBadge kind="result" label={project.statusTitle} />} />
    <DetailTile label="Giai đoạn" value={<ProjectStatusBadge kind="phase" label={project.milestoneTitle} />} />
    <DetailTile label="Phụ trách" value={project.leaderName || "—"} />
    <DetailTile label="Khách hàng" value={<CustomerHighlight value={project.customer} />} />
    <DetailTile label="Ngân sách" value={<BudgetHighlight value={project.budget} />} />
    {project.memberNames && project.memberNames.length > 0 && (
      <DetailTile label="Thành viên" value={project.memberNames.join(", ")} fullWidth />
    )}
    {project.technologyTitles && project.technologyTitles.length > 0 && (
      <DetailTile label="Công nghệ" value={project.technologyTitles.join(", ")} fullWidth />
    )}
  </div>
);

const ProjectDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const ctx = useProjectContext();
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();
  const isMobile = useIsMobile();

  const [project, setProject] = React.useState<IProject | undefined>();
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [activeTab, setActiveTab] = React.useState("detail");
  const [syncSearching, setSyncSearching] = React.useState(false);
  const [syncSaving, setSyncSaving] = React.useState(false);
  const [syncDialogOpen, setSyncDialogOpen] = React.useState(false);
  const [syncCandidates, setSyncCandidates] = React.useState<IAPCProject[]>([]);
  const [timelineSteps, setTimelineSteps] = React.useState<ISyncTimelineStep[]>([]);
  const [syncError, setSyncError] = React.useState<string | null>(null);
  const [liveCodeStatus, setLiveCodeStatus] = React.useState<IAPCProjectCode | null>(null);
  const [isLoadingTimeline, setIsLoadingTimeline] = React.useState(false);
  const [employees, setEmployees] = React.useState<{ id: number; name: string; email: string }[]>([]);
  const canUseProjectSync = ctx.isManager;

  const handleBack = React.useCallback(() => {
    const state = location.state as { fromProjectList?: boolean; fromReports?: boolean } | null;
    if (state?.fromReports) {
      navigate("/reports", { state: { highlightProjectId: project?.id } });
    } else {
      navigate("/projects", { state: { highlightProjectId: project?.id } });
    }
  }, [navigate, location.state, project?.id]);

  React.useEffect(() => {
    const deptRepo = new DepartmentRepository(ctx.context);
    deptRepo.getAllEmployees()
      .then((data) => setEmployees(data))
      .catch((err) => console.error("Failed to load employees for AM lookup in DetailPage", err));
  }, [ctx.context]);

  React.useEffect(() => {
    if (!id) return;

    setLoading(true);
    ctx.service
      .getById(parseInt(id, 10), ctx.currentUser.email ?? "")
      .then((loadedProject) => {
        setProject(loadedProject);
        if (!loadedProject) {
          setError("Không tìm thấy dự án hoặc bạn không có quyền truy cập.");
        }
      })
      .catch(() => setError("Lỗi khi tải dự án."))
      .finally(() => setLoading(false));
  }, [ctx.service, id]);

  React.useEffect(() => {
    if (!project?.title) return;

    const currentLabel = (location.state as { breadcrumbLabel?: string } | null)?.breadcrumbLabel;
    if (currentLabel !== project.title) {
      navigate(location.pathname, {
        replace: true,
        state: { ...(location.state as object), breadcrumbLabel: project.title },
      });
    }
  }, [location.pathname, location.state, navigate, project?.title]);

  React.useEffect(() => {
    const canShowSyncTab = canUseProjectSync && (isMobile || project?.isSyncedFromPMS);
    if (activeTab === "sync" && !canShowSyncTab) {
      setActiveTab("detail");
    }
  }, [activeTab, canUseProjectSync, isMobile, project?.isSyncedFromPMS]);

  React.useEffect(() => {
    let cancelled = false;

    const loadSyncState = async () => {
      if (!canUseProjectSync || !project?.isSyncedFromPMS) {
        setLiveCodeStatus(null);
        setTimelineSteps([]);
        return;
      }

      setIsLoadingTimeline(true);
      try {
        const codeStatus = await ctx.syncService.getProjectCodeStatus(project);
        const apcProject = await ctx.syncService.getApcProject(project, codeStatus);

        if (cancelled) return;

        setLiveCodeStatus(codeStatus);
        setTimelineSteps(ctx.syncService.buildTimeline(project, apcProject, codeStatus));
        setSyncError(null);
      } catch {
        if (cancelled) return;

        setLiveCodeStatus(null);
        setTimelineSteps([]);
        setSyncError("Không thể tải tiến trình đồng bộ.");
      } finally {
        if (!cancelled) setIsLoadingTimeline(false);
      }
    };

    void loadSyncState();

    return () => {
      cancelled = true;
    };
  }, [canUseProjectSync, ctx.syncService, project]);

  const canEdit = project ? ctx.canEditProject(project) : false;
  const syncStatusDisplay = getSyncStatusDisplay(project);
  const trackingToken = project ? getProjectTrackingToken(project) : undefined;
  const officialProjectCode = project?.projectCode || liveCodeStatus?.code?.trim() || undefined;
  const canOpenFollowDialog =
    !!project &&
    canUseProjectSync &&
    (!project.isSyncedFromPMS || project.syncCodeStatus !== "Approved");

  const displayTabs = React.useMemo(() => {
    const baseTabs = [...TABS];
    if (canUseProjectSync && project?.isSyncedFromPMS) {
      baseTabs.push({ id: "sync", label: "Tiến trình đồng bộ" });
    }
    return baseTabs;
  }, [canUseProjectSync, project?.isSyncedFromPMS]);

  // ── Mobile Báo cáo tab state ──────────────────────────────────────────────
  const canViewReport = ctx.isManager || ctx.isUnitManager;

  // ── Báo cáo tab state ──────────────────────────────────────────────
  const [mobileReports, setMobileReports] = React.useState<IWorklog[]>([]);
  const [mobileReportsLoading, setMobileReportsLoading] = React.useState(false);
  const mobileReportWeekRefs = React.useRef<Record<string, HTMLDivElement | null>>({});

  const mobileReportWeekGroups = React.useMemo(
    () => groupReportsByWeek(mobileReports),
    [mobileReports],
  );

  const mobileReportScrollTargetWeekKey = React.useMemo(
    () => getReportWeekScrollTarget(
      mobileReportWeekGroups,
      ctx.timeFilterMode,
      ctx.currentWeek,
      ctx.currentYear,
      ctx.currentMonth,
      ctx.currentQuarter,
    ),
    [
      mobileReportWeekGroups,
      ctx.timeFilterMode,
      ctx.currentWeek,
      ctx.currentYear,
      ctx.currentMonth,
      ctx.currentQuarter,
    ],
  );

  // Auto-scroll to target week on mobile report tab activation
  React.useEffect(() => {
    if (
      !isMobile ||
      activeTab !== "report" ||
      mobileReportsLoading ||
      !mobileReportScrollTargetWeekKey
    ) {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      const el = mobileReportWeekRefs.current[mobileReportScrollTargetWeekKey];
      if (el) {
        const scrollAncestors = getScrollableAncestors(el);
        const container = scrollAncestors[0];
        const stickyHeaderHeight = 90; // Mobile sticky header is ~85px

        if (container) {
          const containerRect = container.getBoundingClientRect();
          const elRect = el.getBoundingClientRect();
          const relativeTop = elRect.top - containerRect.top + container.scrollTop;
          container.scrollTo({
            top: relativeTop - stickyHeaderHeight,
            behavior: "smooth",
          });
        } else {
          const elRect = el.getBoundingClientRect();
          const absoluteTop = elRect.top + window.pageYOffset;
          window.scrollTo({
            top: absoluteTop - stickyHeaderHeight,
            behavior: "smooth",
          });
        }

        // Highlight header elements inside the week group
        const headerEl = el.firstElementChild as HTMLElement;
        if (headerEl) {
          headerEl.style.transition = "background-color 0.3s ease, border-color 0.3s ease";
          const originalBg = headerEl.style.background || "";
          const originalBorder = headerEl.style.borderColor || "";
          
          headerEl.style.background = "#eff6ff";
          headerEl.style.borderColor = "#93c5fd";
          headerEl.style.color = "#1d4ed8";
          
          const resetTimer = setTimeout(() => {
            headerEl.style.background = originalBg;
            headerEl.style.borderColor = originalBorder;
            headerEl.style.color = "";
          }, 1500);
          return () => clearTimeout(resetTimer);
        }
      }
    }, 250);

    return () => window.clearTimeout(timeoutId);
  }, [
    isMobile,
    activeTab,
    mobileReportsLoading,
    mobileReportScrollTargetWeekKey,
  ]);

  const mobileTabsWithReport = React.useMemo(() => {
    const tabs: TabItem[] = [{ id: "detail", label: "Chi tiết" }];
    if (canViewReport) {
      tabs.push(MOBILE_REPORT_TAB);
    }
    tabs.push({ id: "history", label: "Lịch sử" });
    if (canUseProjectSync && project?.isSyncedFromPMS) {
      tabs.push(MOBILE_SYNC_TAB);
    }
    return tabs;
  }, [canViewReport, canUseProjectSync, project?.isSyncedFromPMS]);

  React.useEffect(() => {
    if (!isMobile || !canViewReport || activeTab !== "report" || !project) return;
    let cancelled = false;

    setMobileReportsLoading(true);
    ctx.worklogRepo.getByProjectId(project.id)
      .then((logs) => {
        if (cancelled) return;
        let filtered = logs;
        const isLeaderOfProject = project.leaderEmail?.toLowerCase() === ctx.currentUser.email.toLowerCase();
        const isCreatorOfProject = project.authorEmail?.toLowerCase() === ctx.currentUser.email.toLowerCase();
        if (ctx.isUnitManager && !ctx.isManager && !isLeaderOfProject && !isCreatorOfProject && ctx.deptEmails && ctx.deptEmails.length > 0) {
          const lower = ctx.deptEmails.map((e) => e.toLowerCase());
          filtered = filtered.filter((l) => lower.includes(l.employeeEmail.toLowerCase()));
        }
        setMobileReports(filtered);
      })
      .catch(() => { if (!cancelled) setMobileReports([]); })
      .finally(() => { if (!cancelled) setMobileReportsLoading(false); });

    return () => { cancelled = true; };
  }, [isMobile, canViewReport, activeTab, project, ctx]);

  const openFollowDialog = React.useCallback(async () => {
    if (!project) return;

    setSyncError(null);
    setSyncSearching(true);
    try {
      const candidates = await ctx.syncService.findCandidates(project);
      setSyncCandidates(candidates);
      setSyncDialogOpen(true);
    } catch (err: any) {
      setSyncError(err?.message || "Không thể tìm kiếm dự án APC.");
    } finally {
      setSyncSearching(false);
    }
  }, [ctx.syncService, project]);

  const handleFollowConfirm = React.useCallback(
    async (selected: IAPCProject) => {
      if (!project) return;

      setSyncDialogOpen(false);
      setSyncSaving(true);
      setSyncError(null);

      try {
        const followFn =
          ctx.service.followProject?.bind(ctx.service) ||
          ctx.service.syncProject?.bind(ctx.service);
        const isReselect = !!project.syncReference;

        if (!followFn) {
          throw new Error("Follow action is not available.");
        }

        const updatedProject = await followFn(
          project.id,
          selected.projectId,
          isReselect
            ? `Cập nhật dự án theo dõi APC: ${selected.projectName} (${selected.projectId})`
            : `Theo dõi dự án APC: ${selected.projectName} (${selected.projectId})`,
          selected.projectName,
        );

        setProject(updatedProject);
        ctx.updateProjectInList(updatedProject.id, updatedProject);
        setActiveTab("sync");
      } catch {
        setSyncError("Không thể lưu theo dõi dự án. Vui lòng thử lại.");
      } finally {
        setSyncSaving(false);
      }
    },
    [ctx, project],
  );

  // ── Mobile layout ─────────────────────────────────────────────────────────
  if (isMobile) {
    return (
      <DataLoader loading={loading} loadingMessage="Đang tải dự án..." showBackButton={false}>
        <div style={mobilePageStyle}>
          <InlineAlert type="error" message={error} />

          {project && (
            <>
              {/* ── Mobile sticky header: Quay lại + tên dự án ── */}
              <div style={{
                position: "sticky", top: 56, zIndex: 20,
                backgroundColor: "#fff",
                borderBottom: "1px solid #e5e7eb",
              }}>
                {/* Back row */}
                <div style={{
                  display: "flex", alignItems: "center", gap: 10,
                  padding: "10px 16px 0",
                }}>
                  <BackButton label="Quay lại" onClick={handleBack} />
                  <span style={{
                    fontSize: 15, fontWeight: 700, color: "#111827",
                    whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis",
                    flex: 1,
                  }}>
                    {project.title}
                  </span>
                </div>

                {/* Tab bar */}
                <TabBar
                  tabs={mobileTabsWithReport}
                  activeId={activeTab}
                  onChange={setActiveTab}
                />
              </div>

              {/* ── Tab content ── */}
              <div style={{ overflowY: "auto" }}>
                {/* Tab Chi tiết */}
                {activeTab === "detail" && (
                  <div style={{ backgroundColor: "#fff", margin: "12px", borderRadius: 12, border: "1px solid #e5e7eb", overflow: "hidden" }}>
                    {/* Card header */}
                    <div style={{ padding: "12px 16px", borderBottom: "1px solid #f3f4f6", backgroundColor: "#f9fafb" }}>
                      <p style={{ margin: "0 0 2px", fontSize: 11, color: "#9ca3af", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.04em" }}>Tên dự án</p>
                      <p style={{ margin: 0, fontSize: 15, fontWeight: 700, color: "#111827" }}>{project.title}</p>
                    </div>
                    <ReorderedMobileDetailTab
                      project={project}
                      officialProjectCode={officialProjectCode}
                      employees={employees}
                    />
                  </div>
                )}

                {/* Tab Lịch sử */}
                {activeTab === "history" && (
                  <div style={{ margin: "12px" }}>
                    <HistoryTimeline histories={project.histories || []} compact />
                  </div>
                )}

                {/* Tab Báo cáo — Mobile (Manager / UnitManager only) */}
                {activeTab === "report" && canViewReport && (
                  <div style={{ margin: "12px" }}>
                    {mobileReportsLoading ? (
                      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: "40px 0", gap: 12, color: "#6b7280" }}>
                        <Icon iconName="Sync" style={{ fontSize: 28, animation: "spin 1s linear infinite" }} />
                        <span style={{ fontSize: 13 }}>Đang tải báo cáo...</span>
                      </div>
                    ) : mobileReports.length === 0 ? (
                      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: "40px 0", gap: 12, color: "#9ca3af" }}>
                        <Icon iconName="ReportDocument" style={{ fontSize: 36, display: "block" }} />
                        <span style={{ fontSize: 14, fontWeight: 500 }}>Chưa có báo cáo nào cho dự án này.</span>
                      </div>
                    ) : (
                      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                        {/* Summary row */}
                        <div style={{ display: "flex", gap: 10, marginBottom: 4 }}>
                          <span style={{ fontSize: 12, fontWeight: 600, background: "#f3f4f6", border: "1px solid #e5e7eb", borderRadius: 8, padding: "4px 10px", color: "#374151" }}>
                            {mobileReports.length} báo cáo
                          </span>
                          <span style={{ fontSize: 12, fontWeight: 600, background: mobileReports.filter(r => r.risk && r.risk.trim()).length > 0 ? "#fff7ed" : "#f0fdf4", border: `1px solid ${mobileReports.filter(r => r.risk && r.risk.trim()).length > 0 ? "#fed7aa" : "#bbf7d0"}`, borderRadius: 8, padding: "4px 10px", color: mobileReports.filter(r => r.risk && r.risk.trim()).length > 0 ? "#ea580c" : "#15803d" }}>
                            {mobileReports.filter(r => r.risk && r.risk.trim()).length} rủi ro
                          </span>
                        </div>

                        {mobileReportWeekGroups.map((weekGroup: IReportWeekGroup) => {
                          const isScrollTarget = weekGroup.weekKey === mobileReportScrollTargetWeekKey;
                          return (
                            <div
                              key={weekGroup.weekKey}
                              ref={(el) => { mobileReportWeekRefs.current[weekGroup.weekKey] = el; }}
                              style={{ scrollMarginTop: 100, display: "flex", flexDirection: "column", gap: 10 }}
                            >
                              {/* Week header */}
                              <div
                                style={{
                                  padding: "6px 12px",
                                  borderRadius: 8,
                                  border: "1px solid #e5e7eb",
                                  fontSize: 13,
                                  fontWeight: 700,
                                  background: isScrollTarget ? "#eff6ff" : "#f9fafb",
                                  borderColor: isScrollTarget ? "#93c5fd" : "#e5e7eb",
                                  color: isScrollTarget ? "#1d4ed8" : "#374151",
                                  transition: "all 0.3s ease",
                                }}
                              >
                                {weekGroup.weekLabel}
                              </div>

                              {/* Reports for this week */}
                              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                                {weekGroup.reports.map((report: IWorklog) => (
                                  <div
                                    key={report.id}
                                    style={{
                                      background: "#fff", border: "1px solid #e5e7eb",
                                      borderRadius: 10, padding: 14,
                                      boxShadow: "0 1px 3px rgba(0,0,0,0.05)",
                                    }}
                                  >
                                    {/* Header */}
                                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8, flexWrap: "wrap", gap: 6 }}>
                                      <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                                        {report.effort > 0 && (
                                          <span style={{ fontSize: 12, fontWeight: 600, background: "#f3f4f6", border: "1px solid #e5e7eb", borderRadius: 999, padding: "1px 8px", color: "#374151" }}>
                                            {formatEffortWithDayUnit(report.effort)}
                                          </span>
                                        )}
                                      </div>
                                      <span style={{ fontSize: 12, color: "#6b7280", fontWeight: 500 }}>{report.employeeName}</span>
                                    </div>
                                    {/* Phase and Status Tag Badges */}
                                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 10 }}>
                                      {report.phaseTitle && (
                                        <span style={{
                                          fontSize: 11, fontWeight: 600, background: "#f3f4f6", border: "1px solid #e5e7eb",
                                          borderRadius: 6, padding: "2px 8px", color: "#4b5563",
                                          display: "inline-flex", alignItems: "center", gap: 4
                                        }}>
                                          <Icon iconName="ProgressRingDots" style={{ fontSize: 10 }} />
                                          {report.phaseTitle}
                                        </span>
                                      )}
                                      {report.statusTitle && (
                                        <span style={{
                                          fontSize: 11, fontWeight: 600, background: "#ecfdf5", border: "1px solid #a7f3d0",
                                          borderRadius: 6, padding: "2px 8px", color: "#047857",
                                          display: "inline-flex", alignItems: "center", gap: 4
                                        }}>
                                          <Icon iconName="CheckMark" style={{ fontSize: 10 }} />
                                          {report.statusTitle}
                                        </span>
                                      )}
                                    </div>
                                    {/* Fields */}
                                    <div style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: 13 }}>
                                      {report.description && (
                                        <div style={{ background: "#f0f9ff", color: "#0c4a6e", borderLeft: "3px solid #0ea5e9", padding: "8px 10px", borderRadius: 6, fontSize: 12, whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
                                          <strong style={{ display: "block", marginBottom: 3, fontSize: 11 }}>Công việc thực hiện:</strong>
                                          {report.description}
                                        </div>
                                      )}
                                      {report.risk && (
                                        <div style={{ background: "#fef2f2", color: "#991b1b", borderLeft: "3px solid #ef4444", padding: "8px 10px", borderRadius: 6, fontSize: 12, whiteSpace: "pre-wrap" }}>
                                          <strong style={{ display: "block", marginBottom: 3, fontSize: 11 }}>⚠️ Rủi ro:</strong>
                                          {report.risk}
                                        </div>
                                      )}
                                      {report.nextPlan && (
                                        <div style={{ background: "#f9fafb", borderLeft: "3px solid #d1d5db", padding: "8px 10px", borderRadius: 6, fontSize: 12 }}>
                                          <strong style={{ color: "#374151", display: "block", marginBottom: 3, fontSize: 11 }}>⏭ Kế hoạch tới:</strong>
                                          {report.nextPlan}
                                        </div>
                                      )}
                                      {report.recommendation && (
                                        <div style={{ background: "#faf5ff", color: "#6b21a8", borderLeft: "3px solid #a855f7", padding: "8px 10px", borderRadius: 6, fontSize: 12 }}>
                                          <strong style={{ display: "block", marginBottom: 3, fontSize: 11 }}>💡 Đề xuất / kiến nghị:</strong>
                                          {report.recommendation}
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* Tab Đồng bộ — Mobile specific */}
                {activeTab === "sync" && (
                  <div style={{ backgroundColor: "#fff", margin: "12px", borderRadius: 12, border: "1px solid #e5e7eb", overflow: "hidden" }}>
                    <div style={{ padding: "16px" }}>
                      <p style={{
                        margin: "0 0 12px",
                        fontSize: 11, fontWeight: 700, textTransform: "uppercase",
                        letterSpacing: "0.05em", color: "#9ca3af",
                      }}>
                        Tiến trình đồng bộ
                      </p>

                      {/* Token info (hiện khi đã theo dõi) */}
                      {trackingToken && (
                        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 14, flexWrap: "wrap" }}>
                          <div>
                            <p style={{ margin: "0 0 4px", fontSize: 12, color: "#6b7280", fontWeight: 500 }}>Token đang theo dõi</p>
                            <code style={{
                              fontSize: 12, background: "#f3f4f6",
                              padding: "2px 8px", borderRadius: 4, color: "#374151",
                            }}>
                              {trackingToken}
                            </code>
                          </div>
                          {officialProjectCode && officialProjectCode !== trackingToken && (
                            <div>
                              <p style={{ margin: "0 0 4px", fontSize: 12, color: "#6b7280", fontWeight: 500 }}>Mã Công Ty chính thức</p>
                              <span style={{ fontSize: 13, fontWeight: 700, color: "#059669" }}>{officialProjectCode}</span>
                            </div>
                          )}
                          {!officialProjectCode && (
                            <SyncStatusBadge status={project.syncCodeStatus ?? "none"} />
                          )}
                        </div>
                      )}

                      {syncError && (
                        <div style={{ marginBottom: 12 }}>
                          <InlineAlert type="error" message={syncError} />
                        </div>
                      )}

                      {/* Timeline */}
                      {isLoadingTimeline ? (
                        <Spinner label="Đang kiểm tra..." />
                      ) : (
                        <SyncTimeline
                          steps={timelineSteps}
                          direction="vertical"
                          placeholderSteps={!officialProjectCode ? [
                            "Liên kết với dự án APC",
                            "Chờ BU phê duyệt",
                            "Chờ BOD phê duyệt",
                            "Cấp mã dự án chính thức",
                          ] : undefined}
                        />
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* ── Mobile FAB: Sửa ── */}
              {canEdit && (
                <button
                  type="button"
                  onClick={() => navigate(`/projects/edit/${project.id}`)}
                  title="Sửa dự án"
                  style={{
                    position: "fixed",
                    bottom: 24,
                    right: 20,
                    width: 52,
                    height: 52,
                    borderRadius: "50%",
                    background: "#006aad",
                    border: "none",
                    boxShadow: "0 4px 16px rgba(0,106,173,0.40), 0 2px 6px rgba(0,0,0,0.18)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    cursor: "pointer",
                    zIndex: 100,
                  }}
                >
                  <Icon iconName="Edit" style={{ fontSize: 20, color: "#fff" }} />
                </button>
              )}

              {/* ── Mobile: Nút Bật/Chọn lại theo dõi ── */}
              {canOpenFollowDialog && activeTab === "sync" && (
                <div style={{ position: "fixed", bottom: 88, right: 20, zIndex: 100 }}>
                  <button
                    id="btn-follow-project-mobile"
                    type="button"
                    style={{
                      background: "#fff",
                      border: "1px solid #006aad",
                      color: "#006aad",
                      borderRadius: 24,
                      padding: "10px 18px",
                      fontSize: 13,
                      fontWeight: 600,
                      display: "flex",
                      alignItems: "center",
                      gap: 6,
                      boxShadow: "0 2px 8px rgba(0,106,173,0.25)",
                      cursor: "pointer",
                      whiteSpace: "nowrap",
                    }}
                    onClick={openFollowDialog}
                    disabled={syncSearching}
                  >
                    {syncSearching ? <Spinner size={1} /> : <Icon iconName="Sync" />}
                    {syncSearching ? "Đang tìm..." : (project.isSyncedFromPMS ? "Chọn lại dự án" : "Bật theo dõi")}
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        {/* ── Follow Dialog ── */}
        {syncDialogOpen && project && (
          <SyncConfirmDialog
            amName={project.am || ""}
            bu={project.businessUnitCode || ""}
            customer={project.customer || ""}
            candidates={syncCandidates}
            onCancel={() => setSyncDialogOpen(false)}
            onConfirm={handleFollowConfirm}
          />
        )}
      </DataLoader>
    );
  }

  // ── Desktop layout ────────────────────────────────────────────────────────
  return (
    <DataLoader
      loading={loading}
      loadingMessage="Đang tải dự án..."
      showBackButton={false}
    >
      <div style={pageStyle}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginBottom: 20,
          }}
        >
          <BackButton label="Quay lại" onClick={handleBack} />

          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            {project && canOpenFollowDialog && (
              <button
                type="button"
                className={formControlStyles.buttonSecondary}
                style={{ minWidth: 140, whiteSpace: "nowrap" }}
                disabled={syncSearching || syncSaving}
                onClick={openFollowDialog}
              >
                <Icon iconName="Sync" style={{ marginRight: 6, fontSize: 12 }} />
                {syncSearching
                  ? "Đang tìm..."
                  : project.isSyncedFromPMS
                    ? "Chọn lại dự án theo dõi"
                    : "Bật theo dõi"}
              </button>
            )}

            {canEdit && project && (
              <button
                type="button"
                className={formControlStyles.buttonPrimary}
                style={{ whiteSpace: "nowrap" }}
                onClick={() => navigate(`/projects/edit/${project.id}`)}
              >
                <Icon iconName="Edit" style={{ marginRight: 6 }} />
                Sửa
              </button>
            )}
          </div>
        </div>

        <InlineAlert type="error" message={error} />

        {project && (
          <div
            style={{
              display: "flex",
              gap: 24,
              marginTop: 16,
              alignItems: "flex-start",
            }}
          >
            <div
              style={{
                width: 280,
                flexShrink: 0,
                backgroundColor: "#fff",
                border: "1px solid #e5e7eb",
                borderRadius: 8,
                padding: 20,
              }}
            >
              <p
                style={{
                  margin: "0 0 16px",
                  color: "#111827",
                  fontSize: 15,
                  fontWeight: 800,
                  lineHeight: 1.35,
                }}
              >
                Thông tin chính
              </p>
              <ReorderedDesktopSidebar
                project={project}
                officialProjectCode={officialProjectCode}
                employees={employees}
              />
            </div>

            <div style={{ flex: 1, minWidth: 0 }}>
              <div
                style={{
                  backgroundColor: "#fff",
                  border: "1px solid #e5e7eb",
                  borderRadius: 8,
                  overflow: "hidden",
                }}
              >
                <div
                  style={{
                    borderBottom: "1px solid #e5e7eb",
                    backgroundColor: "#f9fafb",
                  }}
                >
                  <TabBar
                    tabs={displayTabs}
                    activeId={activeTab}
                    onChange={setActiveTab}
                  />
                </div>

                <div style={{ padding: 0 }}>
                  {activeTab === "detail" && (
                    <ReorderedDesktopDetailGrid project={project} />
                  )}

                  {activeTab === "history" && (
                    <div style={{ padding: 24, maxHeight: 500, overflowY: "auto" }}>
                      <HistoryTimeline histories={project.histories || []} />
                    </div>
                  )}

                  {activeTab === "sync" && (
                    <div style={{ padding: "16px 24px" }}>
                      {/* Token info header – đồng nhất với mobile */}
                      {trackingToken && (
                        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16, flexWrap: "wrap" }}>
                          <div>
                            <p style={{ margin: "0 0 4px", fontSize: 12, color: "#6b7280", fontWeight: 500 }}>Token đang theo dõi</p>
                            <code style={{ fontSize: 13, background: "#f3f4f6", padding: "3px 8px", borderRadius: 4, color: "#374151" }}>
                              {trackingToken}
                            </code>
                          </div>
                          {officialProjectCode && officialProjectCode !== trackingToken && (
                            <div>
                              <p style={{ margin: "0 0 4px", fontSize: 12, color: "#6b7280", fontWeight: 500 }}>Mã Công Ty chính thức</p>
                              <span style={{ fontSize: 14, fontWeight: 700, color: "#059669" }}>{officialProjectCode}</span>
                            </div>
                          )}
                          {!officialProjectCode && (
                            <div>
                              <p style={{ margin: "0 0 4px", fontSize: 12, color: "#6b7280", fontWeight: 500 }}>Trạng thái đồng bộ</p>
                              <SyncStatusBadge status={project.syncCodeStatus ?? "none"} />
                            </div>
                          )}
                        </div>
                      )}

                      {syncError && (
                        <div style={{ marginBottom: 16 }}>
                          <InlineAlert type="error" message={syncError} />
                        </div>
                      )}

                      {/* Timeline */}
                      {isLoadingTimeline ? (
                        <Spinner label="Đang kiểm tra trạng thái APC..." />
                      ) : (
                        <SyncTimeline
                          steps={timelineSteps}
                          direction="horizontal"
                          placeholderSteps={!officialProjectCode ? [
                            "Liên kết với dự án APC",
                            "Chờ BU phê duyệt",
                            "Chờ BOD phê duyệt",
                            "Cấp mã dự án chính thức",
                          ] : undefined}
                        />
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {syncDialogOpen && project && (
        <SyncConfirmDialog
          amName={project.am || ""}
          bu={project.businessUnitCode || ""}
          customer={project.customer || ""}
          candidates={syncCandidates}
          onCancel={() => setSyncDialogOpen(false)}
          onConfirm={handleFollowConfirm}
        />
      )}
    </DataLoader>
  );
};

export default ProjectDetailPage;

