import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import DataTable, { type Column } from "@core/ui/table/DataTable";
import { SearchBox, InlineAlert, formControlStyles, PaginationControls, SearchableDropdown } from "@core/ui";
import type { IWorklog, ActivityType } from "../../../models/IWorklog";
import { ACTIVITY_TYPE_LABELS } from "../../../models/IWorklog";
import type { IMyProjectStatus } from "../../../viewmodels/useWorklogListVM";
import type { WorklogScope } from "../../../services/WorklogService";
import { useReportContext } from "../../../context/ReportContext";
import { navigateWeek, getWeekRange, getWeeksInYear } from "../../../services/WeekHelper";
import styles from "../ListPage.module.scss";
import { useResetScroll } from "@core/hooks";

const DESKTOP_TABS: { key: ActivityType | "All"; label: string }[] = [
  { key: "All", label: "Tất cả" },
  { key: "Project", label: "Dự án" },
  { key: "Learning", label: "Học tập" },
  { key: "Seminar", label: "Hội thảo" },
  { key: "Other", label: "Khác" },
];

interface IWorklogListDesktopProps {
  activeMainTab: "work" | "logs";
  setActiveMainTab: (tab: "work" | "logs") => void;
  showWorkTab: boolean;
  renderTimeControls: () => React.ReactNode;
  desktopSearch: string;
  setDesktopSearch: (val: string) => void;
  canCreate: boolean;
  openCreateWorklog: (prefill?: { preselectedProjectId?: number }) => void;
  canViewDepartment: boolean;
  canViewCenter: boolean;
  navigate: (path: string) => void;
  desktopTypeTab: ActivityType | "All";
  setDesktopTypeTab: (tab: ActivityType | "All") => void;
  setCurrentPage: (page: number) => void;

  // Projects
  paginatedProjects: IMyProjectStatus[];
  projectColumns: Column<IMyProjectStatus>[];
  projectsLoading: boolean;
  getProjectRowStyle: (item: IMyProjectStatus) => React.CSSProperties | undefined;
  projectCurrentPage: number;
  projectTotalPages: number;
  projectPageSize: number;
  projectTotalItems: number;
  setProjectCurrentPage: (page: number) => void;
  setProjectPageSize: (size: number) => void;

  // Worklogs
  error: string | null;
  paginatedItems: IWorklog[];
  columns: Column<IWorklog>[];
  isFirstLoad: boolean;
  getWorklogRowStyle: (item: IWorklog) => React.CSSProperties | undefined;
  setDetailItem: (item: IWorklog) => void;
  currentPage: number;
  totalPages: number;
  pageSize: number;
  totalItems: number;
  setPageSize: (size: number) => void;

  // Scope sub-tabs (Manager/UnitManager)
  isManager: boolean;
  isUnitManager: boolean;
  viewScope: WorklogScope;
  setViewScope: (scope: WorklogScope) => void;

  // Scope filters (desktop inline)
  filterEmployeeEmail: string | null;
  setFilterEmployeeEmail: (email: string | null) => void;
  employeeOptions: { value: string; label: string }[];
  filterRiskOnly: boolean;
  setFilterRiskOnly: (val: boolean) => void;

  // Matrix View States
  viewMode: "list" | "matrix";
  setViewMode: (mode: "list" | "matrix") => void;
  matrixPage: number;
  setMatrixPage: (page: number) => void;
  matrixPageSize: number;
  setMatrixPageSize: (size: number) => void;
}

interface IMatrixRow {
  key: string;
  employeeEmail: string;
  employeeName: string;
  title: string;
  code?: string;
  weeks: Record<string, { logs: IWorklog[]; totalEffort: number }>;
}

