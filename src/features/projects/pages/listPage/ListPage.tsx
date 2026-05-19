import * as React from "react";
import { useNavigate } from "react-router-dom";
import { Icon } from "@fluentui/react/lib/Icon";
import { Callout, DirectionalHint } from "@fluentui/react/lib/Callout";
import { useProjectContext } from "../../context/ProjectContext";
import type { ProjectTimeFilterMode } from "../../viewmodels/useProjectListVM";
import type { IProject, IProjectHistoryEvent } from "../../models/IProject";
import type { IWorklog } from "@features/reports/models/IWorklog";
import DataTable, { type Column } from "@core/ui/table/DataTable";
import { SidePanel } from "@core/ui/SidePanel";
import TabBar, { type TabItem } from "@core/ui/tabs/Tab";
import {
  formControlStyles,
  InlineAlert,
  DataLoader,
  usePagination,
  PaginationControls,
  DropdownField,
  useToast,
} from "@core/ui";
import { DeleteButton, EditButton, ViewButton } from "@core/ui/buttons";
import { useDebounce, useIsMobile } from "@core/hooks";
import { convertToVietnameseFormat, formatEffortWithDayUnit } from "@core/helper";
import { ProjectMembersCell } from "../../components/ProjectMembersCell/ProjectMembersCell";
import { ProjectMobileCard } from "../../components/ProjectMobileCard/ProjectMobileCard";
import SyncConfirmDialog from "../../components/SyncConfirmDialog/SyncConfirmDialog";
import SyncTimeline from "../../components/SyncTimeline/SyncTimeline";
import WeekSelector from "@features/reports/components/WeekSelector/WeekSelector";
import { getWeekRange } from "@features/reports/services/WeekHelper";
import type { IAPCProject, IAPCProjectCode } from "../../models/IApcProject";
import type { ISyncTimelineStep } from "../../services/SyncService";
import { SRMRole } from "@core/repositories/DepartmentRepository";
import { getProjectTrackingToken } from "../../utils/projectDisplay";
import { formatProjectPerson } from "../../utils/projectPeople";
import styles from "./ListPage.module.scss";



// ── Helpers ─────────────────────────────────────────────────────────────────

interface IProjectFilters {
  milestone: string;
  status: string;
  budget: string;
  bu: string;
  am: string;
  leader: string;
  member: string;
  customer: string;
}

interface IHistoryEventGroup {
  dateKey: string;
  dateLabel: string;
  events: IProjectHistoryEvent[];
}

type ProjectPanelTabId = "detail" | "history" | "sync" | "report";

const PROJECT_PANEL_BASE_TABS: TabItem[] = [
  { id: "detail", label: "Chi tiết dự án" },
  { id: "history", label: "Lịch sử" },
];

const PROJECT_PANEL_DETAIL_TAB: TabItem =  { id: "detail", label: "Chi tiết dự án" };
const PROJECT_PANEL_HISTORY_TAB: TabItem = { id: "history", label: "Lịch sử" };
const PROJECT_PANEL_SYNC_TAB: TabItem = { id: "sync", label: "Đồng bộ" };
const PROJECT_PANEL_REPORT_TAB: TabItem = { id: "report", label: "Báo cáo" };

const SYNC_PLACEHOLDER_STEPS = [
  "Liên kết với dự án APC",
  "Chờ BU phê duyệt",
  "Chờ BOD phê duyệt",
  "Cấp mã dự án chính thức",
];

const EMPTY_FILTERS: IProjectFilters = {
  milestone: "",
  status: "",
  budget: "",
  bu: "",
  am: "",
  leader: "",
  member: "",
  customer: "",
};

const PROJECT_LIST_RETURN_STATE_KEY = "srm.projects.listReturnState";
const PROJECT_LIST_HIGHLIGHT_DURATION_MS = 3200;

interface IProjectListReturnState {
  projectId: number;
  savedAt: number;
  windowScrollX: number;
  windowScrollY: number;
  ancestorScrolls: IScrollPosition[];
  tableScrollTop: number;
  tableScrollLeft: number;
  currentPage: number;
  pageSize: number;
  localSearch: string;
  projectSearchOpen: boolean;
  filters: IProjectFilters;
  timeFilterMode: ProjectTimeFilterMode;
  currentWeek: number;
  currentYear: number;
  currentMonth: number;
  currentQuarter: number;
}

interface IScrollPosition {
  top: number;
  left: number;
}

function normalizeProjectFilters(value?: Partial<IProjectFilters> | null): IProjectFilters {
  return {
    ...EMPTY_FILTERS,
    ...(value || {}),
  };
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

function getScrollableAncestorPositions(element: HTMLElement | null): IScrollPosition[] {
  return getScrollableAncestors(element).map((ancestor) => ({
    top: ancestor.scrollTop,
    left: ancestor.scrollLeft,
  }));
}

function restoreScrollableAncestorPositions(
  element: HTMLElement | null,
  positions: IScrollPosition[],
): void {
  if (!positions.length) return;

  getScrollableAncestors(element).forEach((ancestor, index) => {
    const position = positions[index];
    if (!position) return;

    ancestor.scrollTop = position.top;
    ancestor.scrollLeft = position.left;
  });
}

function readProjectListReturnState(): IProjectListReturnState | null {
  if (typeof window === "undefined") return null;

  try {
    const raw = window.sessionStorage.getItem(PROJECT_LIST_RETURN_STATE_KEY);
    if (!raw) return null;

    const parsed = JSON.parse(raw) as Partial<IProjectListReturnState>;
    if (typeof parsed.projectId !== "number") return null;

    return {
      projectId: parsed.projectId,
      savedAt: typeof parsed.savedAt === "number" ? parsed.savedAt : Date.now(),
      windowScrollX: typeof parsed.windowScrollX === "number" ? parsed.windowScrollX : 0,
      windowScrollY: typeof parsed.windowScrollY === "number" ? parsed.windowScrollY : 0,
      ancestorScrolls: Array.isArray(parsed.ancestorScrolls)
        ? parsed.ancestorScrolls.map((position) => ({
            top: typeof position?.top === "number" ? position.top : 0,
            left: typeof position?.left === "number" ? position.left : 0,
          }))
        : [],
      tableScrollTop: typeof parsed.tableScrollTop === "number" ? parsed.tableScrollTop : 0,
      tableScrollLeft: typeof parsed.tableScrollLeft === "number" ? parsed.tableScrollLeft : 0,
      currentPage: typeof parsed.currentPage === "number" ? parsed.currentPage : 1,
      pageSize: typeof parsed.pageSize === "number" ? parsed.pageSize : 10,
      localSearch: typeof parsed.localSearch === "string" ? parsed.localSearch : "",
      projectSearchOpen: Boolean(parsed.projectSearchOpen || parsed.localSearch),
      filters: normalizeProjectFilters(parsed.filters),
      timeFilterMode: parsed.timeFilterMode || "year",
      currentWeek: typeof parsed.currentWeek === "number" ? parsed.currentWeek : getISOWeekNumber(new Date()),
      currentYear: typeof parsed.currentYear === "number" ? parsed.currentYear : new Date().getFullYear(),
      currentMonth: typeof parsed.currentMonth === "number" ? parsed.currentMonth : new Date().getMonth() + 1,
      currentQuarter: typeof parsed.currentQuarter === "number" ? parsed.currentQuarter : Math.floor(new Date().getMonth() / 3) + 1,
    };
  } catch {
    return null;
  }
}

function writeProjectListReturnState(state: IProjectListReturnState): void {
  if (typeof window === "undefined") return;

  try {
    window.sessionStorage.setItem(PROJECT_LIST_RETURN_STATE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage failures; navigation should still work.
  }
}

function clearProjectListReturnState(): void {
  if (typeof window === "undefined") return;

  try {
    window.sessionStorage.removeItem(PROJECT_LIST_RETURN_STATE_KEY);
  } catch {
    // Ignore storage failures.
  }
}

const QUICK_TIME_MODE_OPTIONS: { value: ProjectTimeFilterMode; label: string }[] = [
  { value: "week", label: "Tuần" },
  { value: "month", label: "Tháng" },
  { value: "quarter", label: "Quý" },
  { value: "year", label: "Năm" },
];

const MONTH_OPTIONS = Array.from({ length: 12 }, (_, index) => ({
  value: index + 1,
  label: `Tháng ${index + 1}`,
}));

const QUARTER_OPTIONS = [
  { value: 1, label: "Quý 1" },
  { value: 2, label: "Quý 2" },
  { value: 3, label: "Quý 3" },
  { value: 4, label: "Quý 4" },
];

function getHistoryActionIcon(action: string): string {
  const text = action.toLocaleLowerCase("vi-VN");

  if (text.includes("xóa") || text.includes("xoá")) return "Delete";
  if (text.includes("tạo")) return "Add";
  if (text.includes("cập nhật")) return "Edit";
  if (text.includes("đồng bộ") || text.includes("theo dõi")) return "Sync";

  return "History";
}

function getHistoryActionToneClass(action: string): string {
  const text = action.toLocaleLowerCase("vi-VN");

  if (text.includes("xóa") || text.includes("xoá")) return styles.historyEventIconDanger;
  if (text.includes("tạo")) return styles.historyEventIconSuccess;
  if (text.includes("đồng bộ") || text.includes("theo dõi")) return styles.historyEventIconInfo;

  return styles.historyEventIconNeutral;
}

interface IHistoryEventGroup {
  dateKey: string;
  dateLabel: string;
  events: IProjectHistoryEvent[];
}

interface IHistoryWeekGroup {
  weekKey: string;
  weekLabel: string;
  days: IHistoryEventGroup[];
}

function getMondayOfDate(d: Date): Date {
  const date = new Date(d);
  const day = date.getDay() || 7;
  date.setDate(date.getDate() - day + 1);
  date.setHours(0, 0, 0, 0);
  return date;
}

function groupHistoryEventsByWeek(
  histories: IProjectHistoryEvent[],
  weeksOffset: number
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
      
      const fmt = (d: Date) => `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
      
      const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
      const dayNum = d.getUTCDay() || 7;
      d.setUTCDate(d.getUTCDate() + 4 - dayNum);
      const year = d.getUTCFullYear();
      const week = Math.ceil(((d.getTime() - new Date(Date.UTC(year, 0, 1)).getTime()) / 86400000 + 1) / 7);

      const weekKey = `${year}-W${String(week).padStart(2, "0")}`;
      
      let weekGroup = weekMap.get(weekKey);
      if (!weekGroup) {
        weekGroup = {
          weekKey,
          weekLabel: `Tuần ${week}/${year} (${fmt(evtMonday)} - ${fmt(evtFriday)})`,
          days: []
        };
        weekMap.set(weekKey, weekGroup);
        groups.push(weekGroup);
      }

      const dateKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
      let dayGroup = weekGroup.days.find(d => d.dateKey === dateKey);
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

interface IReportWeekGroup {
  weekKey: string;
  weekLabel: string;
  reports: IWorklog[];
}

function groupReportsByWeek(reports: IWorklog[]): IReportWeekGroup[] {
  const groups: IReportWeekGroup[] = [];
  const map = new Map<string, IReportWeekGroup>();

  [...reports]
    .sort((a, b) => {
      if (a.year !== b.year) return b.year - a.year;
      if (a.week !== b.week) return b.week - a.week;
      return new Date(b.modifiedAt || b.createdAt).getTime() - new Date(a.modifiedAt || a.createdAt).getTime();
    })
    .forEach((evt) => {
      const weekKey = `${evt.year}-W${String(evt.week).padStart(2, "0")}`;
      let group = map.get(weekKey);
      if (!group) {
        const monday = getMondayOfDate(new Date(evt.year, 0, 1 + (evt.week - 1) * 7));
        const friday = new Date(monday);
        friday.setDate(monday.getDate() + 4);
        const fmt = (d: Date) => `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
        const weekLabel = `Tuần ${evt.week}/${evt.year} (${fmt(monday)} - ${fmt(friday)})`;
        
        group = { weekKey, weekLabel, reports: [] };
        map.set(weekKey, group);
        groups.push(group);
      }
      group.reports.push(evt);
    });

  return groups;
}

