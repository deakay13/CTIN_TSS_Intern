import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import DataTable, { type Column } from "@core/ui/table/DataTable";
import { SearchBox, InlineAlert, formControlStyles, PaginationControls, SearchableDropdown } from "@core/ui";
import type { IWorklog, ActivityType } from "../../../models/IWorklog";
import type { IMyProjectStatus } from "../../../viewmodels/useWorklogListVM";
import type { WorklogScope } from "../../../services/WorklogService";
import styles from "../ListPage.module.scss";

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
}) => {
  const isLogsTab = activeMainTab === "logs";
  const showScopeTabs = isLogsTab && (isManager || isUnitManager);
  const showScopeFilters = showScopeTabs && viewScope !== "own";

  return (
    <div className={styles.listPageWrap}>
      {/* Header */}
      <div className={styles.headerContainer}>
        <div className={styles.headerLayout}>
          <h2 style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <Icon iconName="WorkItem" style={{ fontSize: 22, color: "#006aad" }} />
            Dự án của tôi
          </h2>
        </div>

        {/* Main tabs — Employee only */}
        {showWorkTab && (
          <div className={styles.mainTabs}>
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

        <div className={styles.actions}>
          {renderTimeControls()}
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

        {/* Scope bar + type tabs — logs tab only */}
        {isLogsTab && (
          <div className={styles.typeTabs}>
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
        )}

        {/* Scope row — tabs + filters on same line */}
        {showScopeTabs && (
          <div className={styles.scopeRow}>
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

            {showScopeFilters && (
              <div className={styles.scopeFilters}>
                <div className={styles.scopeFilterDropdown}>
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
                >
                  <Icon iconName="Warning" />
                  Có rủi ro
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
            />
          </div>
        </>
      )}
    </div>
  );
};

export default WorklogListDesktop;
