import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import MyWorkPanel from "../../../components/MyWorkPanel/MyWorkPanel";
import WorklogMobileCard from "../../../components/WorklogMobileCard/WorklogMobileCard";
import { InlineAlert, PaginationControls } from "@core/ui";
import { ACTIVITY_TYPE_LABELS } from "../../../models/IWorklog";
import type { IWorklog, ActivityType } from "../../../models/IWorklog";
import type { IMyProjectStatus } from "../../../viewmodels/useWorklogListVM";
import type { WorklogScope } from "../../../services/WorklogService";
import styles from "../ListPage.module.scss";

interface IWorklogListMobileProps {
  activeMainTab: "work" | "logs";
  setActiveMainTab: (tab: "work" | "logs") => void;
  showWorkTab: boolean;
  renderTimeControls: () => React.ReactNode;
  canViewDepartment: boolean;
  canViewCenter: boolean;
  navigate: (path: string) => void;
  isSearchOpen: boolean;
  setIsSearchOpen: React.Dispatch<React.SetStateAction<boolean>>;
  mobileSearch: string;
  setMobileSearch: (val: string) => void;
  activeFilterCount: number;
  setIsFilterOpen: (open: boolean) => void;
  filterTypes: ActivityType[];
  setFilterTypes: (types: ActivityType[]) => void;
  filterRiskOnly: boolean;
  setFilterRiskOnly: (val: boolean) => void;
  canCreate: boolean;
  openCreateWorklog: (prefill?: {
    preselectedProjectId?: number;
    preselectedPlanId?: number;
    preselectedActivityType?: ActivityType;
  }) => void;

  // Work Tab
  myProjectStatuses: IMyProjectStatus[];
  myPlanStatuses: any[];
  currentWeek: number;
  currentYear: number;
  timeFilterLabel: string;
  pinnedProjectIds: number[];
  pinnedPlanIds: number[];
  togglePin: (type: "project" | "plan", id: number) => void;
  loading: boolean;

  // Logs Tab
  error: string | null;
  paginatedItems: IWorklog[];
  isFirstLoad: boolean;
  isEmployee: boolean;
  canEditWorklog: (item: IWorklog) => boolean;
  openEditWorklog: (worklogId: number) => void;
  setDeleteTarget: (item: IWorklog) => void;
  setDetailItem: (item: IWorklog) => void;

  // Pagination
  currentPage: number;
  totalPages: number;
  pageSize: number;
  totalItems: number;
  setCurrentPage: (page: number) => void;
  setPageSize: (size: number) => void;

  // Scope sub-tabs (Manager/UnitManager)
  isManager: boolean;
  isUnitManager: boolean;
  viewScope: WorklogScope;
  setViewScope: (scope: WorklogScope) => void;
}