function formatReportWeekKey(week: number, year: number): string {
  return `${year}-W${String(week).padStart(2, "0")}`;
}

function rangesOverlap(startA: Date, endA: Date, startB: Date, endB: Date): boolean {
  return startA <= endB && endA >= startB;
}

function getReportWeekScrollTarget(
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

  const rangeStart = mode === "month"
    ? new Date(year, month - 1, 1, 0, 0, 0, 0)
    : new Date(year, (quarter - 1) * 3, 1, 0, 0, 0, 0);
  const rangeEnd = mode === "month"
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

function getISOWeekNumber(d: Date): number {
  const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  return Math.ceil(((date.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

function isPendingSyncProject(project: IProject): boolean {
  return (
    project.isSyncedFromPMS &&
    (project.syncCodeStatus === "PendingBUApproval" ||
      project.syncCodeStatus === "PendingBODApproval")
  );
}

function formatPanelDate(value?: string): string {
  if (!value) return "—";
  const converted = convertToVietnameseFormat(value);
  if (converted) return converted;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleDateString("vi-VN");
}

function formatPanelBudget(value?: number): string {
  return typeof value === "number" ? `${value.toLocaleString("vi-VN")}\u00a0VND` : "—";
}

function getPanelSyncStatusLabel(project?: IProject, officialProjectCode?: string): string {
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

function getProjectSyncBadge(project: IProject): {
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

function getProjectSyncBadgeToneClass(tone: "blue" | "green" | "amber" | "gray"): string {
  if (tone === "green") return styles.projectSyncBadgeGreen;
  if (tone === "amber") return styles.projectSyncBadgeAmber;
  if (tone === "blue") return styles.projectSyncBadgeBlue;
  return styles.projectSyncBadgeGray;
}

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
    <span className={`${styles.projectPanelBadge} ${toneClass}`}>
      {children || "—"}
    </span>
  );
};

const ProjectCodeSummaryCell: React.FC<{
  project: IProject;
  onOpenProject: (project: IProject) => void;
}> = ({ project, onOpenProject }) => {
  const syncBadge = getProjectSyncBadge(project);
  const trackingToken = getProjectTrackingToken(project);
  const primaryCode = project.projectCode || project.internalCode || trackingToken;
  const secondaryCode =
    primaryCode === project.projectCode
      ? project.internalCode
      : project.projectCode || trackingToken;
  const secondaryLabel =
    secondaryCode === project.internalCode
      ? "Nội bộ"
      : secondaryCode === project.projectCode
        ? "Công Ty"
        : "Theo dõi";

  return (
    <div className={styles.projectCodeSummaryCell}>
      <div className={styles.projectCodeSummaryMain}>
        <button
          type="button"
          className={styles.internalCodeLink}
          onClick={(event) => {
            event.stopPropagation();
            onOpenProject(project);
          }}
          title={`Xem thông tin ${primaryCode || "dự án"}`}
        >
          {primaryCode || "—"}
        </button>
      </div>
      <div className={styles.projectCodeSummaryMeta}>
        <span
          className={`${styles.projectSyncBadge} ${getProjectSyncBadgeToneClass(syncBadge.tone)}`}
          title={syncBadge.label}
          aria-label={syncBadge.label}
        >
          <Icon iconName={syncBadge.iconName} className={styles.projectSyncBadgeIcon} />
          {syncBadge.label}
        </span>
        {secondaryCode && secondaryCode !== primaryCode && (
          <span className={styles.projectSecondaryCode}>{secondaryLabel}: {secondaryCode}</span>
        )}
      </div>
    </div>
  );
};

const ProjectPanelCodeSummary: React.FC<{
  project: IProject;
  officialCode?: string;
}> = ({ project, officialCode }) => {
  const syncBadge = getProjectSyncBadge({
    ...project,
    projectCode: officialCode || project.projectCode,
  });
  const trackingToken = getProjectTrackingToken(project);
  const primaryCode = officialCode || project.internalCode || trackingToken || "—";
  const primaryCodeType = officialCode ? "Mã Công Ty" : project.internalCode ? "Mã nội bộ" : "Token theo dõi";

  return (
    <div className={styles.projectPanelCodeSummary}>
      <div className={styles.projectPanelCodeSummaryHeader}>
        <div className={styles.projectPanelPrimaryCode}>
          <span className={styles.projectPanelCodeType}>{primaryCodeType}</span>
          <span className={styles.projectPanelCodeSummaryTitle}>{primaryCode}</span>
        </div>
        <ProjectPanelBadge tone={syncBadge.tone}>
          <Icon iconName={syncBadge.iconName} className={styles.projectPanelBadgeIcon} />
          {syncBadge.label}
        </ProjectPanelBadge>
      </div>
      <div className={styles.projectPanelCodeRows}>
        {primaryCodeType !== "Mã nội bộ" && (
          <span>Mã nội bộ: {project.internalCode || "Chưa có"}</span>
        )}
        {primaryCodeType !== "Mã Công Ty" && (
          <span>Mã Công Ty: {officialCode || "Chưa có"}</span>
        )}
        {trackingToken && trackingToken !== officialCode && (
          <span>Token theo dõi: {trackingToken}</span>
        )}
      </div>
    </div>
  );
};

// ── Main page ─────────────────────────────────────────────────────────────────
const ProjectListPage: React.FC = () => {
  const ctx = useProjectContext();
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const toast = useToast();
  const initialReturnStateRef = React.useRef<IProjectListReturnState | null>(readProjectListReturnState());
  const listPageRootRef = React.useRef<HTMLDivElement | null>(null);
  const projectTableScrollRef = React.useRef<HTMLDivElement | null>(null);
  const hasRestoredTimeFilterRef = React.useRef(false);
  const hasRestoredListReturnRef = React.useRef(false);

  // â”€â”€ Search & filter state â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const [localSearch, setLocalSearch] = React.useState(() => initialReturnStateRef.current?.localSearch ?? "");
  const [projectSearchOpen, setProjectSearchOpen] = React.useState(
    () => Boolean(initialReturnStateRef.current?.projectSearchOpen || initialReturnStateRef.current?.localSearch?.trim()),
  );
  const projectSearchInputRef = React.useRef<HTMLInputElement>(null);
  const debouncedSearch = useDebounce(localSearch, 250);
  const isProjectSearchActive = projectSearchOpen || !!localSearch.trim();

  const [filters, setFilters] = React.useState<IProjectFilters>(
    () => normalizeProjectFilters(initialReturnStateRef.current?.filters),
  );
  const [highlightedProjectId, setHighlightedProjectId] = React.useState<number | null>(null);

  const [pendingFilters, setPendingFilters] = React.useState(filters);
  const [filterCalloutOpen, setFilterCalloutOpen] = React.useState(false);
  const filterBtnRef = React.useRef<HTMLButtonElement>(null);

  const activeFilterCount = React.useMemo(() => { let count = 0; const fieldKeys: (keyof IProjectFilters)[] = ['milestone', 'status', 'budget', 'bu', 'am', 'leader', 'member', 'customer']; for (const key of fieldKeys) { if (filters[key]) count++; } return count; }, [filters]); const hasAnyFilter = activeFilterCount > 0;

  React.useEffect(() => {
    if (projectSearchOpen) {
      projectSearchInputRef.current?.focus();
    }
  }, [projectSearchOpen]);

  React.useEffect(() => {
    if (hasRestoredTimeFilterRef.current) return;
    const returnState = initialReturnStateRef.current;
    if (!returnState) return;

    hasRestoredTimeFilterRef.current = true;
    ctx.setTimeFilterMode(returnState.timeFilterMode);
    ctx.setCurrentWeek(returnState.currentWeek);
    ctx.setCurrentYear(returnState.currentYear);
    ctx.setCurrentMonth(returnState.currentMonth);
    ctx.setCurrentQuarter(returnState.currentQuarter);
  }, [
    ctx.setCurrentMonth,
    ctx.setCurrentQuarter,
    ctx.setCurrentWeek,
    ctx.setCurrentYear,
    ctx.setTimeFilterMode,
  ]);

  const renderQuickTimeControls = React.useCallback(() => {
    return (
      <div className={styles.timeFilterControls}>
        <select
          className={styles.timeFilterSelect}
          value={ctx.timeFilterMode}
          onChange={(event) => ctx.setTimeFilterMode(event.target.value as ProjectTimeFilterMode)}
          aria-label="Kiểu lọc thời gian"
        >
          {QUICK_TIME_MODE_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>

        {ctx.timeFilterMode === "week" && (
          <WeekSelector
            week={ctx.currentWeek}
            year={ctx.currentYear}
            onChange={(week, year) => {
              ctx.setCurrentWeek(week);
              ctx.setCurrentYear(year);
            }}
          />
        )}

        {ctx.timeFilterMode === "month" && (
          <select
            className={styles.timeFilterSelect}
            value={ctx.currentMonth}
            onChange={(event) => ctx.setCurrentMonth(Number(event.target.value))}
            aria-label="Chọn tháng"
          >
            {MONTH_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        )}

        {ctx.timeFilterMode === "quarter" && (
          <select
            className={styles.timeFilterSelect}
            value={ctx.currentQuarter}
            onChange={(event) => ctx.setCurrentQuarter(Number(event.target.value))}
            aria-label="Chọn quý"
          >
            {QUARTER_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        )}

        {ctx.timeFilterMode !== "week" && (
          <input
            className={styles.timeFilterYear}
            type="number"
            min="2000"
            max="2100"
            value={ctx.currentYear}
            onChange={(event) => {
              if (!event.target.value) return;
              const year = Number(event.target.value);
              if (Number.isFinite(year)) ctx.setCurrentYear(year);
            }}
            aria-label="Chọn năm"
          />
        )}
      </div>
    );
  }, [ctx, ctx.setTimeFilterMode]);

  React.useEffect(() => {
    ctx.setSearchTerm(debouncedSearch);
  }, [debouncedSearch, ctx.setSearchTerm]);

  // ── History side panel state ──────────────────────────────────────────────
  const [historyPanelProject, setHistoryPanelProject] = React.useState<IProject | null>(null);
  const [projectPanelActiveTab, setProjectPanelActiveTab] = React.useState<ProjectPanelTabId>("detail");
  const [historyWeeksOffset, setHistoryWeeksOffset] = React.useState<number>(1);
  const [projectPanelTimelineSteps, setProjectPanelTimelineSteps] = React.useState<ISyncTimelineStep[]>([]);
  const [projectPanelLiveCodeStatus, setProjectPanelLiveCodeStatus] = React.useState<IAPCProjectCode | null>(null);
  const [projectPanelSyncLoading, setProjectPanelSyncLoading] = React.useState(false);
  const [projectPanelSyncError, setProjectPanelSyncError] = React.useState<string | null>(null);

  // ── Sync dialog state (Mobile) ───────────────────────────────────────────
  const [syncDialogProject, setSyncDialogProject] = React.useState<IProject | null>(null);
  const [syncCandidates, setSyncCandidates] = React.useState<IAPCProject[]>([]);
  const [isSyncSearching, setIsSyncSearching] = React.useState(false);
  const [isSyncConfirming, setIsSyncConfirming] = React.useState(false);

  const isManager = ctx.scopeInfo?.role === SRMRole.Manager;
  const canUseProjectSync = isManager;
  const canViewReport = ctx.isManager || ctx.isUnitManager;
  const projectPanelTabs = React.useMemo(() => {
    let tabs = [];
    tabs.push(PROJECT_PANEL_DETAIL_TAB);
    if (canViewReport) tabs.push(PROJECT_PANEL_REPORT_TAB);
    if (canUseProjectSync) tabs.push(PROJECT_PANEL_SYNC_TAB);
    tabs.push(PROJECT_PANEL_HISTORY_TAB);
    return tabs;
  }, [canUseProjectSync, canViewReport]);

  const openProjectPanel = React.useCallback((project: IProject) => {
    setHistoryPanelProject(project);
    setProjectPanelActiveTab("detail");
    setHistoryWeeksOffset(1);
    setProjectPanelTimelineSteps([]);
    setProjectPanelLiveCodeStatus(null);
    setProjectPanelSyncError(null);
  }, []);

  const closeProjectPanel = React.useCallback(() => {
    setHistoryPanelProject(null);
    setProjectPanelActiveTab("detail");
    setHistoryWeeksOffset(1);
    setProjectPanelTimelineSteps([]);
    setProjectPanelLiveCodeStatus(null);
    setProjectPanelSyncError(null);
    setProjectPanelSyncLoading(false);
  }, []);

  React.useEffect(() => {
    if (!canUseProjectSync && projectPanelActiveTab === "sync") {
      setProjectPanelActiveTab("detail");
    }
  }, [canUseProjectSync, projectPanelActiveTab]);

  // ── Project Report tab state ─────────────────────────────────────────────
  const [projectReports, setProjectReports] = React.useState<IWorklog[]>([]);
  const [projectReportsLoading, setProjectReportsLoading] = React.useState(false);
  const [projectReportsProjectId, setProjectReportsProjectId] = React.useState<number | null>(null);
  const reportWeekRefs = React.useRef<Record<string, HTMLDivElement | null>>({});

  React.useEffect(() => {
    if (projectPanelActiveTab === "report" && historyPanelProject) {
      let cancelled = false;
      const projectId = historyPanelProject.id;

      setProjectReportsLoading(true);
      setProjectReportsProjectId(null);
      setProjectReports([]);
      reportWeekRefs.current = {};

      ctx.worklogRepo.getByProjectId(projectId)
        .then(logs => {
          let filtered = logs;

          if (ctx.isUnitManager && !ctx.isManager && ctx.deptEmails && ctx.deptEmails.length > 0) {
            const lowerEmails = ctx.deptEmails.map(e => e.toLowerCase());
            filtered = filtered.filter(l => lowerEmails.includes(l.employeeEmail.toLowerCase()));
          }
          
          if (cancelled) return;
          setProjectReports(filtered);
          setProjectReportsProjectId(projectId);
        })
        .finally(() => {
          if (!cancelled) setProjectReportsLoading(false);
        });

      return () => { cancelled = true; };
    }
  }, [projectPanelActiveTab, historyPanelProject, ctx.worklogRepo, ctx.isUnitManager, ctx.isManager, ctx.deptEmails]);

  const projectReportWeekGroups = React.useMemo(
    () => groupReportsByWeek(projectReports),
    [projectReports],
  );

  const projectReportScrollTargetWeekKey = React.useMemo(
    () => getReportWeekScrollTarget(
      projectReportWeekGroups,
      ctx.timeFilterMode,
      ctx.currentWeek,
      ctx.currentYear,
      ctx.currentMonth,
      ctx.currentQuarter,
    ),
    [
      projectReportWeekGroups,
      ctx.timeFilterMode,
      ctx.currentWeek,
      ctx.currentYear,
      ctx.currentMonth,
      ctx.currentQuarter,
    ],
  );

  React.useEffect(() => {
    if (
      projectPanelActiveTab !== "report" ||
      projectReportsLoading ||
      projectReportsProjectId !== historyPanelProject?.id ||
      !projectReportScrollTargetWeekKey
    ) {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      reportWeekRefs.current[projectReportScrollTargetWeekKey]?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }, 100);

    return () => window.clearTimeout(timeoutId);
  }, [
    projectPanelActiveTab,
    projectReportsLoading,
    projectReportsProjectId,
    historyPanelProject?.id,
    projectReportScrollTargetWeekKey,
  ]);

  const handleSyncClick = React.useCallback(async (project: IProject) => {
    if (!canUseProjectSync) return;
    setSyncDialogProject(project);
    setIsSyncSearching(true);
    try {
      const results = await ctx.syncService.findCandidates(project);
      setSyncCandidates(results);
    } catch {
      toast.error("Không thể tìm kiếm dự án APC.");
      setSyncDialogProject(null);
    } finally {
      setIsSyncSearching(false);
    }
  }, [canUseProjectSync, ctx.syncService, toast]);

  const handleSyncConfirm = React.useCallback(async (selected: IAPCProject) => {
    if (!syncDialogProject) return;
    setIsSyncConfirming(true);
    try {
      const isReselect = !!syncDialogProject.syncReference;
      const followFn = ctx.service.followProject?.bind(ctx.service) || ctx.service.syncProject?.bind(ctx.service);
      const updated = await followFn(
        syncDialogProject.id,
        selected.projectId,
        isReselect ? `Cập nhật dự án theo dõi APC: ${selected.projectName} (${selected.projectId})` : `Theo dõi dự án APC: ${selected.projectName} (${selected.projectId})`,
        selected.projectName,
      );
      ctx.updateProjectInList(updated.id, updated);
      setHistoryPanelProject((current) => (current?.id === updated.id ? updated : current));
      setProjectPanelActiveTab("sync");
      setSyncDialogProject(null);
      toast.success(isReselect ? "Đã cập nhật dự án theo dõi." : "Đã bật theo dõi dự án thành công.");
    } catch (err: any) {
      toast.error(err?.message ?? "Có lỗi xảy ra, vui lòng thử lại.");
    } finally {
      setIsSyncConfirming(false);
    }
  }, [syncDialogProject, ctx, toast]);

  React.useEffect(() => {
    let cancelled = false;

    const loadProjectPanelSyncState = async () => {
      if (!canUseProjectSync || !historyPanelProject || projectPanelActiveTab !== "sync") return;

      setProjectPanelSyncError(null);
      if (!historyPanelProject.isSyncedFromPMS) {
        setProjectPanelLiveCodeStatus(null);
        setProjectPanelTimelineSteps([]);
        return;
      }

      setProjectPanelSyncLoading(true);
      try {
        const codeStatus = await ctx.syncService.getProjectCodeStatus(historyPanelProject);
        const apcProject = await ctx.syncService.getApcProject(historyPanelProject, codeStatus);

        if (cancelled) return;
        setProjectPanelLiveCodeStatus(codeStatus);
        setProjectPanelTimelineSteps(ctx.syncService.buildTimeline(historyPanelProject, apcProject, codeStatus));
      } catch {
        if (cancelled) return;
        setProjectPanelLiveCodeStatus(null);
        setProjectPanelTimelineSteps([]);
        setProjectPanelSyncError("Không thể tải tiến trình đồng bộ.");
      } finally {
        if (!cancelled) setProjectPanelSyncLoading(false);
      }
    };

    void loadProjectPanelSyncState();

    return () => {
      cancelled = true;
    };
  }, [canUseProjectSync, ctx.syncService, historyPanelProject, projectPanelActiveTab]);

  const projectPanelTrackingToken = historyPanelProject
    ? getProjectTrackingToken(historyPanelProject)
    : undefined;
  const projectPanelOfficialCode =
    historyPanelProject?.projectCode ||
    projectPanelLiveCodeStatus?.code?.trim() ||
    undefined;
  const projectPanelHeaderCode = projectPanelOfficialCode || historyPanelProject?.internalCode;
  const projectPanelHeaderCodeLabel = "Mã dự án";
  const canFollowProjectFromPanel =
    !!historyPanelProject &&
    canUseProjectSync &&
    (!historyPanelProject.isSyncedFromPMS ||
      historyPanelProject.syncCodeStatus !== "Approved");

  const getProjectRowStyle = React.useCallback(
    (project: IProject): React.CSSProperties | undefined =>
      highlightedProjectId === project.id
        ? {
            backgroundColor: "#eff6ff",
            boxShadow: "inset 3px 0 0 #006aad",
            transition: "background-color 0.2s ease, box-shadow 0.2s ease",
          }
        : isPendingSyncProject(project)
          ? { backgroundColor: "#eff6ff" }
          : undefined,
    [highlightedProjectId],
  );

  // ── BU options from data ──────────────────────────────────────────────────
  const buOptions = React.useMemo(() => {
    const codes = new Set(ctx.filteredProjects.map((p) => p.businessUnitCode).filter(Boolean));
    return [
      { value: "", label: "Tất cả BU" },
      ...Array.from(codes).sort().map((c) => ({ value: c, label: c })),
    ];
  }, [ctx.filteredProjects]);

  // ── Milestone options from data ───────────────────────────────────────────
  const milestoneOptions = React.useMemo(() => {
    const titles = new Set(
      ctx.filteredProjects.map((p) => p.milestoneTitle || "").filter(Boolean),
    );
    return [
      { value: "", label: "Tất cả giai đoạn" },
      ...Array.from(titles).sort().map((t) => ({ value: t, label: t })),
    ];
  }, [ctx.filteredProjects]);

  // ── Status options ────────────────────────────────────────────────────────
  const statusOptions = React.useMemo(() => {
    const titles = new Set(
      ctx.filteredProjects.map((p) => p.statusTitle || "").filter(Boolean),
    );
    return [
      { value: "", label: "Tất cả kết quả dự án" },
      ...Array.from(titles).sort().map((t) => ({ value: t, label: t })),
    ];
  }, [ctx.filteredProjects]);

  // ── Customer options ──────────────────────────────────────────────────────
  const customerOptions = React.useMemo(() => {
    const titles = new Set(
      ctx.filteredProjects.map((p) => p.customer || "").filter(Boolean),
    );
    return [
      { value: "", label: "Tất cả khách hàng" },
      ...Array.from(titles).sort().map((t) => ({ value: t, label: t })),
    ];
  }, [ctx.filteredProjects]);

  // ── AM, Leader, Member options ────────────────────────────────────────────
  const amOptions = React.useMemo(() => {
    const titles = Array.from(
      new Set(ctx.filteredProjects.map((p) => p.am || "").filter(Boolean)),
    )
      .sort()
      .map((value) => ({
        value,
        label: formatProjectPerson(value) || value,
      }));

    return [{ value: "", label: "Tất cả AM" }, ...titles];
  }, [ctx.filteredProjects]);

  const leaderOptions = React.useMemo(() => {
    const titles = new Set(ctx.filteredProjects.map((p) => p.leaderName || "").filter(Boolean));
    return [{ value: "", label: "Tất cả người phụ trách" }, ...Array.from(titles).sort().map((t) => ({ value: t, label: t }))];
  }, [ctx.filteredProjects]);

  const memberOptions = React.useMemo(() => {
    const titles = new Set(ctx.filteredProjects.flatMap((p) => p.memberNames || []).filter(Boolean));
    return [{ value: "", label: "Tất cả thành viên" }, ...Array.from(titles).sort().map((t) => ({ value: t, label: t }))];
  }, [ctx.filteredProjects]);

  // ── Local filter after VM search ──────────────────────────────────────────
  const localFiltered = React.useMemo(() => {
    let items = ctx.filteredProjects;
    if (filters.bu) items = items.filter((p) => p.businessUnitCode === filters.bu);
    if (filters.milestone) items = items.filter((p) => p.milestoneTitle === filters.milestone);
    if (filters.status) items = items.filter((p) => p.statusTitle === filters.status);
    if (filters.budget) items = items.filter((p) => String(p.budget ?? "") === filters.budget);
    if (filters.customer) items = items.filter((p) => p.customer === filters.customer);
    if (filters.am) items = items.filter((p) => p.am === filters.am);
    if (filters.leader) items = items.filter((p) => p.leaderName === filters.leader);
    if (filters.member) items = items.filter((p) => p.memberNames?.includes(filters.member));

    // Mặc định sort theo ngày cập nhật mới nhất trước
    items = [...items].sort((a, b) => {
      const dateA = a.modifiedAt ? new Date(a.modifiedAt).getTime() : 0;
      const dateB = b.modifiedAt ? new Date(b.modifiedAt).getTime() : 0;
      return dateB - dateA;
    });

    return items;
  }, [ctx.filteredProjects, filters]);

  // ── Pagination ────────────────────────────────────────────────────────────
  const { paginatedItems, currentPage, totalPages, pageSize, setCurrentPage, setPageSize } =
    usePagination(localFiltered, 50, [debouncedSearch, filters]);

  // ── Loading states ────────────────────────────────────────────────────────
  const hasData = ctx.filteredProjects.length > 0;
  const isFirstLoad = ctx.loading && !hasData;

  const saveReturnState = React.useCallback(
    (projectId: number = -1) => {
      const tableScroll = projectTableScrollRef.current;

      writeProjectListReturnState({
        projectId,
        savedAt: Date.now(),
        windowScrollX: typeof window !== "undefined" ? window.scrollX : 0,
        windowScrollY: typeof window !== "undefined" ? window.scrollY : 0,
        ancestorScrolls: getScrollableAncestorPositions(listPageRootRef.current),
        tableScrollTop: tableScroll?.scrollTop ?? 0,
        tableScrollLeft: tableScroll?.scrollLeft ?? 0,
        currentPage,
        pageSize,
        localSearch,
        projectSearchOpen,
        filters,
        timeFilterMode: ctx.timeFilterMode,
        currentWeek: ctx.currentWeek,
        currentYear: ctx.currentYear,
        currentMonth: ctx.currentMonth,
        currentQuarter: ctx.currentQuarter,
      });
    },
    [
      ctx.currentMonth,
      ctx.currentQuarter,
      ctx.currentWeek,
      ctx.currentYear,
      ctx.timeFilterMode,
      currentPage,
      filters,
      localSearch,
      pageSize,
      projectSearchOpen,
    ],
  );

  const openProjectDetail = React.useCallback(
    (project: IProject) => {
      saveReturnState(project.id);
      navigate(`/projects/${project.id}`, {
        state: { breadcrumbLabel: project.title, fromProjectList: true },
      });
    },
    [navigate, saveReturnState],
  );

  React.useEffect(() => {
    const returnState = initialReturnStateRef.current;
    if (!returnState || hasRestoredListReturnRef.current || isFirstLoad) return;
    if (ctx.searchTerm !== debouncedSearch) return;
    if (
      ctx.timeFilterMode !== returnState.timeFilterMode ||
      ctx.currentWeek !== returnState.currentWeek ||
      ctx.currentYear !== returnState.currentYear ||
      ctx.currentMonth !== returnState.currentMonth ||
      ctx.currentQuarter !== returnState.currentQuarter ||
      ctx.worklogLoading
    ) {
      return;
    }

    const targetPageSize = Math.max(1, returnState.pageSize || 10);
    if (pageSize !== targetPageSize) {
      setPageSize(targetPageSize);
      return;
    }

    const targetPage = Math.min(Math.max(1, returnState.currentPage || 1), totalPages);
    if (currentPage !== targetPage) {
      setCurrentPage(targetPage);
      return;
    }

    hasRestoredListReturnRef.current = true;
    setHighlightedProjectId(returnState.projectId);
    clearProjectListReturnState();

    if (typeof window === "undefined") return;

    let secondFrameId: number | undefined;
    const firstFrameId = window.requestAnimationFrame(() => {
      secondFrameId = window.requestAnimationFrame(() => {
        const tableScroll = projectTableScrollRef.current;
        if (tableScroll) {
          tableScroll.scrollTop = returnState.tableScrollTop;
          tableScroll.scrollLeft = returnState.tableScrollLeft;
        }

        restoreScrollableAncestorPositions(
          listPageRootRef.current,
          returnState.ancestorScrolls,
        );

        window.scrollTo({
          left: returnState.windowScrollX,
          top: returnState.windowScrollY,
          behavior: "auto",
        });
      });
    });

    const timeoutId = window.setTimeout(() => {
      setHighlightedProjectId((current) =>
        current === returnState.projectId ? null : current,
      );
    }, PROJECT_LIST_HIGHLIGHT_DURATION_MS);

    return () => {
      window.cancelAnimationFrame(firstFrameId);
      if (secondFrameId !== undefined) {
        window.cancelAnimationFrame(secondFrameId);
      }
      window.clearTimeout(timeoutId);
    };
  }, [
    ctx.currentMonth,
    ctx.currentQuarter,
    ctx.currentWeek,
    ctx.currentYear,
    ctx.searchTerm,
    ctx.timeFilterMode,
    ctx.worklogLoading,
    currentPage,
    debouncedSearch,
    isFirstLoad,
    pageSize,
    setCurrentPage,
    setPageSize,
    totalPages,
  ]);

  // ── Column definitions ────────────────────────────────────────────────────
  const columns: Column<IProject>[] = React.useMemo(
    () => [
      {
        title: "Cập nhật",
        width: "104px",
        align: "center",
        sortAccessor: (p) => (p.modifiedAt ? new Date(p.modifiedAt) : null),
        render: (p) => {
          if (!p.modifiedAt) return <span className={styles.cellCenter}>—</span>;
          const d = new Date(p.modifiedAt);
          const weekNum = getISOWeekNumber(d);
          // Năm mode: highlight tuần hiện tại thực tế; các mode khác: highlight theo filter
          const now = new Date();
          const realWeek = getISOWeekNumber(now);
          const realYear = now.getFullYear();
          const isCurrent = ctx.timeFilterMode === "year"
            ? (weekNum === realWeek && d.getFullYear() === realYear)
            : (weekNum === ctx.currentWeek && d.getFullYear() === ctx.currentYear);
          
          const dateStr = d.toLocaleDateString("vi-VN", { day: '2-digit', month: '2-digit', year: 'numeric' });
          const timeStr = d.toLocaleTimeString("vi-VN", { hour: '2-digit', minute: '2-digit' });

          return (
            <button
              type="button"
              className={styles.updateCellBtn}
              onClick={(e) => { e.stopPropagation(); openProjectPanel(p); }}
              title="Xem lịch sử thay đổi"
            >
              <div className={styles.updateDateRow}>
                <span className={`${styles.updateDot} ${isCurrent ? styles.updateDotCurrent : ""}`} />
                <span className={styles.updateDate}>{dateStr}</span>
              </div>
              <div className={styles.updateMetaRow}>
                <span className={`${styles.updateWeekBadge} ${isCurrent ? styles.updateWeekBadgeCurrent : ""}`}>
                  Tuần {weekNum}
                </span>
                <span className={styles.updateTime}>{timeStr}</span>
              </div>
            </button>
          );
        },
      },

      {
        title: "Mã dự án",
        width: "130px",
        align: "left",
        wrapText: true,
        sortAccessor: (p) => `${p.projectCode || ""} ${p.internalCode || ""}`,
        render: (p) => (
          <div className={styles.cellLeft}>
            <ProjectCodeSummaryCell project={p} onOpenProject={openProjectPanel} />
          </div>
        ),
      },
      {
        title: "Tên dự án",
        width: "200px",
        align: "left",
        wrapText: true,
        sortAccessor: (p) => p.title,
        render: (p) => (
          <span className={`${styles.projectNameCell} ${styles.cellLeft}`}>{p.title}</span>
        ),
      },
      {
        title: "Mô tả dự án",
        width: "220px",
        align: "left",
        wrapText: true,
        sortAccessor: (p) => p.description || "",
        render: (p) => <span className={`${styles.currentProgressCell} ${styles.cellLeft}`}>{p.description || "—"}</span>,
      },
      {
        title: "Bắt đầu",
        width: "96px",
        align: "center",
        sortAccessor: (p) => (p.startDate ? new Date(p.startDate) : null),
        render: (p) =>
          <span className={styles.cellCenter}>
            {p.startDate
              ? new Date(p.startDate).toLocaleDateString("vi-VN")
              : "—"}
          </span>,
      },
      {
        title: "Giai đoạn",
        width: "110px",
        align: "center",
        wrapText: true,
        sortAccessor: (p) => p.milestoneTitle || "",
        render: (p) => <span className={`${styles.compactTextCell} ${styles.cellCenter}`}>{p.milestoneTitle || "—"}</span>,
      },
      {
        title: "Kết quả dự án",
        width: "132px",
        align: "center",
        wrapText: true,
        sortAccessor: (p) => p.statusTitle || "",
        render: (p) => <span className={`${styles.compactTextCell} ${styles.cellCenter}`}>{p.statusTitle || "—"}</span>,
      },
      {
        title: "Ngân sách",
        width: "106px",
        align: "right",
        sortAccessor: (p) => p.budget ?? 0,
        render: (p) => (
          <span className={styles.amountCell}>
            {typeof p.budget === "number" ? p.budget.toLocaleString("vi-VN") : "—"}
          </span>
        ),
      },
      {
        title: "Khách hàng",
        width: "128px",
        align: "left",
        wrapText: true,
        sortAccessor: (p) => p.customer,
        render: (p) => <span className={`${styles.compactTextCell} ${styles.cellLeft}`}>{p.customer || "—"}</span>,
      },
      {
        title: "BU",
        width: "58px",
        align: "center",
        sortAccessor: (p) => p.businessUnitCode,
        render: (p) => <span className={styles.cellCenter}>{p.businessUnitCode || "—"}</span>,
      },
      {
        title: "AM",
        width: "84px",
        align: "left",
        wrapText: true,
        sortAccessor: (p) => p.am,
        render: (p) => <span className={`${styles.compactTextCell} ${styles.cellLeft}`}>{formatProjectPerson(p.am) || "—"}</span>,
      },
      {
        title: "Phụ trách",
        width: "96px",
        align: "left",
        wrapText: true,
        sortAccessor: (p) => p.leaderName || "",
        render: (p) => <span className={`${styles.compactTextCell} ${styles.cellLeft}`}>{formatProjectPerson(p.leaderEmail) || "—"}</span>,
      },
      {
        title: "Thành viên",
        width: "96px",
        align: "center",
        render: (p) => (
          <div className={styles.cellCenter} onClick={(e) => e.stopPropagation()}>
            <ProjectMembersCell project={p} />
          </div>
        ),
      },
      {
        title: "Hành động",
        width: "96px",
        align: "center",
        render: (p: IProject) => {
          const canEdit = ctx.canEditProject(p);
          return (
            <div className={styles.actionBtns} onClick={(e) => e.stopPropagation()}>
              <ViewButton
                variant="icon"
                title="Xem chi tiết"
                aria-label="Xem chi tiết dự án"
                onClick={() => openProjectDetail(p)}
              />

              {canEdit && (
                <>
                  <EditButton
                    variant="icon"
                    onClick={() => {
                      saveReturnState(p.id);
                      navigate(`/projects/edit/${p.id}`);
                    }}
                  />
                  <DeleteButton
                    variant="icon"
                    onClick={async () => {
                      await ctx.handleDelete(p.id);
                    }}
                    confirmDialog={{
                      title: "Xóa dự án",
                      message: `Bạn có chắc muốn xóa dự án "${p.title}" không?\n\nToàn bộ lịch sử thay đổi sẽ bị xóa vĩnh viễn và không thể hoàn tác.`,
                    }}
                  />
                </>
              )}
            </div>
          );
        },
      },
    ],
    [ctx, navigate, openProjectDetail, openProjectPanel],
  );

  return (
    <DataLoader
      loading={!ctx.roleResolved || ctx.loading}
      loadingMessage={
        !ctx.roleResolved
          ? "Đang kiểm tra phân quyền..."
          : "Đang tải dự án..."
      }
      hasAccess={ctx.canView}
      accessDeniedMessage="Bạn không có quyền truy cập module Dự án."
      showBackButton={false}
    >
      <div ref={listPageRootRef} className={styles.listPageWrap}>
        {/* ── Header ── */}
        <div className={styles.headerContainer}>
          <div className={styles.headerLayout}>
            <h2 style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <Icon iconName="ProjectDocument" style={{ fontSize: 22, color: "#006aad" }} />
              Tổng hợp dự án
            </h2>
          </div>

          {/* ── Filter bar & Tabs ── */}
          <div
            className={styles.actions}
            style={isMobile ? undefined : { justifyContent: "space-between", alignItems: "flex-start" }}
          >
            <div className={`${styles.searchSlot} ${isProjectSearchActive ? styles.searchSlotOpen : ""}`}>
              <div className={`${styles.projectSearch} ${isProjectSearchActive ? styles.projectSearchOpen : ""}`}>
                <button
                  type="button"
                  className={`${styles.projectSearchToggle} ${isProjectSearchActive ? styles.projectSearchToggleActive : ""}`}
                  onClick={() => {
                    if (projectSearchOpen) {
                      projectSearchInputRef.current?.focus();
                    } else {
                      setProjectSearchOpen(true);
                    }
                  }}
                  aria-label="Mở tìm kiếm dự án"
                  aria-expanded={isProjectSearchActive}
                  title="Tìm kiếm dự án"
                >
                  <Icon iconName="Search" />
                </button>

                {isProjectSearchActive && (
                  <>
                    <input
                      ref={projectSearchInputRef}
                      type="text"
                      className={styles.projectSearchInput}
                      value={localSearch}
                      onChange={(event) => setLocalSearch(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === "Escape") {
                          if (localSearch) {
                            setLocalSearch("");
                          } else {
                            setProjectSearchOpen(false);
                          }
                        }
                      }}
                      placeholder="Tìm kiếm dự án..."
                    />
                    <button
                      type="button"
                      className={styles.projectSearchClose}
                      onClick={() => {
                        if (localSearch) {
                          setLocalSearch("");
                          projectSearchInputRef.current?.focus();
                        } else {
                          setProjectSearchOpen(false);
                        }
                      }}
                      aria-label={localSearch ? "Xóa tìm kiếm dự án" : "Thu gọn tìm kiếm"}
                      title={localSearch ? "Xóa tìm kiếm" : "Thu gọn"}
                    >
                      <Icon iconName="Cancel" />
                    </button>
                  </>
                )}
              </div>
            </div>
            
            <div className={styles.timeFilterSlot}>
              {renderQuickTimeControls()}
            </div>

            <div className={styles.actionGroup}>
              <button
                type="button"
                ref={filterBtnRef}
                className={`${styles.filterBtn} ${activeFilterCount > 0 || filterCalloutOpen ? styles.activeFilter : ""}`}
                onClick={() => {
                  setPendingFilters(filters);
                  setFilterCalloutOpen(true);
                }}
              >
                Bộ lọc
              </button>



              {ctx.canCreate && !isMobile && (
                <button
                  type="button"
                  className={formControlStyles.buttonPrimary}
                  onClick={() => {
                    saveReturnState(-1);
                    navigate("create");
                  }}
                >
                  <Icon iconName="Add" style={{ marginRight: 6 }} />
                  Thêm mới
                </button>
              )}
            </div>

          </div>
        </div>

        <InlineAlert type="error" message={ctx.error} />

        {/* ── DataTable (Desktop) / Card list (Mobile) ── */}
        {isMobile ? (
          <div className={styles.mobileCardList}>
            {isFirstLoad ? (
              <div className={styles.mobileLoading}>
                <Icon iconName="ProgressRingDots" style={{ fontSize: 24, color: "#006aad" }} />
                <span>Đang tải dự án...</span>
              </div>
            ) : paginatedItems.length === 0 ? (
              <div className={styles.mobileEmpty}>
                <Icon iconName="ProjectDocument" style={{ fontSize: 40, color: "#d1d5db", display: "block", marginBottom: 12 }} />
                <p style={{ margin: 0, fontWeight: 600, color: "#6b7280" }}>Chưa có dự án nào</p>
                <p style={{ margin: "4px 0 0", fontSize: 13, color: "#9ca3af" }}>
                  {localSearch || hasAnyFilter
                    ? "Không tìm thấy dự án phù hợp với bộ lọc hiện tại."
                    : "Thêm dự án mới để bắt đầu quản lý."}
                </p>
              </div>
            ) : (
              (paginatedItems as IProject[]).map((p) => (
                <ProjectMobileCard
                  key={p.id}
                  project={p}
                  isHighlighted={highlightedProjectId === p.id}
                  onOpenProject={openProjectDetail}
                  onSyncClick={isManager && !p.isSyncedFromPMS ? handleSyncClick : undefined}
                />
              ))
            )}
            
            {paginatedItems.length > 0 && totalPages > 1 && (
              <PaginationControls
                currentPage={currentPage}
                totalPages={totalPages}
                pageSize={pageSize}
                totalItems={localFiltered.length}
                onPageChange={setCurrentPage}
                onPageSizeChange={setPageSize}
              />
            )}
          </div>
        ) : (
          <div className={styles.tableWrap}>
            <DataTable
              items={paginatedItems as IProject[]}
              columns={columns}
              loading={isFirstLoad}
              compact
              scrollContainerRef={projectTableScrollRef}
              onRowClick={openProjectPanel}
              getRowStyle={getProjectRowStyle}
              emptyTitle="Chưa có dự án nào"
              emptyDescription={
                localSearch || hasAnyFilter
                  ? "Không tìm thấy dự án phù hợp với bộ lọc hiện tại."
                  : "Thêm dự án mới để bắt đầu quản lý."
              }
            />

            <PaginationControls
              currentPage={currentPage}
              totalPages={totalPages}
              pageSize={pageSize}
              totalItems={localFiltered.length}
              onPageChange={setCurrentPage}
              onPageSizeChange={setPageSize}
            />
          </div>
        )}

        {/* ── FAB: Thêm mới (Mobile only) ── */}
        {isMobile && ctx.canCreate && (
          <button
            type="button"
            className={styles.fab}
            onClick={() => {
              saveReturnState(-1);
              navigate("create");
            }}
            title="Thêm dự án mới"
          >
            <Icon iconName="Add" style={{ fontSize: 24, color: "#fff" }} />
          </button>
        )}

        {/* ── Sync Loading Overlay (Mobile) ── */}
        {syncDialogProject && isSyncSearching && (
          <div style={{
            position: "fixed", inset: 0,
            backgroundColor: "rgba(0,0,0,0.45)",
            zIndex: 100200,
            display: "flex", alignItems: "center", justifyContent: "center",
          }}>
            <div style={{
              backgroundColor: "#fff",
              borderRadius: 16,
              padding: "32px 40px",
              display: "flex", flexDirection: "column", alignItems: "center", gap: 16,
              boxShadow: "0 20px 60px rgba(0,0,0,0.2)",
              minWidth: 220,
            }}>
              <Icon iconName="Sync" style={{
                fontSize: 36, color: "#006aad",
                animation: "spin 1s linear infinite",
              }} />
              <div style={{ fontSize: 14, fontWeight: 600, color: "#374151" }}>Đang tìm dự án APC...</div>
              <div style={{ fontSize: 12, color: "#9ca3af" }}>Vui lòng chờ trong giây lát</div>
            </div>
          </div>
        )}

        {/* ── Sync Dialog (Mobile) ── */}
        {syncDialogProject && !isSyncSearching && (
          <SyncConfirmDialog
            amName={syncDialogProject.am || ""}
            bu={syncDialogProject.businessUnitCode || ""}
            customer={syncDialogProject.customer || ""}
            candidates={syncCandidates}
            onConfirm={handleSyncConfirm}
            onCancel={() => !isSyncConfirming && setSyncDialogProject(null)}
          />
        )}
      </div>

      {/* ── Filter Callout (Desktop only) ── */}
      {filterCalloutOpen && !isMobile && (
        <Callout
          target={filterBtnRef.current}
          onDismiss={() => setFilterCalloutOpen(false)}
          directionalHint={DirectionalHint.bottomAutoEdge}
          isBeakVisible={false}
          gapSpace={4}
          setInitialFocus
          styles={{
            calloutMain: {
              padding: 0,
              width: 640,
              maxWidth: "calc(100vw - 32px)",
              maxHeight: "75vh",
              overflowY: "auto",
              borderRadius: 8,
              boxShadow: "0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05)",
            }
          }}
        >
          <div style={{ padding: "20px 24px" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                  gap: "16px 24px",
                }}
              >
                <DropdownField label="Giai đoạn" options={milestoneOptions} value={pendingFilters.milestone}
                  onChange={(v) => setPendingFilters(p => ({ ...p, milestone: v }))} />
                <DropdownField label="Kết quả dự án" options={statusOptions} value={pendingFilters.status}
                  onChange={(v) => setPendingFilters(p => ({ ...p, status: v }))} />
                <DropdownField label="BU" options={buOptions} value={pendingFilters.bu}
                  onChange={(v) => setPendingFilters(p => ({ ...p, bu: v }))} />
                <div>
                  <label className={formControlStyles.fieldLabel}>Ngân sách</label>
                  <input
                    type="text"
                    className={formControlStyles.inputControl}
                    placeholder="Nhập ngân sách"
                    value={pendingFilters.budget}
                    onChange={(e) => setPendingFilters(p => ({ ...p, budget: e.target.value.replace(/[^\d]/g, "") }))}
                  />
                </div>
                <DropdownField label="Phụ trách" options={leaderOptions} value={pendingFilters.leader}
                  onChange={(v) => setPendingFilters(p => ({ ...p, leader: v }))} />
                <DropdownField label="AM" options={amOptions} value={pendingFilters.am}
                  onChange={(v) => setPendingFilters(p => ({ ...p, am: v }))} />
                <DropdownField label="Khách hàng / Đối tác" options={customerOptions} value={pendingFilters.customer}
                  onChange={(v) => setPendingFilters(p => ({ ...p, customer: v }))} />
                <DropdownField label="Thành viên" options={memberOptions} value={pendingFilters.member}
                  onChange={(v) => setPendingFilters(p => ({ ...p, member: v }))} />
              </div>
            </div>
          </div>
          <div style={{ padding: "12px 16px", borderTop: "1px solid #e5e7eb", backgroundColor: "#f9fafb", display: "flex", justifyContent: "flex-end", gap: 10, borderBottomLeftRadius: 8, borderBottomRightRadius: 8, position: "sticky", bottom: 0 }}>
            <button type="button" className={formControlStyles.buttonGhost}
              onClick={() => {
                setPendingFilters(EMPTY_FILTERS); setFilters(EMPTY_FILTERS); setFilterCalloutOpen(false);
              }}
              style={{ marginRight: "auto", color: "#dc2626" }}
            >Xoá lọc</button>
            <button type="button" className={formControlStyles.buttonSecondary}
              onClick={() => setFilterCalloutOpen(false)}>Huỷ</button>
            <button type="button" className={formControlStyles.buttonPrimary}
              onClick={() => { setFilters(pendingFilters); setFilterCalloutOpen(false); }}>Áp dụng</button>
          </div>
        </Callout>
      )}

      {/* ── Filter Bottom Sheet (Mobile only) ── */}
      {filterCalloutOpen && isMobile && (
        <>
          {/* Backdrop */}
          <div className={styles.filterOverlay} onClick={() => setFilterCalloutOpen(false)} />

          {/* Sheet */}
          <div className={styles.mobileFilterSheet}>
            {/* Drag handle */}
            <div style={{ display: "flex", justifyContent: "center", padding: "10px 0 4px", flexShrink: 0 }}>
              <div style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: "#d1d5db" }} />
            </div>

            {/* Header */}
            <div style={{ display: "flex", alignItems: "center", padding: "8px 16px 12px", borderBottom: "1px solid #e5e7eb", flexShrink: 0, gap: 8 }}>
              <span style={{ fontWeight: 700, fontSize: 16, color: "#111827", flex: 1 }}>Bộ lọc</span>
              {activeFilterCount > 0 && (
                <span style={{ fontSize: 12, fontWeight: 600, backgroundColor: "#006aad", color: "#fff", borderRadius: 10, padding: "2px 8px" }}>
                  {activeFilterCount}
                </span>
              )}
              <button
                type="button"
                onClick={() => setFilterCalloutOpen(false)}
                style={{ border: "none", background: "none", fontSize: 22, cursor: "pointer", color: "#6b7280", lineHeight: 1, padding: "4px 8px" }}
                title="Đóng"
              >
                ×
              </button>
            </div>

            {/* Scrollable filter fields — 1 column, touch-friendly */}
            <div style={{ overflowY: "auto", flex: 1, padding: "16px", display: "flex", flexDirection: "column", gap: 16 }}>
              <DropdownField label="Giai đoạn" options={milestoneOptions} value={pendingFilters.milestone}
                onChange={(v) => setPendingFilters(p => ({ ...p, milestone: v }))} />
              <DropdownField label="Kết quả dự án" options={statusOptions} value={pendingFilters.status}
                onChange={(v) => setPendingFilters(p => ({ ...p, status: v }))} />
              <DropdownField label="BU" options={buOptions} value={pendingFilters.bu}
                onChange={(v) => setPendingFilters(p => ({ ...p, bu: v }))} />
              <div>
                <label className={formControlStyles.fieldLabel}>Ngân sách</label>
                <input
                  type="text"
                  className={formControlStyles.inputControl}
                  placeholder="Nhập ngân sách"
                  value={pendingFilters.budget}
                  onChange={(e) => setPendingFilters(p => ({ ...p, budget: e.target.value.replace(/[^\d]/g, "") }))}
                />
              </div>
              <DropdownField label="AM" options={amOptions} value={pendingFilters.am}
                onChange={(v) => setPendingFilters(p => ({ ...p, am: v }))} />
              <DropdownField label="Phụ trách" options={leaderOptions} value={pendingFilters.leader}
                onChange={(v) => setPendingFilters(p => ({ ...p, leader: v }))} />
              <DropdownField label="Khách hàng / Đối tác" options={customerOptions} value={pendingFilters.customer}
                onChange={(v) => setPendingFilters(p => ({ ...p, customer: v }))} />
              <DropdownField label="Thành viên" options={memberOptions} value={pendingFilters.member}
                onChange={(v) => setPendingFilters(p => ({ ...p, member: v }))} />
            </div>

            {/* Sticky footer */}
            <div style={{ padding: "12px 16px", borderTop: "1px solid #e5e7eb", backgroundColor: "#f9fafb", display: "flex", gap: 10, flexShrink: 0 }}>
              <button type="button" className={formControlStyles.buttonGhost}
                onClick={() => {
                  setPendingFilters(EMPTY_FILTERS); setFilters(EMPTY_FILTERS); setFilterCalloutOpen(false);
                }}
                style={{ marginRight: "auto", color: "#dc2626" }}
              >Xoá lọc</button>
              <button type="button" className={formControlStyles.buttonSecondary}
                onClick={() => setFilterCalloutOpen(false)}>Huỷ</button>
              <button type="button" className={formControlStyles.buttonPrimary}
                onClick={() => { setFilters(pendingFilters); setFilterCalloutOpen(false); }}>Áp dụng</button>
            </div>
          </div>
        </>
      )}

      {/* ── History Side Panel ── */}
      {historyPanelProject && (
        <SidePanel
          isOpen={!!historyPanelProject}
          onClose={closeProjectPanel}
          title="Thông tin dự án"
          headerIcon="ProjectCollection"
          width="wide"
        >
          <div className={styles.historyPanelBody}>
            <div className={styles.historyProjectMeta}>
              <div className={styles.historyProjectIdentity}>
                <div className={styles.historyProjectCodeLine}>
                  <span className={styles.historyProjectCodeLabel}>{projectPanelHeaderCodeLabel}</span>
                  <span className={styles.historyProjectCode}>{projectPanelHeaderCode || "—"}</span>
                </div>
                <span className={styles.historyProjectTitle}>{historyPanelProject.title}</span>
              </div>
              {canUseProjectSync && (
                <span className={styles.projectPanelSyncStatus}>
                  {getPanelSyncStatusLabel(historyPanelProject, projectPanelOfficialCode)}
                </span>
              )}
            </div>

            <div className={styles.projectPanelTabs}>
              <TabBar
                tabs={projectPanelTabs}
                activeId={projectPanelActiveTab}
                onChange={(tabId) => setProjectPanelActiveTab(tabId as ProjectPanelTabId)}
              />
            </div>

            {projectPanelActiveTab === "detail" && (
              <div className={styles.projectPanelDetailGrid}>
                <ProjectPanelField
                  label="Mã dự án"
                  value={<ProjectPanelCodeSummary project={historyPanelProject} officialCode={projectPanelOfficialCode} />}
                />
                <ProjectPanelField label="Tên dự án" value={historyPanelProject.title || "—"} />
                <ProjectPanelField label="Mô tả" value={historyPanelProject.description || "—"} fullWidth />
                <ProjectPanelField
                  label="Giai đoạn"
                  value={<ProjectPanelBadge tone="gray">{historyPanelProject.milestoneTitle}</ProjectPanelBadge>}
                />
                <ProjectPanelField
                  label="Kết quả dự án"
                  value={<ProjectPanelBadge tone="blue">{historyPanelProject.statusTitle}</ProjectPanelBadge>}
                />
                <ProjectPanelField label="Khách hàng" value={historyPanelProject.customer || "—"} />
                <ProjectPanelField label="BU" value={historyPanelProject.businessUnitCode || "—"} />
                <ProjectPanelField label="AM" value={formatProjectPerson(historyPanelProject.am) || "—"} />
                <ProjectPanelField label="Phụ trách" value={historyPanelProject.leaderName || "—"} />
                <ProjectPanelField label="Bắt đầu" value={formatPanelDate(historyPanelProject.startDate)} />
                <ProjectPanelField label="Ngân sách" value={formatPanelBudget(historyPanelProject.budget)} />
                <ProjectPanelField
                  label="Thành viên"
                  value={historyPanelProject.memberNames?.join(", ") || "—"}
                  fullWidth
                />
                <ProjectPanelField
                  label="Công nghệ"
                  value={historyPanelProject.technologyTitles?.join(", ") || "—"}
                  fullWidth
                />
              </div>
            )}

           

            {projectPanelActiveTab === "sync" && (
              <div className={styles.projectPanelSyncBody} style={{ display: "flex", flexDirection: "column", gap: 16, padding: 16 }}>
                <div className={styles.projectPanelSyncSummary}>
                  <ProjectPanelField
                    label="Trạng thái đồng bộ"
                    value={
                      <ProjectPanelBadge tone={projectPanelOfficialCode ? "green" : historyPanelProject.isSyncedFromPMS ? "blue" : "amber"}>
                        {getPanelSyncStatusLabel(historyPanelProject, projectPanelOfficialCode)}
                      </ProjectPanelBadge>
                    }
                  />
                  <ProjectPanelField label="Token theo dõi" value={projectPanelTrackingToken || "—"} />
                  <ProjectPanelField label="Mã Công Ty chính thức" value={projectPanelOfficialCode || "—"} />
                </div>

                {projectPanelSyncError && (
                  <InlineAlert type="error" message={projectPanelSyncError} />
                )}

                {canFollowProjectFromPanel && (
                  <button
                    type="button"
                    className={styles.projectPanelSyncButton}
                    onClick={() => handleSyncClick(historyPanelProject)}
                    disabled={isSyncSearching || isSyncConfirming}
                  >
                    <Icon iconName="Sync" />
                    {isSyncSearching
                      ? "Đang tìm..."
                      : historyPanelProject.isSyncedFromPMS
                        ? "Chọn lại dự án theo dõi"
                        : "Bật theo dõi"}
                  </button>
                )}

                <div className={styles.projectPanelSyncTimeline}>
                  {projectPanelSyncLoading ? (
                    <div className={styles.projectPanelLoading}>
                      <Icon iconName="Sync" />
                      <span>Đang kiểm tra trạng thái APC...</span>
                    </div>
                  ) : (
                    <SyncTimeline
                      steps={projectPanelTimelineSteps}
                      direction="vertical"
                      placeholderSteps={SYNC_PLACEHOLDER_STEPS}
                    />
                  )}
                </div>
              </div>
            )}

            {projectPanelActiveTab === "report" && (
              <div className={styles.projectPanelSyncBody} style={{ display: "flex", flexDirection: "column", gap: 16, padding: 16 }}>
                {projectReportsLoading ? (
                  <div className={styles.projectPanelLoading}>
                    <Icon iconName="Sync" style={{ animation: "spin 1s linear infinite" }} />
                    <span>Đang tải báo cáo...</span>
                  </div>
                ) : projectReports.length === 0 ? (
                  <div className={styles.historyPanelEmpty}>
                    <Icon iconName="ReportDocument" />
                    <p>Chưa có báo cáo nào cho dự án này.</p>
                  </div>
                ) : (
                  <>
                    <div className={styles.projectPanelSyncSummary}>
                      <ProjectPanelField
                        label="Số rủi ro ghi nhận"
                        value={
                          <ProjectPanelBadge 
                            tone={projectReports.filter(r => r.risk && r.risk.trim() !== "").length > 0 ? "amber" : "green"}
                          >
                            {projectReports.filter(r => r.risk && r.risk.trim() !== "").length} rủi ro
                          </ProjectPanelBadge>
                        }
                      />
                      <ProjectPanelField 
                        label="Số nhân sự báo cáo" 
                        value={
                          <ProjectPanelBadge tone="gray">
                            {new Set(projectReports.map(r => r.employeeEmail)).size} người
                          </ProjectPanelBadge>
                        } 
                      />
                    </div>
                    
                    <div className={styles.historyPanelTimeline}>
                      {projectReportWeekGroups.map((weekGroup) => {
                        const isScrollTarget = weekGroup.weekKey === projectReportScrollTargetWeekKey;

                        return (
                          <div
                            key={weekGroup.weekKey}
                            ref={(element) => { reportWeekRefs.current[weekGroup.weekKey] = element; }}
                            className={styles.historyWeekGroup}
                            style={{ scrollMarginTop: 16 }}
                          >
                            <div
                              className={styles.weekGroupHeader}
                              style={isScrollTarget ? { backgroundColor: "#eff6ff", borderColor: "#93c5fd", color: "#1d4ed8" } : undefined}
                            >
                              <span>{weekGroup.weekLabel}</span>
                            </div>
                            <div style={{ display: "flex", flexDirection: "column", gap: 18, marginTop: 8, paddingLeft: 4 }}>
                              {weekGroup.reports.map((evt, idx) => (
                                <div key={evt.id} className={styles.historyPanelItem}>
                                  {idx < weekGroup.reports.length - 1 && <div className={styles.historyPanelLine} />}
                                  <div className={styles.historyPanelDot} />
                                  <article className={styles.historyEventCard} style={{ backgroundColor: "#fff", border: "1px solid #e5e7eb", borderRadius: 8, padding: 16, width: "100%", boxShadow: "0 1px 3px rgba(0,0,0,0.05)" }}>
                                  <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 12, paddingBottom: 12, borderBottom: "1px dashed #e5e7eb" }}>
                                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                                      <Icon iconName="Clock" style={{ color: "#2563eb", fontSize: 14 }} />
                                      <span style={{ color: "#4b5563", fontSize: 13 }}>
                                        Cập nhật:
                                      </span>
                                      <strong style={{ color: "#1d4ed8", fontSize: 14 }}>
                                        {new Date(evt.modifiedAt || evt.createdAt).toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })}
                                      </strong>
                                      {evt.effort > 0 && (
                                        <span style={{ fontSize: 12, fontWeight: 600, color: "#374151", backgroundColor: "#f3f4f6", border: "1px solid #e5e7eb", borderRadius: 999, padding: "2px 8px" }}>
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
                                        <span style={{ color: "#1d4ed8", backgroundColor: "#eff6ff", border: "1px solid #bfdbfe", borderRadius: 999, padding: "1px 8px", fontSize: 12, fontWeight: 600 }}>{evt.scope || evt.scopeTitles?.join(", ") || "—"}</span>
                                      </div>
                                    </div>
                                    
                                    <div style={{ display: "flex", alignItems: "flex-start", gap: 6 }}>
                                      <Icon iconName="AlignLeft" style={{ color: "#9ca3af", marginTop: 2 }} />
                                      <div style={{ color: "#4b5563", lineHeight: 1.5, whiteSpace: "pre-wrap" }}>
                                        <span style={{ fontWeight: 600, color: "#374151" }}>Công việc thực hiện trong Tuần: </span>
                                        {evt.description || "—"}
                                      </div>
                                    </div>
                                  </div>

                                  {evt.risk && (
                                    <div style={{ backgroundColor: "#fef2f2", color: "#991b1b", padding: "10px 12px", borderRadius: 6, fontSize: 13, marginBottom: 8, borderLeft: "3px solid #ef4444" }}>
                                      <strong style={{ display: "block", marginBottom: 4, color: "#b91c1c" }}>⚠️ Rủi ro/Khó khăn:</strong>
                                      <div style={{ whiteSpace: "pre-wrap" }}>{evt.risk}</div>
                                    </div>
                                  )}

                                  {evt.recommendation && (
                                    <div style={{ backgroundColor: "#eff6ff", color: "#1e40af", padding: "10px 12px", borderRadius: 6, fontSize: 13, marginBottom: 8, borderLeft: "3px solid #3b82f6" }}>
                                      <strong style={{ display: "block", marginBottom: 4, color: "#1d4ed8" }}>💡 Đề xuất:</strong>
                                      <div style={{ whiteSpace: "pre-wrap" }}>{evt.recommendation}</div>
                                    </div>
                                  )}

                                  {evt.nextPlan && (
                                    <div style={{ fontSize: 13, color: "#4b5563", marginTop: 8, padding: "8px 12px", backgroundColor: "#f9fafb", borderRadius: 6 }}>
                                      <strong style={{ color: "#374151" }}>⏭ Kế hoạch tới:</strong> 
                                      <div style={{ whiteSpace: "pre-wrap", marginTop: 4 }}>{evt.nextPlan}</div>
                                    </div>
                                  )}
                                  </article>
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            )}

             {projectPanelActiveTab === "history" && (
              (() => {
                const { groups, hasMore } = groupHistoryEventsByWeek(historyPanelProject.histories || [], historyWeeksOffset);
                return (
                  <>
                    {groups.length === 0 ? (
                      <div className={styles.historyPanelEmpty}>
                        <Icon iconName="History" />
                        <p>Chưa có sự kiện nào trong khoảng thời gian này</p>
                        {hasMore && (
                          <button 
                            type="button" 
                            className={styles.loadMoreHistoryBtn}
                            onClick={() => setHistoryWeeksOffset(prev => prev + 2)}
                            style={{ marginTop: 16 }}
                          >
                            Tải thêm lịch sử cũ
                          </button>
                        )}
                      </div>
                    ) : (
                      <>
                        <div className={styles.historyPanelTimeline}>
                          {groups.map((weekGroup) => (
                            <div key={weekGroup.weekKey} className={styles.historyWeekGroup}>
                              <div className={styles.weekGroupHeader}>
                                <span>{weekGroup.weekLabel}</span>
                              </div>
                              {weekGroup.days.map((group) => (
                                <section key={group.dateKey} className={styles.historyPanelGroup}>
                                  <div className={styles.historyPanelDate}>{group.dateLabel}</div>
                                  {group.events.map((evt, idx) => (
                                    <div key={`${group.dateKey}-${idx}`} className={styles.historyPanelItem}>
                                      {idx < group.events.length - 1 && <div className={styles.historyPanelLine} />}
                                      <div className={styles.historyPanelDot} />
                                      <article className={styles.historyEventCard}>
                                        <div className={styles.historyEventHeader}>
                                          <span className={`${styles.historyEventIcon} ${getHistoryActionToneClass(evt.action)}`}>
                                            <Icon iconName={getHistoryActionIcon(evt.action)} />
                                          </span>
                                          <div className={styles.historyEventHeading}>
                                            <h3 className={styles.historyEventTitle}>{evt.action}</h3>
                                            <p className={styles.historyEventMeta}>
                                              {evt.actorName || "Không rõ người thao tác"}
                                              {" • "}
                                              {new Date(evt.timestamp).toLocaleTimeString("vi-VN", {
                                                hour: "2-digit",
                                                minute: "2-digit",
                                              })}
                                            </p>
                                          </div>
                                        </div>
                                        {evt.details && (
                                          <div className={styles.historyEventDetails}>
                                            {evt.details}
                                          </div>
                                        )}
                                      </article>
                                    </div>
                                  ))}
                                </section>
                              ))}
                            </div>
                          ))}
                        </div>
                        {hasMore && (
                          <div style={{ textAlign: "center", marginTop: 24, marginBottom: 12 }}>
                            <button 
                              type="button" 
                              className={styles.loadMoreHistoryBtn}
                              onClick={() => setHistoryWeeksOffset(prev => prev + 2)}
                            >
                              Tải thêm lịch sử cũ
                            </button>
                          </div>
                        )}
                      </>
                    )}
                  </>
                );
              })()
            )}
          </div>
        </SidePanel>
      )}
    </DataLoader>
  );
};

export default ProjectListPage;