export const WorklogListDesktop: React.FC<IWorklogListDesktopProps> = ({
  activeMainTab,
  setActiveMainTab,
  showWorkTab,
  renderTimeControls,
  desktopSearch,
  setDesktopSearch,
  canCreate,
  openCreateWorklog,
  canViewDepartment,
  canViewCenter,
  navigate,
  desktopTypeTab,
  setDesktopTypeTab,
  setCurrentPage,
  paginatedProjects,
  projectColumns,
  projectsLoading,
  getProjectRowStyle,
  projectCurrentPage,
  projectTotalPages,
  projectPageSize,
  projectTotalItems,
  setProjectCurrentPage,
  setProjectPageSize,
  error,
  paginatedItems,
  columns,
  isFirstLoad,
  getWorklogRowStyle,
  setDetailItem,
  currentPage,
  totalPages,
  pageSize,
  totalItems,
  setPageSize,
  isManager,
  isUnitManager,
  viewScope,
  setViewScope,
  filterEmployeeEmail,
  setFilterEmployeeEmail,
  employeeOptions,
  filterRiskOnly,
  setFilterRiskOnly,
  viewMode,
  setViewMode,
  matrixPage,
  setMatrixPage,
  matrixPageSize,
  setMatrixPageSize,
}) => {
  const ctx = useReportContext();
  const isLogsTab = activeMainTab === "logs";
  const showScopeTabs = isLogsTab && (isManager || isUnitManager);
  const showScopeFilters = showScopeTabs && viewScope !== "own";

  const [detailRow, setDetailRow] = React.useState<IMatrixRow | null>(null);



  // Scroll and Drag states for Matrix Table
  const matrixScrollContainerRef = React.useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = React.useState(false);
  const [startX, setStartX] = React.useState(0);
  const [scrollLeftState, setScrollLeftState] = React.useState(0);

  const isDragActiveRef = React.useRef(false);
  const hasMovedRef = React.useRef(false);
  const dragStartPosRef = React.useRef({ x: 0, y: 0 });

  // Tự động cuộn nội bộ Bảng tuần (Matrix Table) về đầu dòng khi chuyển trang
  useResetScroll(matrixScrollContainerRef, matrixPage);

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!matrixScrollContainerRef.current) return;
    const target = e.target as HTMLElement;
    // Only bypass drag if clicking on actual buttons or links
    if (target.closest("button") || target.closest("a")) {
      return;
    }
    isDragActiveRef.current = true;
    hasMovedRef.current = false;
    dragStartPosRef.current = { x: e.clientX, y: e.clientY };

    setIsDragging(true);
    setStartX(e.pageX - matrixScrollContainerRef.current.offsetLeft);
    setScrollLeftState(matrixScrollContainerRef.current.scrollLeft);
  };

  const handleMouseLeave = () => {
    isDragActiveRef.current = false;
    setIsDragging(false);
  };

  const handleMouseUp = () => {
    isDragActiveRef.current = false;
    setIsDragging(false);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isDragActiveRef.current || !matrixScrollContainerRef.current) return;

    const deltaX = Math.abs(e.clientX - dragStartPosRef.current.x);
    const deltaY = Math.abs(e.clientY - dragStartPosRef.current.y);

    // If moved more than 5px, it's a drag gesture
    if (deltaX > 5 || deltaY > 5) {
      hasMovedRef.current = true;
    }

    if (hasMovedRef.current) {
      e.preventDefault();
      const x = e.pageX - matrixScrollContainerRef.current.offsetLeft;
      const walk = (x - startX) * 1.5;
      matrixScrollContainerRef.current.scrollLeft = scrollLeftState - walk;
    }
  };

  const handleCardClick = (e: React.MouseEvent, log: IWorklog) => {
    if (hasMovedRef.current) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    setDetailItem(log);
  };

  const selectedWeek = ctx.currentWeek;
  const selectedYear = ctx.currentYear;

  // Calculate weeks dynamically based on timeFilterMode
  const weeksRange = React.useMemo(() => {
    const timeFilterMode = ctx.timeFilterMode;
    const currentYear = ctx.currentYear;

    if (timeFilterMode === "week") {
      // Show 3 past weeks, the selected week, and 3 future weeks (Total: 7 weeks)
      const list: { week: number; year: number; label: string }[] = [];
      let curr = { week: selectedWeek, year: selectedYear };
      for (let k = 0; k < 3; k++) {
        curr = navigateWeek(curr.week, curr.year, "next");
      }
      for (let i = 0; i < 7; i++) {
        const range = getWeekRange(curr.week, curr.year);
        const fmt = (d: Date): string =>
          `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
        list.unshift({
          week: curr.week,
          year: curr.year,
          label: `Tuần ${curr.week} (${fmt(range.start)} - ${fmt(range.end)})`,
        });
        curr = navigateWeek(curr.week, curr.year, "prev");
      }
      return list;
    }

    if (timeFilterMode === "month") {
      // Get all weeks overlapping with the selected month
      const month = ctx.currentMonth; // 1-12
      const year = ctx.currentYear;
      const startOfMonth = new Date(year, month - 1, 1);
      const endOfMonth = new Date(year, month, 0);

      const list: { week: number; year: number; label: string }[] = [];
      const weeks = getWeeksInYear(year);
      weeks.forEach((wOpt) => {
        const range = getWeekRange(wOpt.value, year);
        if (range.start <= endOfMonth && range.end >= startOfMonth) {
          const fmt = (d: Date): string =>
            `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
          list.push({
            week: wOpt.value,
            year,
            label: `Tuần ${wOpt.value} (${fmt(range.start)} - ${fmt(range.end)})`,
          });
        }
      });
      return list;
    }

    if (timeFilterMode === "quarter") {
      // Get all weeks overlapping with the selected quarter
      const quarter = ctx.currentQuarter; // 1-4
      const year = ctx.currentYear;
      const startMonth = (quarter - 1) * 3;
      const startOfQuarter = new Date(year, startMonth, 1);
      const endOfQuarter = new Date(year, startMonth + 3, 0);

      const list: { week: number; year: number; label: string }[] = [];
      const weeks = getWeeksInYear(year);
      weeks.forEach((wOpt) => {
        const range = getWeekRange(wOpt.value, year);
        if (range.start <= endOfQuarter && range.end >= startOfQuarter) {
          const fmt = (d: Date): string =>
            `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
          list.push({
            week: wOpt.value,
            year,
            label: `Tuần ${wOpt.value} (${fmt(range.start)} - ${fmt(range.end)})`,
          });
        }
      });
      return list;
    }

    // "year": Show only weeks containing worklogs in ctx.filteredWorklogs to prevent excessive column width, plus current week and next week
    const weeksMap = new Map<string, { week: number; year: number }>();
    ctx.filteredWorklogs.forEach((w) => {
      const key = `${w.year}-W${w.week}`;
      if (!weeksMap.has(key)) {
        weeksMap.set(key, { week: w.week, year: w.year });
      }
    });

    const today = new Date();
    const d = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()));
    const dayNum = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    const currentWeekNum = Math.ceil((((d.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
    const currentWeekYear = d.getUTCFullYear();

    if (currentYear === currentWeekYear) {
      const keyCur = `${currentWeekYear}-W${currentWeekNum}`;
      if (!weeksMap.has(keyCur)) {
        weeksMap.set(keyCur, { week: currentWeekNum, year: currentWeekYear });
      }
      
      let temp = { week: currentWeekNum, year: currentWeekYear };
      for (let f = 0; f < 3; f++) {
        temp = navigateWeek(temp.week, temp.year, "next");
        const keyF = `${temp.year}-W${temp.week}`;
        if (!weeksMap.has(keyF)) {
          weeksMap.set(keyF, { week: temp.week, year: temp.year });
        }
      }
    }

    return Array.from(weeksMap.values())
      .sort((a, b) => (a.year !== b.year ? a.year - b.year : a.week - b.week))
      .map((item) => {
        const range = getWeekRange(item.week, item.year);
        const fmt = (d: Date): string =>
          `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
        return {
          week: item.week,
          year: item.year,
          label: `Tuần ${item.week} (${fmt(range.start)} - ${fmt(range.end)})`,
        };
      });
  }, [selectedWeek, selectedYear, ctx.timeFilterMode, ctx.currentMonth, ctx.currentQuarter, ctx.filteredWorklogs]);

  // Aggregate matrix rows from filteredWorklogs
  const matrixRows = React.useMemo(() => {
    const rawLogs = ctx.filteredWorklogs;
    const rowsMap = new Map<string, IMatrixRow>();

    rawLogs.forEach((w) => {
      const projectKey = w.projectId ? `Project_${w.projectId}` : `Type_${w.activityType}`;
      const rowKey = `${w.employeeEmail.toLowerCase()}_${projectKey}`;

      if (!rowsMap.has(rowKey)) {
        const title = w.projectTitle || w.planTitle || (ACTIVITY_TYPE_LABELS[w.activityType] || w.activityType);

        // Find project code in projects list
        const project = ctx.allProjects?.find((p) => p.id === w.projectId);
        const code = project ? (project.projectCode || project.internalCode) : undefined;

        rowsMap.set(rowKey, {
          key: rowKey,
          employeeEmail: w.employeeEmail,
          employeeName: w.employeeName,
          title,
          code,
          weeks: {},
        });
      }

      const row = rowsMap.get(rowKey)!;
      const weekKey = `${w.year}-W${w.week}`;

      if (!row.weeks[weekKey]) {
        row.weeks[weekKey] = { logs: [], totalEffort: 0 };
      }

      row.weeks[weekKey].logs.push(w);
      row.weeks[weekKey].totalEffort += w.effort || 0;
    });

    return Array.from(rowsMap.values()).sort((a, b) => {
      let effortA = 0;
      let effortB = 0;
      weeksRange.forEach((w) => {
        const weekKey = `${w.year}-W${w.week}`;
        effortA += a.weeks[weekKey]?.totalEffort || 0;
        effortB += b.weeks[weekKey]?.totalEffort || 0;
      });

      const hasEffortA = effortA > 0;
      const hasEffortB = effortB > 0;

      if (hasEffortA && !hasEffortB) return -1;
      if (!hasEffortA && hasEffortB) return 1;

      const cmp = a.employeeName.localeCompare(b.employeeName, "vi");
      if (cmp !== 0) return cmp;
      return a.title.localeCompare(b.title, "vi");
    });
  }, [ctx.filteredWorklogs, ctx.allProjects, weeksRange]);

  // Pagination for Matrix View
  const matrixTotalPages = Math.ceil(matrixRows.length / matrixPageSize) || 1;
  const paginatedMatrixRows = React.useMemo(() => {
    const offset = (matrixPage - 1) * matrixPageSize;
    return matrixRows.slice(offset, offset + matrixPageSize);
  }, [matrixRows, matrixPage, matrixPageSize]);



  // Compute current week in ISO 8601
  const currentWeekInfo = React.useMemo(() => {
    const today = new Date();
    const d = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()));
    const dayNum = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    const weekNo = Math.ceil((((d.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
    return {
      week: weekNo,
      year: d.getUTCFullYear()
    };
  }, []);

  React.useEffect(() => {
    if (matrixScrollContainerRef.current) {
      // Use requestAnimationFrame to ensure the browser has rendered the columns and scrollWidth is populated
      requestAnimationFrame(() => {
        if (matrixScrollContainerRef.current) {
          matrixScrollContainerRef.current.scrollLeft = matrixScrollContainerRef.current.scrollWidth;
        }
      });
    }
  }, [paginatedMatrixRows, weeksRange, viewMode]);

  // Prevent blank pages when filters change the row count
  React.useEffect(() => {
    if (matrixPage > matrixTotalPages) {
      setMatrixPage(1);
    }
  }, [matrixTotalPages, matrixPage, setMatrixPage]);

  return (
    <div className={styles.listPageWrap}>
      {/* Row 1: Title + Main Tabs (Dự án / Nhật ký) */}
      <div className={styles.headerLayout} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid #bae6fd", paddingBottom: 10, marginBottom: 12 }}>
        <h2 style={{ display: "flex", alignItems: "center", gap: 10, margin: 0, fontSize: 18 }}>
          <Icon iconName="WorkItem" style={{ fontSize: 20, color: "#006aad" }} />
          {activeMainTab === "work" ? "Dự án của tôi" : "Nhật ký công việc"}
        </h2>

        {/* Main tabs */}
        {showWorkTab && (
          <div className={styles.mainTabs} style={{ borderBottom: "none", marginBottom: 0 }}>
            <button
              type="button"
              className={`${styles.mainTab} ${activeMainTab === "work" ? styles.mainTabActive : ""}`}
              onClick={() => setActiveMainTab("work")}
            >
              <Icon iconName="ProjectDocument" />
              Dự án của tôi
            </button>
            <button
              type="button"
              className={`${styles.mainTab} ${activeMainTab === "logs" ? styles.mainTabActive : ""}`}
              onClick={() => setActiveMainTab("logs")}
            >
              <Icon iconName="BulletedList" />
              Nhật ký
            </button>
          </div>
        )}
      </div>

      <div className={styles.headerContainer} style={{ gap: 8, marginBottom: 12 }}>
        {/* Row 2: Time filter + Scope Tabs (Của tôi / Theo trung tâm) + Search & action buttons */}
        <div className={styles.actions} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
            {/* Time controls */}
            {renderTimeControls()}

            {/* Scope tabs */}
            {showScopeTabs && (
              <>
                <div style={{ width: 1, height: 20, background: "#cbd5e1", margin: "0 4px" }} />
                <div className={styles.scopeTabs}>
                  <button
                    type="button"
                    className={`${styles.scopeTab} ${viewScope === "own" ? styles.scopeTabActive : ""}`}
                    onClick={() => setViewScope("own")}
                  >
                    <Icon iconName="Contact" />
                    Của tôi
                  </button>
                  {isUnitManager && !isManager && (
                    <button
                      type="button"
                      className={`${styles.scopeTab} ${viewScope === "department" ? styles.scopeTabActive : ""}`}
                      onClick={() => setViewScope("department")}
                    >
                      <Icon iconName="People" />
                      Theo phòng
                    </button>
                  )}
                  {isManager && (
                    <button
                      type="button"
                      className={`${styles.scopeTab} ${viewScope === "center" ? styles.scopeTabActive : ""}`}
                      onClick={() => setViewScope("center")}
                    >
                      <Icon iconName="Org" />
                      Theo trung tâm
                    </button>
                  )}
                </div>
              </>
            )}
          </div>

          <div className={styles.rightActions}>
            <SearchBox
              value={desktopSearch}
              onChange={setDesktopSearch}
              placeholder="Tìm kiếm..."
              className={styles.searchWrap}
            />
            {canCreate && isLogsTab && (
              <button
                type="button"
                className={formControlStyles.buttonPrimary}
                onClick={() => openCreateWorklog()}
              >
                <Icon iconName="Add" style={{ marginRight: 6 }} />
                Tạo mới
              </button>
            )}
            {(canViewDepartment || canViewCenter) && (
              <button
                type="button"
                className={formControlStyles.buttonSecondary}
                onClick={() => navigate("/reports/weekly")}
              >
                <Icon iconName="ReportDocument" style={{ marginRight: 6 }} />
                Báo cáo tuần
              </button>
            )}
          </div>
        </div>

        {/* Row 3: Activity Type Tabs + Manager Scope Filters + View Mode Toggle (Logs Tab only) */}
        {isLogsTab && (
          <div className={styles.typeTabs} style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", flexWrap: "wrap", gap: "10px 16px", marginTop: 4 }}>
            <div style={{ display: "flex", alignItems: "flex-end", gap: 12, flexWrap: "wrap", flex: 1 }}>
              {/* Activity Type Tabs */}
              <div style={{ display: "flex", gap: 8 }}>
                {DESKTOP_TABS.map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    className={`${styles.typeTab} ${desktopTypeTab === tab.key ? styles.typeTabActive : ""}`}
                    onClick={() => {
                      setDesktopTypeTab(tab.key);
                      setCurrentPage(1);
                    }}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* Manager Scope Filters (Employee selection + Risk toggle button) inline next to type tabs */}
              {showScopeFilters && (
                <>
                  <div style={{ width: 1, height: 18, background: "#cbd5e1", margin: "0 4px 6px 4px" }} />
                  <div className={styles.scopeFilters} style={{ margin: "0 0 6px 0", padding: 0, gap: 8, display: "flex", alignItems: "center" }}>
                    <div className={styles.scopeFilterDropdown} style={{ width: 180 }}>
                      <SearchableDropdown
                        placeholder="Tất cả nhân viên"
                        value={filterEmployeeEmail}
                        options={employeeOptions.map((opt) => ({ label: opt.label, value: opt.value }))}
                        onChange={(val) => {
                          setFilterEmployeeEmail(val || null);
                          setCurrentPage(1);
                        }}
                        className={styles.scopeFilterSearchable}
                      />
                    </div>
                    <button
                      type="button"
                      className={`${styles.scopeFilterToggle} ${filterRiskOnly ? styles.scopeFilterToggleActive : ""}`}
                      onClick={() => {
                        setFilterRiskOnly(!filterRiskOnly);
                        setCurrentPage(1);
                      }}
                      style={{ height: 34, borderRadius: 8 }}
                    >
                      <Icon iconName="Warning" />
                      Có rủi ro
                    </button>
                  </div>
                </>
              )}
            </div>

            {/* View Mode Segmented Controls */}
            {viewScope !== "own" && (
              <div className={styles.viewModeToggle} style={{ marginBottom: 6 }}>
                <button
                  type="button"
                  className={`${styles.viewModeBtn} ${viewMode === "matrix" ? styles.viewModeBtnActive : ""}`}
                  onClick={() => setViewMode("matrix")}
                  title="Hiển thị dạng bảng tuần tự như Excel"
                >
                  <Icon iconName="Table" /> Bảng tuần
                </button>
                <button
                  type="button"
                  className={`${styles.viewModeBtn} ${viewMode === "list" ? styles.viewModeBtnActive : ""}`}
                  onClick={() => setViewMode("list")}
                  title="Hiển thị dạng danh sách chi tiết"
                >
                  <Icon iconName="BuildQueue" /> Danh sách
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── Project Tab (Employee only) ── */}
      {activeMainTab === "work" && showWorkTab && (
        <div className={styles.tableWrap}>
          <DataTable
            items={paginatedProjects}
            columns={projectColumns}
            loading={projectsLoading}
            compact
            onRowClick={(item: IMyProjectStatus) => openCreateWorklog({ preselectedProjectId: item.project.id })}
            getRowStyle={getProjectRowStyle}
            emptyTitle="Chưa có dự án nào"
            emptyDescription="Bạn chưa được gán vào dự án nào. Liên hệ quản lý để được phân công."
          />

          <PaginationControls
            currentPage={projectCurrentPage}
            totalPages={projectTotalPages}
            pageSize={projectPageSize}
            totalItems={projectTotalItems}
            onPageChange={setProjectCurrentPage}
            onPageSizeChange={setProjectPageSize}
          />
        </div>
      )}

      {/* ── Logs Tab ── */}
      {isLogsTab && (
        <>
          <InlineAlert type="error" message={error} />

          {viewMode === "list" ? (
            <div className={styles.tableWrap}>
              <DataTable
                items={paginatedItems}
                columns={columns}
                loading={isFirstLoad}
                compact
                onRowClick={setDetailItem}
                getRowStyle={getWorklogRowStyle}
                emptyTitle="Chưa có nhật ký nào"
                emptyDescription={
                  desktopSearch || desktopTypeTab !== "All"
                    ? "Không tìm thấy nhật ký phù hợp."
                    : "Thêm nhật ký mới để bắt đầu ghi nhận công việc."
                }
              />

              <PaginationControls
                currentPage={currentPage}
                totalPages={totalPages}
                pageSize={pageSize}
                totalItems={totalItems}
                onPageChange={setCurrentPage}
                onPageSizeChange={setPageSize}
                unit="bản ghi nhật ký"
              />
            </div>
          ) : (
            // Weekly Matrix View (Excel Style)
            <div className={styles.tableWrap} style={{ display: "flex", flexDirection: "column" }}>


              <div
                ref={matrixScrollContainerRef}
                className={styles.matrixScrollContainer}
                onMouseDown={handleMouseDown}
                onMouseLeave={handleMouseLeave}
                onMouseUp={handleMouseUp}
                onMouseMove={handleMouseMove}
              >
                <table className={styles.matrixTable}>
                  <thead>
                    <tr>
                      <th className={styles.matrixHeaderSticky2} style={{ width: 180 }}>Nhân viên</th>
                      <th className={styles.matrixHeaderSticky3} style={{ width: 280 }}>Dự án / Công việc</th>
                      {weeksRange.map((w) => {
                        const isCurrent = w.week === currentWeekInfo.week && w.year === currentWeekInfo.year;
                        return (
                          <th
                            key={`${w.year}-W${w.week}`}
                            style={{
                              minWidth: 200,
                              textAlign: "center",
                              background: isCurrent ? "#e0f2fe" : undefined,
                              color: isCurrent ? "#0369a1" : undefined,
                              borderBottom: isCurrent ? "2px solid #0284c7" : undefined
                            }}
                          >
                            {w.label}
                            {isCurrent && (
                              <span style={{ fontSize: 9, display: "block", color: "#0284c7", fontWeight: 700, marginTop: 2 }}>
                                (TUẦN NÀY)
                              </span>
                            )}
                          </th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody>
                    {paginatedMatrixRows.length === 0 ? (
                      <tr>
                        <td colSpan={2 + weeksRange.length} style={{ padding: 60, textAlign: "center", color: "#9ca3af" }}>
                          {isFirstLoad ? "Đang tải dữ liệu..." : "Không tìm thấy nhật ký công việc phù hợp."}
                        </td>
                      </tr>
                    ) : (
                      paginatedMatrixRows.map((row) => {
                        return (
                          <tr key={row.key} className={styles.matrixRow}>
                            <td className={`${styles.matrixEmpCell} ${styles.matrixCellSticky2}`}>
                              <div className={styles.matrixEmpName}>{row.employeeName}</div>
                              <div className={styles.matrixEmpEmail}>{row.employeeEmail}</div>
                            </td>
                            <td className={`${styles.matrixProjectCell} ${styles.matrixCellSticky3}`}>
                              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
                                <div style={{ flex: 1, minWidth: 0 }}>
                                  <div className={styles.matrixProjectTitle} title={row.title}>
                                    {row.title}
                                  </div>
                                  {row.code && (
                                    <span className={styles.matrixProjectCode}>
                                      {row.code}
                                    </span>
                                  )}
                                </div>
                                <button
                                  type="button"
                                  className={styles.viewRowDetailBtn}
                                  onClick={() => setDetailRow(row)}
                                  title="Xem chi tiết tất cả các tuần"
                                >
                                  <Icon iconName="ArrangeByFrom" /> Chi tiết
                                </button>
                              </div>
                            </td>
                            {weeksRange.map((w) => {
                              const weekKey = `${w.year}-W${w.week}`;
                              const weekVal = row.weeks[weekKey];
                              const isCurrent = w.week === currentWeekInfo.week && w.year === currentWeekInfo.year;
                              const cellBg = isCurrent ? "#f0f9ff" : undefined;

                              if (!weekVal || weekVal.logs.length === 0) {
                                return (
                                  <td
                                    key={weekKey}
                                    className={styles.matrixEmptyCell}
                                    style={{ textAlign: "center", color: "#d1d5db", background: cellBg }}
                                  >
                                    —
                                  </td>
                                );
                              }

                              return (
                                <td
                                  key={weekKey}
                                  className={styles.matrixDataCell}
                                  style={{ background: cellBg }}
                                >
                                  <div className={styles.matrixCellContent}>
                                    {weekVal.logs.map((log) => (
                                      <div
                                        key={log.id}
                                        className={`${styles.matrixLogCard} ${log.risk ? styles.matrixLogCardRisk : ""}`}
                                        onClick={(e) => handleCardClick(e, log)}
                                      >
                                        <div className={styles.matrixLogHeader}>
                                          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                                            <span className={styles.matrixLogEffort}>
                                              ⏱️ {log.effort} ngày
                                            </span>
                                            {log.scope && (
                                              <span className={styles.matrixLogScope} title={`Phạm vi: ${log.scope}`}>
                                                🎯 {log.scope}
                                              </span>
                                            )}
                                          </div>
                                          {log.risk && (
                                            <span className={styles.matrixLogRiskBadge} title={`Có rủi ro: ${log.risk}`}>
                                              <Icon iconName="Warning" />
                                            </span>
                                          )}
                                        </div>
                                        <div className={styles.matrixLogDesc} title={log.description}>
                                          {log.description.length > 100
                                            ? log.description.substring(0, 100) + "..."
                                            : log.description}
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              <PaginationControls
                currentPage={matrixPage}
                totalPages={matrixTotalPages}
                pageSize={matrixPageSize}
                totalItems={matrixRows.length}
                onPageChange={setMatrixPage}
                onPageSizeChange={setMatrixPageSize}
                unit={`dòng (tổng ${totalItems} nhật ký)`}
              />
            </div>
          )}
        </>
      )}
      {/* Modal Popup Chi tiết */}
      {detailRow && (
        <div className={styles.modalOverlay} onClick={() => setDetailRow(null)}>
          <div className={styles.modalContent} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <h3 style={{ display: "flex", alignItems: "center", gap: 8, margin: 0, fontSize: 16 }}>
                <Icon iconName="Contact" style={{ color: "#006aad" }} />
                Chi tiết nhật ký công việc
              </h3>
              <button type="button" className={styles.modalCloseBtn} onClick={() => setDetailRow(null)}>
                <Icon iconName="Cancel" />
              </button>
            </div>
            <div className={styles.modalBody}>
              <div className={styles.modalMetaInfo}>
                <div style={{ display: "grid", gridTemplateColumns: "100px 1fr", gap: "6px 12px" }}>
                  <strong>Nhân viên:</strong>
                  <span>{detailRow.employeeName} ({detailRow.employeeEmail})</span>

                  <strong>Công việc:</strong>
                  <span>
                    {detailRow.title}
                    {detailRow.code && (
                      <span className={styles.matrixProjectCode} style={{ marginLeft: 8 }}>
                        {detailRow.code}
                      </span>
                    )}
                  </span>

                  <strong>Thời gian:</strong>
                  <span>Bộ lọc: {ctx.timeFilterMode === "year" ? `Cả năm ${ctx.currentYear}` : ctx.timeFilterMode === "quarter" ? `Quý ${ctx.currentQuarter}/${ctx.currentYear}` : ctx.timeFilterMode === "month" ? `Tháng ${ctx.currentMonth}/${ctx.currentYear}` : `Tuần ${ctx.currentWeek}/${ctx.currentYear}`}</span>
                </div>
              </div>

              <div style={{ overflowY: "auto", maxHeight: "400px", paddingRight: 4 }}>
                <table className={styles.detailListTable}>
                  <thead>
                    <tr>
                      <th style={{ width: 110 }}>Tuần</th>
                      <th style={{ width: 90, textAlign: "center" }}>Công (Ngày)</th>
                      <th>Chi tiết công việc</th>
                      <th style={{ width: 140 }}>Trạng thái</th>
                    </tr>
                  </thead>
                  <tbody>
                    {weeksRange.map((w) => {
                      const weekKey = `${w.year}-W${w.week}`;
                      const weekVal = detailRow.weeks[weekKey];
                      if (!weekVal || weekVal.logs.length === 0) return null;

                      return weekVal.logs.map((log, idx) => (
                        <tr key={log.id}>
                          {idx === 0 ? (
                            <td rowSpan={weekVal.logs.length} style={{ fontWeight: 700, verticalAlign: "middle", background: "#f8fafc" }}>
                              Tuần {w.week}
                            </td>
                          ) : null}
                          <td style={{ fontWeight: 700, color: "#1e3a8a", textAlign: "center" }}>
                            {log.effort}
                          </td>
                          <td style={{ whiteSpace: "pre-wrap", wordBreak: "break-word", lineHeight: 1.5 }}>
                            {log.description}
                          </td>
                          <td>
                            {log.risk ? (
                              <span className={styles.detailRiskBadge} title={log.risk}>
                                ⚠️ Rủi ro
                              </span>
                            ) : (
                              <span className={styles.detailNormalBadge}>
                                ✓ Bình thường
                              </span>
                            )}
                          </td>
                        </tr>
                      ));
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default WorklogListDesktop;
