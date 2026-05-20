import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import type { IProject } from "../../../models/IProject";
import type { IWorklog } from "@features/reports/models/IWorklog";
import { getProjectTrackingToken } from "../../../utils/projectDisplay";
import { formatProjectPerson } from "../../../utils/projectPeople";
import { convertToVietnameseFormat } from "@core/helper";
import { getWeekRange } from "@features/reports/services/WeekHelper";
import type { ProjectTimeFilterMode } from "../../../viewmodels/useProjectListVM";

// ── Shared Types ──────────────────────────────────────────────────────────────

export interface IHistoryEventGroup {
  dateKey: string;
  dateLabel: string;
  events: import("../../../models/IProject").IProjectHistoryEvent[];
}

export interface IHistoryWeekGroup {
  weekKey: string;
  weekLabel: string;
  days: IHistoryEventGroup[];
}

export interface IReportWeekGroup {
  weekKey: string;
  weekLabel: string;
  reports: IWorklog[];
}

// ── Badge & Field shared components ──────────────────────────────────────────

export const ProjectPanelField: React.FC<{
  label: string;
  value: React.ReactNode;
  fullWidth?: boolean;
  className?: string;
  fieldClassName?: string;
  labelClassName?: string;
  valueClassName?: string;
}> = ({ label, value, fullWidth, className, fieldClassName, labelClassName, valueClassName }) => (
  <div className={`${fieldClassName || ""} ${fullWidth ? (className || "") : ""}`}>
    <span className={labelClassName || ""}>{label}</span>
    <div className={valueClassName || ""}>{value || "—"}</div>
  </div>
);

export const ProjectPanelBadge: React.FC<{
  children: React.ReactNode;
  tone?: "blue" | "green" | "amber" | "gray";
  blueClass: string;
  greenClass: string;
  amberClass: string;
  grayClass: string;
  baseClass: string;
}> = ({ children, tone = "gray", blueClass, greenClass, amberClass, grayClass, baseClass }) => {
  const toneClass =
    tone === "blue" ? blueClass
      : tone === "green" ? greenClass
        : tone === "amber" ? amberClass
          : grayClass;

  return (
    <span className={`${baseClass} ${toneClass}`}>
      {children || "—"}
    </span>
  );
};

// ── Sync badge helpers ────────────────────────────────────────────────────────

export function getProjectSyncBadge(project: IProject): {
  label: string;
  tone: "blue" | "green" | "amber" | "gray";
  iconName: string;
} {
  if (project.syncCodeStatus === "Approved" && project.projectCode) {
    return { label: "Đã đồng bộ", tone: "green", iconName: "CompletedSolid" };
  }
  if (
    project.syncCodeStatus === "PendingBUApproval" ||
    project.syncCodeStatus === "PendingBODApproval"
  ) {
    return { label: "Chờ xác nhận", tone: "amber", iconName: "Clock" };
  }
  if (project.isSyncedFromPMS) {
    return { label: "Đang theo dõi", tone: "blue", iconName: "Sync" };
  }
  return { label: "Chưa đồng bộ", tone: "gray", iconName: "CircleRing" };
}

export function getPanelSyncStatusLabel(project?: IProject, officialProjectCode?: string): string {
  if (!project?.isSyncedFromPMS) return "Chưa đồng bộ";
  if (officialProjectCode) return "Đã đồng bộ";
  if (
    project.syncCodeStatus === "PendingBUApproval" ||
    project.syncCodeStatus === "PendingBODApproval"
  ) {
    return "Chờ xác nhận";
  }
  return "Đang theo dõi";
}

// ── Date / Budget formatters ──────────────────────────────────────────────────

export function formatPanelDate(value?: string): string {
  if (!value) return "—";
  const converted = convertToVietnameseFormat(value);
  if (converted) return converted;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleDateString("vi-VN");
}

export function formatPanelBudget(value?: number): string {
  return typeof value === "number" ? `${value.toLocaleString("vi-VN")}\u00a0VND` : "—";
}

// ── History grouping helpers ──────────────────────────────────────────────────

export function getMondayOfDate(d: Date): Date {
  const date = new Date(d);
  const day = date.getDay() || 7;
  date.setDate(date.getDate() - day + 1);
  date.setHours(0, 0, 0, 0);
  return date;
}

