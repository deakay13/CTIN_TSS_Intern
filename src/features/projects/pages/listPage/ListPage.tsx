import * as React from "react";
import { useNavigate, useLocation } from "react-router-dom";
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
import { convertToVietnameseFormat, formatEffortWithDayUnit, removeVietnameseTones } from "@core/helper";
import { ProjectMembersCell } from "../../components/ProjectMembersCell/ProjectMembersCell";
import { ProjectMobileCard } from "../../components/ProjectMobileCard/ProjectMobileCard";
import SyncConfirmDialog from "../../components/SyncConfirmDialog/SyncConfirmDialog";
import ExportOptionsModal from "../../components/ExportOptionsModal/ExportOptionsModal";
import WeekSelector from "@features/reports/components/WeekSelector/WeekSelector";
import { getWeekRange } from "@features/reports/services/WeekHelper";
import type { IAPCProject, IAPCProjectCode } from "../../models/IApcProject";
import type { ISyncTimelineStep } from "../../services/SyncService";
import DepartmentRepository, { SRMRole } from "@core/repositories/DepartmentRepository";
import { getProjectTrackingToken } from "../../utils/projectDisplay";
import { formatProjectPerson } from "../../utils/projectPeople";
import ProjectExportService from "../../services/ProjectExportService";
import { ProjectSyncTab } from "./panels/ProjectSyncTab";
import { ProjectReportTab } from "./panels/ProjectReportTab";
import {
  groupHistoryEventsByWeek,
  groupReportsByWeek,
  getReportWeekScrollTarget,
  getHistoryActionIcon,
  getPanelSyncStatusLabel,
  formatPanelDate,
  formatPanelBudget,
  getProjectSyncBadge,
} from "./panels/ProjectPanelShared";
import type { IReportWeekGroup } from "./panels/ProjectPanelShared";
import styles from "./ListPage.module.scss";
import ProjectListDesktop from "./desktop/ProjectListDesktop";
import ProjectListMobile from "./mobile/ProjectListMobile";
import {
  ColumnCustomizerPanel,
  useTablePreferenceVM,
  type IColumnPreferenceOption,
} from "@core/preferences";



// ── Helpers ─────────────────────────────────────────────────────────────────

const PROJECT_TABLE_SCREEN_KEY = "srm.project-list";
const PROJECT_COLUMN_OPTIONS: IColumnPreferenceOption[] = [
  { id: "updatedAt", label: "Cập nhật" },
  { id: "projectCode", label: "Mã dự án" },
  { id: "projectName", label: "Tên dự án" },
  { id: "description", label: "Mô tả dự án" },
  { id: "startDate", label: "Bắt đầu" },
  { id: "milestone", label: "Giai đoạn" },
  { id: "status", label: "Kết quả dự án" },
  { id: "budget", label: "Ngân sách" },
  { id: "customer", label: "Khách hàng" },
  { id: "businessUnit", label: "BU" },
  { id: "am", label: "AM" },
  { id: "leader", label: "Phụ trách" },
  { id: "members", label: "Thành viên" },
  { id: "actions", label: "Hành động" },
];
const DEFAULT_PROJECT_COLUMN_ORDER = PROJECT_COLUMN_OPTIONS.map(
  (column) => column.id,
);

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