export const WorklogListMobile: React.FC<IWorklogListMobileProps> = ({
  activeMainTab,
  setActiveMainTab,
  showWorkTab,
  renderTimeControls,
  canViewDepartment,
  canViewCenter,
  navigate,
  isSearchOpen,
  setIsSearchOpen,
  mobileSearch,
  setMobileSearch,
  activeFilterCount,
  setIsFilterOpen,
  filterTypes,
  setFilterTypes,
  filterRiskOnly,
  setFilterRiskOnly,
  canCreate,
  openCreateWorklog,
  myProjectStatuses,
  myPlanStatuses,
  currentWeek,
  currentYear,
  timeFilterLabel,
  pinnedProjectIds,
  pinnedPlanIds,
  togglePin,
  loading,
  error,
  paginatedItems,
  isFirstLoad,
  isEmployee,
  canEditWorklog,
  openEditWorklog,
  setDeleteTarget,
  setDetailItem,
  currentPage,
  totalPages,
  pageSize,
  totalItems,
  setCurrentPage,
  setPageSize,
  isManager,
  isUnitManager,
  viewScope,
  setViewScope,
}) => {
  const searchInputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (isSearchOpen && searchInputRef.current) {
      searchInputRef.current.focus();
    }
  }, [isSearchOpen]);

  const renderMobileWorkTab = (): React.ReactElement => (
    <div className={styles.workTabWrap}>
      <MyWorkPanel
        projectStatuses={myProjectStatuses}
        planStatuses={myPlanStatuses}
        currentWeek={currentWeek}
        currentYear={currentYear}
        periodLabel={timeFilterLabel}
        pinnedProjectIds={pinnedProjectIds}
        pinnedPlanIds={pinnedPlanIds}
        onAddWorklog={(id, type, activityType) => {
          if (type === "project") {
            openCreateWorklog({ preselectedProjectId: id });
          } else {
            openCreateWorklog({
              preselectedPlanId: id,
              preselectedActivityType: activityType,
            });
          }
        }}
        onTogglePin={(type, id) => togglePin(type, id)}
      />
      {myProjectStatuses.length === 0 && myPlanStatuses.length === 0 && !loading && (
        <div className={styles.emptyState}>
          <Icon iconName="ProjectDocument" className={styles.emptyIcon} />
          <p className={styles.emptyTitle}>Chưa có dự án nào</p>
          <p className={styles.emptyDesc}>
            Bạn chưa được gán vào dự án nào. Liên hệ quản lý để được phân công.
          </p>
        </div>
      )}
    </div>
  );

  const renderMobileLogsTab = (): React.ReactElement => (
    <>
      <InlineAlert type="error" message={error} />

      <div className={styles.mobileList}>
        {paginatedItems.length === 0 && !isFirstLoad ? (
          <div className={styles.emptyState}>
            <Icon iconName="WorkItem" className={styles.emptyIcon} />
            <p className={styles.emptyTitle}>
              {mobileSearch || activeFilterCount > 0 ? "Không tìm thấy nhật ký phù hợp" : "Chưa có nhật ký nào"}
            </p>
            <p className={styles.emptyDesc}>
              {mobileSearch || activeFilterCount > 0
                ? "Thử thay đổi bộ lọc hoặc từ khóa tìm kiếm."
                : 'Chuyển sang tab "Công việc" để thêm báo cáo.'}
            </p>
          </div>
        ) : (
          paginatedItems.map((w) => (
            <WorklogMobileCard
              key={w.id}
              item={w}
              canEdit={canEditWorklog(w)}
              showEmployee={!isEmployee}
              onEdit={(item) => openEditWorklog(item.id)}
              onDelete={(item) => setDeleteTarget(item)}
              onClick={(item) => setDetailItem(item)}
            />
          ))
        )}
      </div>

      <PaginationControls
        currentPage={currentPage}
        totalPages={totalPages}
        pageSize={pageSize}
        totalItems={totalItems}
        onPageChange={setCurrentPage}
        onPageSizeChange={setPageSize}
      />
    </>
  );

  return (
    <div className={styles.mobilePageWrap}>
      {/* Page Header */}
      <div className={styles.mobilePageHeader}>
        <h2 className={styles.mobilePageTitle}>
          <Icon iconName="WorkItem" className={styles.pageTitleIcon} />
          Dự án của tôi
        </h2>
      </div>

      {/* Main Tabs */}
      {showWorkTab && (
        <div className={styles.mainTabs}>
          <button
            type="button"
            className={`${styles.mainTab} ${activeMainTab === "work" ? styles.mainTabActive : ""}`}
            onClick={() => setActiveMainTab("work")}
          >
            <Icon iconName="ProjectDocument" />
            Công việc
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

      {/* Global Mobile Controls */}
      <div className={styles.mobileLogsControls}>
        {renderTimeControls()}
        <div className={styles.mobileLogsActions}>
          {(canViewDepartment || canViewCenter) && (
            <button
              type="button"
              className={styles.iconBtn}
              onClick={() => navigate("/reports/weekly")}
              title="Báo cáo tuần"
            >
              <Icon iconName="ReportDocument" />
            </button>
          )}
          <button
            type="button"
            className={`${styles.iconBtn} ${isSearchOpen ? styles.iconBtnActive : ""}`}
            onClick={() => setIsSearchOpen((v) => !v)}
            title="Tìm kiếm"
          >
            <Icon iconName="Search" />
          </button>
          {activeMainTab === "logs" && (
            <button
              type="button"
              className={`${styles.iconBtn} ${activeFilterCount > 0 ? styles.iconBtnActive : ""}`}
              onClick={() => setIsFilterOpen(true)}
              title="Lọc nâng cao"
            >
              <Icon iconName="Filter" />
              {activeFilterCount > 0 && <span className={styles.filterDot}>{activeFilterCount}</span>}
            </button>
          )}
        </div>
      </div>

      {/* Search bar */}
      {isSearchOpen && (
        <div className={styles.searchBar}>
          <Icon iconName="Search" className={styles.searchIcon} />
          <input
            ref={searchInputRef}
            type="text"
            className={styles.searchInput}
            placeholder="Tìm kiếm..."
            value={mobileSearch}
            onChange={(e) => setMobileSearch(e.target.value)}
          />
          {mobileSearch && (
            <button type="button" className={styles.searchClear} onClick={() => setMobileSearch("")}>
              <Icon iconName="Cancel" />
            </button>
          )}
        </div>
      )}

      {/* Active filter chips */}
      {activeMainTab === "logs" && (filterTypes.length > 0 || filterRiskOnly) && (
        <div className={styles.activeFilters}>
          {filterTypes.map((type) => (
            <span key={type} className={styles.filterChip}>
              {ACTIVITY_TYPE_LABELS[type]}
              <button
                type="button"
                onClick={() => setFilterTypes(filterTypes.filter((t) => t !== type))}
              >
                <Icon iconName="Cancel" />
              </button>
            </span>
          ))}
          {filterRiskOnly && (
            <span className={styles.filterChip}>
              <Icon iconName="Warning" />
              Có rủi ro
              <button type="button" onClick={() => setFilterRiskOnly(false)}>
                <Icon iconName="Cancel" />
              </button>
            </span>
          )}
        </div>
      )}

      {/* Tab Content */}
      <div className={styles.mobileTabContent}>
        {activeMainTab === "work" && showWorkTab && renderMobileWorkTab()}
        {(activeMainTab === "logs" || !showWorkTab) && (
          <>
            {/* Scope sub-tabs — Manager/UnitManager only */}
            {(isManager || isUnitManager) && (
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
            )}
            {renderMobileLogsTab()}
          </>
        )}
      </div>

      {/* FAB */}
      {canCreate && (
        <button
          type="button"
          className={styles.fab}
          onClick={() => openCreateWorklog()}
          title="Thêm nhật ký mới"
          aria-label="Thêm nhật ký mới"
        >
          <Icon iconName="Add" />
        </button>
      )}
    </div>
  );
};

export default WorklogListMobile;