export function groupHistoryEventsByWeek(
  histories: import("../../../models/IProject").IProjectHistoryEvent[],
  weeksOffset: number,
): { groups: IHistoryWeekGroup[]; hasMore: boolean } {
  const todayMonday = getMondayOfDate(new Date());
  const cutoffDate = new Date(todayMonday);
  cutoffDate.setDate(cutoffDate.getDate() - weeksOffset * 7);

  const filtered = histories.filter((evt) => new Date(evt.timestamp) >= cutoffDate);
  const hasMore = histories.some((evt) => new Date(evt.timestamp) < cutoffDate);

  const weekMap = new Map<string, IHistoryWeekGroup>();
  const groups: IHistoryWeekGroup[] = [];

  [...filtered]
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
    .forEach((evt) => {
      const date = new Date(evt.timestamp);
      const evtMonday = getMondayOfDate(date);
      const evtFriday = new Date(evtMonday);
      evtFriday.setDate(evtFriday.getDate() + 4);

      const fmt = (d: Date) =>
        `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;

      const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
      const dayNum = d.getUTCDay() || 7;
      d.setUTCDate(d.getUTCDate() + 4 - dayNum);
      const year = d.getUTCFullYear();
      const week = Math.ceil(
        ((d.getTime() - new Date(Date.UTC(year, 0, 1)).getTime()) / 86400000 + 1) / 7,
      );
      const weekKey = `${year}-W${String(week).padStart(2, "0")}`;

      let weekGroup = weekMap.get(weekKey);
      if (!weekGroup) {
        weekGroup = {
          weekKey,
          weekLabel: `Tuần ${week}/${year} (${fmt(evtMonday)} - ${fmt(evtFriday)})`,
          days: [],
        };
        weekMap.set(weekKey, weekGroup);
        groups.push(weekGroup);
      }

      const dateKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
      let dayGroup = weekGroup.days.find((day) => day.dateKey === dateKey);
      if (!dayGroup) {
        const dateLabel = date.toLocaleDateString("vi-VN", {
          weekday: "long",
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
        });
        dayGroup = { dateKey, dateLabel, events: [] };
        weekGroup.days.push(dayGroup);
      }
      dayGroup.events.push(evt);
    });

  return { groups, hasMore };
}

// ── Report grouping helpers ───────────────────────────────────────────────────

export function groupReportsByWeek(reports: IWorklog[]): IReportWeekGroup[] {
  const groups: IReportWeekGroup[] = [];
  const map = new Map<string, IReportWeekGroup>();

  [...reports]
    .sort((a, b) => {
      if (a.year !== b.year) return b.year - a.year;
      if (a.week !== b.week) return b.week - a.week;
      return (
        new Date(b.modifiedAt || b.createdAt).getTime() -
        new Date(a.modifiedAt || a.createdAt).getTime()
      );
    })
    .forEach((evt) => {
      const weekKey = `${evt.year}-W${String(evt.week).padStart(2, "0")}`;
      let group = map.get(weekKey);
      if (!group) {
        const monday = getMondayOfDate(new Date(evt.year, 0, 1 + (evt.week - 1) * 7));
        const friday = new Date(monday);
        friday.setDate(monday.getDate() + 4);
        const fmt = (d: Date) =>
          `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
        const weekLabel = `Tuần ${evt.week}/${evt.year} (${fmt(monday)} - ${fmt(friday)})`;

        group = { weekKey, weekLabel, reports: [] };
        map.set(weekKey, group);
        groups.push(group);
      }
      group.reports.push(evt);
    });

  return groups;
}

export function formatReportWeekKey(week: number, year: number): string {
  return `${year}-W${String(week).padStart(2, "0")}`;
}

function rangesOverlap(startA: Date, endA: Date, startB: Date, endB: Date): boolean {
  return startA <= endB && endA >= startB;
}