interface IProjectFilters {
  milestone: string;
  status: string;
  budget: string;
  bu: string;
  am: string;
  leader: string;
  member: string;
  customer: string;
  department: string;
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

const PROJECT_PANEL_DETAIL_TAB: TabItem = { id: "detail", label: "Chi tiết dự án" };
const PROJECT_PANEL_HISTORY_TAB: TabItem = { id: "history", label: "Lịch sử" };
const PROJECT_PANEL_SYNC_TAB: TabItem = { id: "sync", label: "Đồng bộ" };
const PROJECT_PANEL_REPORT_TAB: TabItem = { id: "report", label: "Báo cáo" };



const EMPTY_FILTERS: IProjectFilters = {
  milestone: "",
  status: "",
  budget: "",
  bu: "",
  am: "",
  leader: "",
  member: "",
  customer: "",
  department: "",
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

function getHistoryActionToneClass(action: string): string {
  const text = action.toLocaleLowerCase("vi-VN");
  if (text.includes("xóa") || text.includes("xoá")) return styles.historyEventIconDanger;
  if (text.includes("tạo")) return styles.historyEventIconSuccess;
  if (text.includes("đồng bộ") || text.includes("theo dõi")) return styles.historyEventIconInfo;
  return styles.historyEventIconNeutral;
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
  const location = useLocation();
  const isMobile = useIsMobile();
  const toast = useToast();
  const [columnCustomizerOpen, setColumnCustomizerOpen] = React.useState(false);
  const tablePreference = useTablePreferenceVM({
    context: ctx.context,
    userEmail: ctx.currentUser?.email || "",
    screenKey: PROJECT_TABLE_SCREEN_KEY,
    defaultColumnOrder: DEFAULT_PROJECT_COLUMN_ORDER,
  });
  const initialReturnStateRef = React.useRef<IProjectListReturnState | null>(readProjectListReturnState());
  const [employees, setEmployees] = React.useState<{ id: number; name: string; email: string }[]>([]);
  const [exportEmployees, setExportEmployees] = React.useState<{ id: number; name: string; email: string }[]>([]);
  const [departments, setDepartments] = React.useState<{ id: number; name: string; code: string }[]>([]);
  const [deptMembersMap, setDeptMembersMap] = React.useState<Record<string, string[]>>({});

  React.useEffect(() => {
    const deptRepo = new DepartmentRepository(ctx.context);
    
    Promise.all([
      deptRepo.getAllEmployees(),
      deptRepo.getAllDepartments()
    ])
      .then(([allEmps, allDepts]) => {
        setEmployees(allEmps);

        const centerDept = allDepts.find(
          (d) => d.Code?.toUpperCase() === "TVGP"
        );
        if (!centerDept) {
          setExportEmployees([]);
          setDepartments([]);
          setDeptMembersMap({});
          return;
        }

        const centerTree = [
          centerDept,
          ...allDepts.filter((d) => d.ParentDepartment?.Id === centerDept.Id),
        ];

        const childDepts = allDepts.filter((d) => d.ParentDepartment?.Id === centerDept.Id);
        setDepartments(
          childDepts.map((d) => ({
            id: d.Id,
            name: d.Title,
            code: d.Code || "",
          }))
        );

        // Fetch emails for each department
        const membersMap: Record<string, string[]> = {};
        const fetchEmailsPromises = allDepts.map(async (d) => {
          if (d.Code) {
            const emails = await deptRepo.getEmailsByDeptCode(d.Code);
            membersMap[d.Code] = emails.map(e => e.toLowerCase());
          }
        });
        Promise.all(fetchEmailsPromises)
          .then(() => setDeptMembersMap(membersMap))
          .catch((err) => console.error("Failed to build deptMembersMap for export", err));

        const memberMap = new Map<string, { id: number; name: string; email: string }>();
        centerTree.forEach((dept) => {
          const rawMembers = dept.Members;
          if (!rawMembers) return;

          const usersList = Array.isArray(rawMembers.results)
            ? rawMembers.results
            : Array.isArray(rawMembers)
              ? rawMembers
              : [rawMembers];

          usersList.forEach((user: any) => {
            if (!user) return;
            const email = (user.EMail || user.Email || "").toLowerCase().trim();
            if (email && !memberMap.has(email)) {
              const matchedGlobal = allEmps.find(e => e.email.toLowerCase() === email);
              memberMap.set(email, {
                id: user.Id || matchedGlobal?.id || 0,
                name: matchedGlobal?.name || user.Title || email,
                email: email,
              });
            }
          });
        });

        const sortedMembers = Array.from(memberMap.values()).sort((a, b) =>
          a.name.localeCompare(b.name, "vi")
        );
        setExportEmployees(sortedMembers);
      })
      .catch((err) => console.error("Failed to load employees or center members for export", err));
  }, [ctx.context]);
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

  // ── Swipe-to-dismiss for mobile bottom sheet ─────────────────────────────
  const sheetTouchStartY = React.useRef(0);
  const [sheetDragY, setSheetDragY] = React.useState(0);

  const handleSheetTouchStart = React.useCallback((e: React.TouchEvent) => {
    sheetTouchStartY.current = e.touches[0].clientY;
    setSheetDragY(0);
  }, []);

  const handleSheetTouchMove = React.useCallback((e: React.TouchEvent) => {
    const delta = e.touches[0].clientY - sheetTouchStartY.current;
    if (delta > 0) setSheetDragY(delta); // only drag downward
  }, []);

  const handleSheetTouchEnd = React.useCallback(() => {
    if (sheetDragY > 80) {
      setFilterCalloutOpen(false);
    }
    setSheetDragY(0);
  }, [sheetDragY]);

  const popupFilterCount = React.useMemo(() => {
    const fieldKeys: (keyof IProjectFilters)[] = [
      "milestone", "status", "budget", "bu", "am", "leader", "member", "customer",
    ];
    return fieldKeys.filter((key) => Boolean(filters[key])).length;
  }, [filters]);
  const activeFilterCount = popupFilterCount + (filters.department ? 1 : 0);
  const hasAnyFilter = activeFilterCount > 0;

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
    if (historyPanelProject) {
      const closedId = historyPanelProject.id;
      setHighlightedProjectId(closedId);
      window.setTimeout(() => {
        setHighlightedProjectId((current) =>
          current === closedId ? null : current,
        );
      }, PROJECT_LIST_HIGHLIGHT_DURATION_MS);
    }
    setHistoryPanelProject(null);
    setProjectPanelActiveTab("detail");
    setHistoryWeeksOffset(1);
    setProjectPanelTimelineSteps([]);
    setProjectPanelLiveCodeStatus(null);
    setProjectPanelSyncError(null);
    setProjectPanelSyncLoading(false);
  }, [historyPanelProject]);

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