export function getReportWeekScrollTarget(
  groups: IReportWeekGroup[],
  mode: ProjectTimeFilterMode,
  week: number,
  year: number,
  month: number,
  quarter: number,
): string | undefined {
  if (groups.length === 0) return undefined;

  if (mode === "week") {
    const weekKey = formatReportWeekKey(week, year);
    return groups.some((group) => group.weekKey === weekKey) ? weekKey : undefined;
  }

  if (mode === "year") {
    return groups.find((group) => group.reports.some((report) => report.year === year))?.weekKey;
  }

  const rangeStart =
    mode === "month"
      ? new Date(year, month - 1, 1, 0, 0, 0, 0)
      : new Date(year, (quarter - 1) * 3, 1, 0, 0, 0, 0);
  const rangeEnd =
    mode === "month"
      ? new Date(year, month, 0, 23, 59, 59, 999)
      : new Date(year, quarter * 3, 0, 23, 59, 59, 999);

  return groups.find((group) => {
    const report = group.reports[0];
    if (!report) return false;
    const reportWeekRange = getWeekRange(report.week, report.year);
    const weekStart = new Date(reportWeekRange.start);
    weekStart.setHours(0, 0, 0, 0);
    const weekEnd = new Date(reportWeekRange.end);
    weekEnd.setDate(weekEnd.getDate() + 2);
    weekEnd.setHours(23, 59, 59, 999);
    return rangesOverlap(weekStart, weekEnd, rangeStart, rangeEnd);
  })?.weekKey;
}

// ── History action helpers ────────────────────────────────────────────────────

export function getHistoryActionIcon(action: string): string {
  const text = action.toLocaleLowerCase("vi-VN");
  if (text.includes("xóa") || text.includes("xoá")) return "Delete";
  if (text.includes("tạo")) return "Add";
  if (text.includes("cập nhật")) return "Edit";
  if (text.includes("đồng bộ") || text.includes("theo dõi")) return "Sync";
  return "History";
}

// ── Column View helpers ───────────────────────────────────────────────────────

export interface IColumnCell {
  weekKey: string;
  weekLabel: string;
  reports: IWorklog[];
  totalEffort: number;
}

export interface IEmployeeColumn {
  email: string;
  name: string;
  weeks: IColumnCell[];
}

/** Chuyển danh sách worklog phẳng thành ma trận cột-nhân sự × hàng-tuần */
export function buildColumnView(reports: IWorklog[]): {
  columns: IEmployeeColumn[];
  weekKeys: string[];
  weekLabels: Record<string, string>;
} {
  if (reports.length === 0) return { columns: [], weekKeys: [], weekLabels: {} };

  // 1. Tập hợp các tuần duy nhất (đã sort giảm dần)
  const weekSet = new Map<string, string>(); // weekKey → weekLabel
  [...reports]
    .sort((a, b) => (b.year !== a.year ? b.year - a.year : b.week - a.week))
    .forEach((r) => {
      const weekKey = `${r.year}-W${String(r.week).padStart(2, "0")}`;
      if (!weekSet.has(weekKey)) {
        const monday = getMondayOfDate(new Date(r.year, 0, 1 + (r.week - 1) * 7));
        const friday = new Date(monday);
        friday.setDate(monday.getDate() + 4);
        const fmt = (d: Date) =>
          `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
        weekSet.set(weekKey, `T${r.week}/${r.year} (${fmt(monday)}–${fmt(friday)})`);
      }
    });

  const weekKeys = Array.from(weekSet.keys());
  const weekLabels: Record<string, string> = {};
  weekSet.forEach((val, key) => {
    weekLabels[key] = val;
  });

  // 2. Tập hợp nhân sự duy nhất (giữ thứ tự xuất hiện đầu tiên)
  const employeeMap = new Map<string, string>(); // email → displayName
  reports.forEach((r) => {
    if (!employeeMap.has(r.employeeEmail)) {
      employeeMap.set(r.employeeEmail, r.employeeName || r.employeeEmail);
    }
  });

  // 3. Xây dựng index: Map<`email|weekKey`, IWorklog[]>
  const cellMap = new Map<string, IWorklog[]>();
  reports.forEach((r) => {
    const weekKey = `${r.year}-W${String(r.week).padStart(2, "0")}`;
    const key = `${r.employeeEmail}|${weekKey}`;
    const existing = cellMap.get(key);
    if (existing) {
      existing.push(r);
    } else {
      cellMap.set(key, [r]);
    }
  });

  // 4. Lắp ráp cột
  const columns: IEmployeeColumn[] = [];
  employeeMap.forEach((name, email) => {
    const weeks: IColumnCell[] = weekKeys.map((weekKey) => {
      const cellReports = cellMap.get(`${email}|${weekKey}`) ?? [];
      return {
        weekKey,
        weekLabel: weekLabels[weekKey],
        reports: cellReports,
        totalEffort: cellReports.reduce((sum, r) => sum + (r.effort ?? 0), 0),
      };
    });
    columns.push({ email, name, weeks });
  });

  return { columns, weekKeys, weekLabels };
}