          const isLeaderOfProject = historyPanelProject.leaderEmail?.toLowerCase() === ctx.currentUser.email.toLowerCase();
          const isCreatorOfProject = historyPanelProject.authorEmail?.toLowerCase() === ctx.currentUser.email.toLowerCase();
          if (ctx.isUnitManager && !ctx.isManager && !isLeaderOfProject && !isCreatorOfProject && ctx.deptEmails && ctx.deptEmails.length > 0) {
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
      ...Array.from(codes)
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" }))
        .map((c) => ({ value: c, label: c })),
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
    const nameToValueMap = new Map<string, string>();
    ctx.filteredProjects.forEach((p) => {
      if (!p.am) return;
      const resolvedName = matchEmployeeName(p.am, employees) || formatProjectPerson(p.am) || p.am;
      if (!nameToValueMap.has(resolvedName)) {
        nameToValueMap.set(resolvedName, p.am);
      }
    });

    const titles = Array.from(nameToValueMap.entries())
      .sort((a, b) => a[0].localeCompare(b[0], "vi"))
      .map(([label, value]) => ({
        value,
        label,
      }));

    return [{ value: "", label: "Tất cả AM" }, ...titles];
  }, [ctx.filteredProjects, employees]);

  const leaderOptions = React.useMemo(() => {
    const titles = new Set(ctx.filteredProjects.map((p) => p.leaderName || "").filter(Boolean));
    return [{ value: "", label: "Tất cả người phụ trách" }, ...Array.from(titles).sort().map((t) => ({ value: t, label: t }))];
  }, [ctx.filteredProjects]);

  const memberOptions = React.useMemo(() => {
    const titles = new Set(ctx.filteredProjects.flatMap((p) => p.memberNames || []).filter(Boolean));
    return [{ value: "", label: "Tất cả thành viên" }, ...Array.from(titles).sort().map((t) => ({ value: t, label: t }))];
  }, [ctx.filteredProjects]);

  const departmentOptions = React.useMemo(() => {
    return [
      { value: "", label: "Tất cả phòng ban" },
      ...[...departments]
        .sort((a, b) => a.name.localeCompare(b.name, "vi"))
        .map((department) => ({ value: department.code, label: department.name })),
    ];
  }, [departments]);

  // ── Local filter after VM search ──────────────────────────────────────────
  const localFiltered = React.useMemo(() => {
    let items = ctx.filteredProjects;
    if (filters.bu) items = items.filter((p) => p.businessUnitCode === filters.bu);
    if (filters.milestone) items = items.filter((p) => p.milestoneTitle === filters.milestone);
    if (filters.status) items = items.filter((p) => p.statusTitle === filters.status);
    if (filters.budget) items = items.filter((p) => String(p.budget ?? "") === filters.budget);
    if (filters.customer) items = items.filter((p) => p.customer === filters.customer);
    if (filters.am) {
      items = items.filter((p) => {
        const projectAmName = matchEmployeeName(p.am, employees) || formatProjectPerson(p.am) || p.am;
        const filterAmName = matchEmployeeName(filters.am, employees) || formatProjectPerson(filters.am) || filters.am;
        return projectAmName.toLowerCase() === filterAmName.toLowerCase();
      });
    }
    if (filters.leader) items = items.filter((p) => p.leaderName === filters.leader);
    if (filters.member) items = items.filter((p) => p.memberNames?.includes(filters.member));
    if (filters.department) {
      const departmentEmails = new Set(deptMembersMap[filters.department] || []);
      items = items.filter((p) => {
        const leaderMatch = p.leaderEmail
          ? departmentEmails.has(p.leaderEmail.toLowerCase())
          : false;
        const memberMatch = p.memberEmails?.some((email) =>
          departmentEmails.has(email.toLowerCase()),
        ) ?? false;
        return leaderMatch || memberMatch;
      });
    }

    // Mặc định sort theo ngày cập nhật mới nhất trước (bao gồm cả cập nhật từ nhật ký công việc)
    items = [...items].sort((a, b) => {
      let timeA = a.modifiedAt ? new Date(a.modifiedAt).getTime() : 0;
      const wA = ctx.projectLatestWorklogMap?.[a.id];
      if (wA) {
        timeA = Math.max(timeA, new Date(wA).getTime());
      }

      let timeB = b.modifiedAt ? new Date(b.modifiedAt).getTime() : 0;
      const wB = ctx.projectLatestWorklogMap?.[b.id];
      if (wB) {
        timeB = Math.max(timeB, new Date(wB).getTime());
      }

      return timeB - timeA;
    });

    return items;
  }, [ctx.filteredProjects, filters, employees, deptMembersMap, ctx.projectLatestWorklogMap]);

  const [isExportModalOpen, setIsExportModalOpen] = React.useState(false);
  const [isExporting, setIsExporting] = React.useState(false);

  const filteredExportEmployees = React.useMemo(() => {
    if (ctx.isUnitManager && !ctx.isManager) {
      const lowerDeptEmails = new Set((ctx.deptEmails || []).map((e) => e.toLowerCase()));
      const currentEmail = ctx.currentUser?.email?.toLowerCase();
      return exportEmployees.filter(
        (emp) =>
          lowerDeptEmails.has(emp.email.toLowerCase()) ||
          emp.email.toLowerCase() === currentEmail,
      );
    }
    return exportEmployees;
  }, [ctx.isUnitManager, ctx.isManager, ctx.deptEmails, exportEmployees, ctx.currentUser?.email]);

  const handleExportExcelClick = React.useCallback(() => {
    setIsExportModalOpen(true);
  }, []);

  const handleExportExcelSubmit = React.useCallback(async (
    type: "list" | "matrix" | "worklogs",
    selectedEmployeeEmails?: string[],
    selectedDepartmentCodes?: string[]
  ) => {
    setIsExporting(true);
    try {
      if (type === "list") {
        await ProjectExportService.exportProjects(localFiltered, employees, {
          timeFilterMode: ctx.timeFilterMode,
          currentYear: ctx.currentYear,
          currentMonth: ctx.currentMonth,
          currentQuarter: ctx.currentQuarter,
          currentWeek: ctx.currentWeek,
          activeFiltersCount: activeFilterCount,
        }, ctx.context, selectedEmployeeEmails, selectedDepartmentCodes);
      } else if (type === "matrix") {
        await ProjectExportService.exportProjectEffortMatrix(localFiltered, employees, {
          timeFilterMode: ctx.timeFilterMode,
          currentYear: ctx.currentYear,
          currentMonth: ctx.currentMonth,
          currentQuarter: ctx.currentQuarter,
          currentWeek: ctx.currentWeek,
          activeFiltersCount: activeFilterCount,
        }, ctx.context, selectedEmployeeEmails, selectedDepartmentCodes);
      } else {
        await ProjectExportService.exportDetailedWorklogs(localFiltered, employees, {
          timeFilterMode: ctx.timeFilterMode,
          currentYear: ctx.currentYear,
          currentMonth: ctx.currentMonth,
          currentQuarter: ctx.currentQuarter,
          currentWeek: ctx.currentWeek,
          activeFiltersCount: activeFilterCount,
        }, ctx.context, selectedEmployeeEmails, selectedDepartmentCodes);
      }
      toast.success("Xuất file Excel thành công!");
      setIsExportModalOpen(false);
    } catch (err) {
      console.error("[ProjectListPage] Export Excel error:", err);
      toast.error("Không thể xuất file Excel.");
    } finally {
      setIsExporting(false);
    }
  }, [localFiltered, employees, ctx.timeFilterMode, ctx.currentYear, ctx.currentMonth, ctx.currentQuarter, ctx.currentWeek, activeFilterCount, ctx.context, toast]);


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

  React.useEffect(() => {
    const state = location.state as { highlightProjectId?: number } | null;
    if (state?.highlightProjectId) {
      setHighlightedProjectId(state.highlightProjectId);
      navigate(location.pathname, { replace: true, state: { ...location.state, highlightProjectId: undefined } });
    }
  }, [location.state, navigate]);

  React.useEffect(() => {
    const state = location.state as { openProjectId?: number; activeTab?: string } | null;
    if (state?.openProjectId && ctx.projects.length > 0) {
      const p = ctx.projects.find(item => item.id === state.openProjectId);
      if (p) {
        setHistoryPanelProject(p);
        setProjectPanelActiveTab((state.activeTab as any) || "detail");
        navigate(location.pathname, { replace: true, state: { ...location.state, openProjectId: undefined, activeTab: undefined } });
      }
    }
  }, [location.state, ctx.projects, navigate]);

  React.useEffect(() => {
    if (highlightedProjectId === null) return;

    const timeoutId = window.setTimeout(() => {
      const selector = `[data-project-id="${highlightedProjectId}"], [data-item-id="${highlightedProjectId}"]`;
      const element = document.querySelector(selector);
      if (element) {
        element.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }, 500);

    return () => window.clearTimeout(timeoutId);
  }, [highlightedProjectId]);

  // ── Column definitions ────────────────────────────────────────────────────
  const columns: Column<IProject>[] = React.useMemo(
    () => [
      {
        id: "updatedAt",
        title: "Cập nhật",
        width: "104px",
        align: "center",
        sortAccessor: (p) => {
          let d = p.modifiedAt ? new Date(p.modifiedAt) : null;
          const w = ctx.projectLatestWorklogMap?.[p.id];
          if (w) {
            const wDate = new Date(w);
            if (!d || wDate > d) {
              d = wDate;
            }
          }
          return d;
        },
        render: (p) => {
          let d = p.modifiedAt ? new Date(p.modifiedAt) : null;
          const w = ctx.projectLatestWorklogMap?.[p.id];
          if (w) {
            const wDate = new Date(w);
            if (!d || wDate > d) {
              d = wDate;
            }
          }

          if (!d) return <span className={styles.cellCenter}>—</span>;
          const weekNum = getISOWeekNumber(d);
          // Năm mode: highlight tuần hiện tại thực tế; các mode khác: highlight theo filter
          const now = new Date();
          const realWeek = getISOWeekNumber(now);
          const realYear = now.getFullYear();
          const hasMetadataUpdate = ctx.timeFilterMode === "year"
            ? (weekNum === realWeek && d.getFullYear() === realYear)
            : (weekNum === ctx.currentWeek && d.getFullYear() === ctx.currentYear);
          const hasWorklogUpdate = ctx.worklogProjectIds?.has(p.id) ?? false;
          const isCurrent = hasMetadataUpdate || hasWorklogUpdate;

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
        id: "projectCode",
        title: "Mã dự án",
        width: "150px",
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
        id: "projectName",
        title: "Tên dự án",
        width: "280px",
        align: "left",
        wrapText: true,
        sortAccessor: (p) => p.title,
        render: (p) => (
          <div
            className={`${styles.projectNameCell} ${styles.cellLeft}`}
            title={p.title}
          >
            {p.title}
          </div>
        ),
      },
      {
        id: "description",
        title: "Mô tả dự án",
        width: "220px",
        align: "left",
        wrapText: true,
        sortAccessor: (p) => p.description || "",
        render: (p) => (
          <div
            className={`${styles.currentProgressCell} ${styles.cellLeft}`}
            title={p.description || ""}
            style={{
              display: "-webkit-box",
              WebkitLineClamp: 2,
              WebkitBoxOrient: "vertical",
              overflow: "hidden",
            }}
          >
            {p.description || "—"}
          </div>
        ),
      },
      {
        id: "startDate",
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
        id: "milestone",
        title: "Giai đoạn",
        width: "110px",
        align: "center",
        wrapText: true,
        sortAccessor: (p) => p.milestoneTitle || "",
        render: (p) => <span className={`${styles.compactTextCell} ${styles.cellCenter}`}>{p.milestoneTitle || "—"}</span>,
      },
      {
        id: "status",
        title: "Kết quả dự án",
        width: "132px",
        align: "center",
        wrapText: true,
        sortAccessor: (p) => p.statusTitle || "",
        render: (p) => <span className={`${styles.compactTextCell} ${styles.cellCenter}`}>{p.statusTitle || "—"}</span>,
      },
      {
        id: "budget",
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
        id: "customer",
        title: "Khách hàng",
        width: "128px",
        align: "left",
        wrapText: true,
        sortAccessor: (p) => p.customer,
        render: (p) => (
          <div
            className={`${styles.compactTextCell} ${styles.cellLeft}`}
            title={p.customer || ""}
            style={{
              display: "-webkit-box",
              WebkitLineClamp: 2,
              WebkitBoxOrient: "vertical",
              overflow: "hidden",
            }}
          >
            {p.customer || "—"}
          </div>
        ),
      },
      {
        id: "businessUnit",
        title: "BU",
        width: "58px",
        align: "center",
        sortAccessor: (p) => p.businessUnitCode,
        render: (p) => <span className={styles.cellCenter}>{p.businessUnitCode || "—"}</span>,
      },
      {
        id: "am",
        title: "AM",
        width: "84px",
        align: "left",
        wrapText: true,
        sortAccessor: (p) => p.am,
        render: (p) => {
          const fullName = matchEmployeeName(p.am, employees);
          const initials = formatProjectPerson(p.am) || "—";
          return (
            <span
              className={`${styles.compactTextCell} ${styles.cellLeft}`}
              title={fullName || initials}
            >
              {initials}
            </span>
          );
        },
      },
      {
        id: "leader",
        title: "Phụ trách",
        width: "96px",
        align: "left",
        wrapText: true,
        sortAccessor: (p) => p.leaderName || "",
        render: (p) => <span className={`${styles.compactTextCell} ${styles.cellLeft}`}>{formatProjectPerson(p.leaderEmail) || "—"}</span>,
      },
      {
        id: "members",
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
        id: "actions",
        title: "Hành động",
        width: "96px",
        align: "center",
        render: (p: IProject) => {
          const canEdit = ctx.canEditProject(p);
          const isCrossDept = p.memberEmails && p.memberEmails.length > 0 && ctx.isUnitManager && (() => {
            const allowedSet = new Set(ctx.deptEmails.map(e => e.toLowerCase()));
            return p.memberEmails.some(email => !allowedSet.has(email.toLowerCase()));
          })();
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
                  {(ctx.isManager || (ctx.isUnitManager && !isCrossDept)) && (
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
                  )}
                </>
              )}
            </div>
          );
        },
      },
    ],
    [ctx, navigate, openProjectDetail, openProjectPanel],
  );

  const orderedColumns = React.useMemo(() => {
    const byId = new Map(
      columns.map((column, index) => [column.id || `column-${index}`, column]),
    );
    const ordered = tablePreference.columnOrder
      .map((columnId) => byId.get(columnId))
      .filter((column): column is Column<IProject> => Boolean(column));
    const orderedIds = new Set(ordered.map((column) => column.id));
    columns.forEach((column) => {
      if (!orderedIds.has(column.id)) ordered.push(column);
    });
    return ordered;
  }, [columns, tablePreference.columnOrder]);

  const visibleColumns = React.useMemo(() => {
    const hiddenColumnIds = new Set(tablePreference.hiddenColumnIds);
    return orderedColumns.filter(
      (column) => !column.id || !hiddenColumnIds.has(column.id),
    );
  }, [orderedColumns, tablePreference.hiddenColumnIds]);

  const handleApplyColumnPreferences = React.useCallback(async (
    columnOrder: string[],
    hiddenColumnIds: string[],
  ) => {
    await tablePreference.savePreferences(columnOrder, hiddenColumnIds);
    toast.success("Đã lưu cách hiển thị cột của bạn.");
  }, [tablePreference.savePreferences, toast]);

  const handleResetColumnOrder = React.useCallback(async () => {
    await tablePreference.resetToDefault();
    toast.success("Đã khôi phục thứ tự cột mặc định.");
  }, [tablePreference.resetToDefault, toast]);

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
              {ctx.isManager && (
                <DropdownField
                  label="Phòng ban"
                  options={departmentOptions}
                  value={filters.department}
                  className={styles.departmentQuickFilter}
                  onChange={(department) => {
                    setFilters((previous) => ({ ...previous, department }));
                    setPendingFilters((previous) => ({ ...previous, department }));
                  }}
                />
              )}
              <button
                type="button"
                ref={filterBtnRef}
                className={`${styles.filterBtn} ${popupFilterCount > 0 || filterCalloutOpen ? styles.activeFilter : ""}`}
                onClick={() => {
                  setPendingFilters(filters);
                  setFilterCalloutOpen(true);
                }}
              >
                Bộ lọc
              </button>

              {!isMobile && (
                <button
                  type="button"
                  className={formControlStyles.buttonGhost}
                  onClick={() => setColumnCustomizerOpen(true)}
                  disabled={tablePreference.loading}
                  title={tablePreference.error || "Thay đổi thứ tự các cột"}
                >
                  <Icon iconName="ColumnOptions" style={{ marginRight: 6 }} />
                  Sắp xếp cột
                </button>
              )}

              {(ctx.isManager || ctx.isUnitManager) && !isMobile && (
                <button
                  type="button"
                  className={formControlStyles.buttonGhost}
                  onClick={handleExportExcelClick}
                  disabled={isExporting}
                >
                  <Icon iconName="ExcelDocument" style={{ marginRight: 6 }} />
                  Xuất Excel
                </button>
              )}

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
          <ProjectListMobile
            paginatedItems={paginatedItems as IProject[]}
            isFirstLoad={isFirstLoad}
            localSearch={localSearch}
            hasAnyFilter={hasAnyFilter}
            highlightedProjectId={highlightedProjectId}
            openProjectDetail={openProjectDetail}
            onEditClick={(project) => {
              saveReturnState(project.id);
              navigate(`/projects/edit/${project.id}`);
            }}
            isManager={isManager}
            handleSyncClick={handleSyncClick}
            employees={employees}
            currentPage={currentPage}
            totalPages={totalPages}
            pageSize={pageSize}
            totalItems={localFiltered.length}
            setCurrentPage={setCurrentPage}
            setPageSize={setPageSize}
          />
        ) : (
          <ProjectListDesktop
            paginatedItems={paginatedItems as IProject[]}
            columns={visibleColumns}
            isFirstLoad={isFirstLoad}
            projectTableScrollRef={projectTableScrollRef}
            getProjectRowStyle={getProjectRowStyle}
            currentPage={currentPage}
            totalPages={totalPages}
            pageSize={pageSize}
            totalItems={localFiltered.length}
            setCurrentPage={setCurrentPage}
            setPageSize={setPageSize}
            localSearch={localSearch}
            hasAnyFilter={hasAnyFilter}
            openProjectPanel={openProjectPanel}
          />
        )}

        <ColumnCustomizerPanel
          isOpen={columnCustomizerOpen}
          columns={PROJECT_COLUMN_OPTIONS}
          columnOrder={tablePreference.columnOrder}
          hiddenColumnIds={tablePreference.hiddenColumnIds}
          loading={tablePreference.loading}
          saving={tablePreference.saving}
          onClose={() => setColumnCustomizerOpen(false)}
          onApply={handleApplyColumnPreferences}
          onReset={handleResetColumnOrder}
        />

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
              backgroundColor: "#ffffff",
              color: "#1f2937",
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
                <DropdownField label="BU" options={buOptions} value={pendingFilters.bu}
                  onChange={(v) => setPendingFilters(p => ({ ...p, bu: v }))} />
                <DropdownField label="AM" options={amOptions} value={pendingFilters.am}
                  onChange={(v) => setPendingFilters(p => ({ ...p, am: v }))} />
                <DropdownField label="Phụ trách" options={leaderOptions} value={pendingFilters.leader}
                  onChange={(v) => setPendingFilters(p => ({ ...p, leader: v }))} />
                <DropdownField label="Thành viên" options={memberOptions} value={pendingFilters.member}
                  onChange={(v) => setPendingFilters(p => ({ ...p, member: v }))} />
                <DropdownField label="Kết quả dự án" options={statusOptions} value={pendingFilters.status}
                  onChange={(v) => setPendingFilters(p => ({ ...p, status: v }))} />
                <DropdownField label="Giai đoạn" options={milestoneOptions} value={pendingFilters.milestone}
                  onChange={(v) => setPendingFilters(p => ({ ...p, milestone: v }))} />
                <DropdownField label="Khách hàng / Đối tác" options={customerOptions} value={pendingFilters.customer}
                  onChange={(v) => setPendingFilters(p => ({ ...p, customer: v }))} />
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
          <div
            className={styles.mobileFilterSheet}
            style={{
              transform: sheetDragY > 0 ? `translateY(${sheetDragY}px)` : undefined,
              transition: sheetDragY > 0 ? "none" : "transform 0.3s cubic-bezier(0.32, 0.72, 0, 1)",
            }}
          >
            {/* Drag handle — touch zone for swipe-to-dismiss */}
            <div
              style={{ display: "flex", justifyContent: "center", padding: "14px 0 6px", flexShrink: 0, cursor: "grab" }}
              onTouchStart={handleSheetTouchStart}
              onTouchMove={handleSheetTouchMove}
              onTouchEnd={handleSheetTouchEnd}
            >
              <div style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: sheetDragY > 40 ? "#006aad" : "#d1d5db", transition: "background-color 0.2s" }} />
            </div>

            {/* Header */}
            <div style={{ display: "flex", alignItems: "center", padding: "4px 16px 12px", borderBottom: "1px solid #e5e7eb", flexShrink: 0, gap: 8 }}>
              <span style={{ fontWeight: 700, fontSize: 16, color: "#111827", flex: 1 }}>Bộ lọc</span>
              {popupFilterCount > 0 && (
                <span style={{ fontSize: 12, fontWeight: 600, backgroundColor: "#006aad", color: "#fff", borderRadius: 10, padding: "2px 8px" }}>
                  {popupFilterCount}
                </span>
              )}
              <button
                type="button"
                onClick={() => setFilterCalloutOpen(false)}
                style={{ border: "none", background: "none", fontSize: 22, cursor: "pointer", color: "#6b7280", lineHeight: 1, minWidth: 44, minHeight: 44, display: "flex", alignItems: "center", justifyContent: "center" }}
                title="Đóng"
                aria-label="Đóng bộ lọc"
              >
                ×
              </button>
            </div>

            {/* Scrollable filter fields — 1 column, touch-friendly */}
            <div style={{ overflowY: "auto", flex: 1, padding: "16px", display: "flex", flexDirection: "column", gap: 16 }}>
              <DropdownField label="BU" options={buOptions} value={pendingFilters.bu}
                onChange={(v) => setPendingFilters(p => ({ ...p, bu: v }))} />
              <DropdownField label="AM" options={amOptions} value={pendingFilters.am}
                onChange={(v) => setPendingFilters(p => ({ ...p, am: v }))} />
              <DropdownField label="Phụ trách" options={leaderOptions} value={pendingFilters.leader}
                onChange={(v) => setPendingFilters(p => ({ ...p, leader: v }))} />
              <DropdownField label="Thành viên" options={memberOptions} value={pendingFilters.member}
                onChange={(v) => setPendingFilters(p => ({ ...p, member: v }))} />
              <DropdownField label="Kết quả dự án" options={statusOptions} value={pendingFilters.status}
                onChange={(v) => setPendingFilters(p => ({ ...p, status: v }))} />
              <DropdownField label="Giai đoạn" options={milestoneOptions} value={pendingFilters.milestone}
                onChange={(v) => setPendingFilters(p => ({ ...p, milestone: v }))} />
              <DropdownField label="Khách hàng / Đối tác" options={customerOptions} value={pendingFilters.customer}
                onChange={(v) => setPendingFilters(p => ({ ...p, customer: v }))} />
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

      {/* ── Project Side Panel ── */}
      {historyPanelProject && (
        <SidePanel
          isOpen={!!historyPanelProject}
          onClose={closeProjectPanel}
          title="Thông tin dự án"
          headerIcon="ProjectCollection"
          width="extra-wide"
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
              <div className={styles.projectPanelActions}>
                {ctx.canEditProject(historyPanelProject) && (
                  <EditButton
                    variant="ghost"
                    className={styles.projectPanelEditBtn}
                    onClick={() => {
                      saveReturnState(historyPanelProject.id);
                      navigate(`/projects/edit/${historyPanelProject.id}`);
                    }}
                  />
                )}
                {canUseProjectSync && (
                  <span className={styles.projectPanelSyncStatus}>
                    {getPanelSyncStatusLabel(historyPanelProject, projectPanelOfficialCode)}
                  </span>
                )}
              </div>
            </div>

            <div className={styles.projectPanelTabs}>
              <TabBar
                tabs={projectPanelTabs}
                activeId={projectPanelActiveTab}
                onChange={(tabId) => setProjectPanelActiveTab(tabId as ProjectPanelTabId)}
              />
            </div>

            {/* Tab: Chi tiết */}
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
                <ProjectPanelField label="AM" value={matchEmployeeName(historyPanelProject.am, employees) || formatProjectPerson(historyPanelProject.am) || "—"} />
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

            {/* Tab: Đồng bộ */}
            {projectPanelActiveTab === "sync" && (
              <ProjectSyncTab
                project={historyPanelProject}
                officialCode={projectPanelOfficialCode}
                trackingToken={projectPanelTrackingToken}
                syncStatusLabel={getPanelSyncStatusLabel(historyPanelProject, projectPanelOfficialCode)}
                canFollowProject={canFollowProjectFromPanel}
                isSyncSearching={isSyncSearching}
                isSyncConfirming={isSyncConfirming}
                syncLoading={projectPanelSyncLoading}
                syncError={projectPanelSyncError}
                timelineSteps={projectPanelTimelineSteps}
                onFollowClick={() => handleSyncClick(historyPanelProject)}
              />
            )}

            {/* Tab: Báo cáo */}
            {projectPanelActiveTab === "report" && (
              <div className={styles.projectPanelSyncBody} style={{ display: "flex", flexDirection: "column", gap: 16, padding: 16 }}>
                <ProjectReportTab
                  loading={projectReportsLoading}
                  reports={projectReports}
                  weekGroups={projectReportWeekGroups}
                  scrollTargetWeekKey={projectReportScrollTargetWeekKey}
                  reportWeekRefs={reportWeekRefs}
                />
              </div>
            )}

            {/* Tab: Lịch sử */}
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

      {/* ── Modal Tùy chọn Xuất Excel ── */}
      <ExportOptionsModal
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
        onSubmit={handleExportExcelSubmit}
        isExporting={isExporting}
        timeFilterMode={ctx.timeFilterMode}
        currentYear={ctx.currentYear}
        currentMonth={ctx.currentMonth}
        currentQuarter={ctx.currentQuarter}
        currentWeek={ctx.currentWeek}
        activeFilterCount={activeFilterCount}
        employees={filteredExportEmployees}
        departments={departments}
        deptMembersMap={deptMembersMap}
        isManager={ctx.isManager}
      />

    </DataLoader>
  );
};

export default ProjectListPage;
