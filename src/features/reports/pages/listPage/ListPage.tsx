import * as React from "react";
import { useNavigate } from "react-router-dom";
import { Icon } from "@fluentui/react/lib/Icon";
import { Callout, DirectionalHint } from "@fluentui/react/lib/Callout";
import { useReportContext } from "../../context/ReportContext";
import DataTable, { type Column } from "@core/ui/table/DataTable";
import {
  SearchBox,
  formControlStyles,
  InlineAlert,
  DataLoader,
  usePagination,
  PaginationControls,
  ConfirmDialog,
} from "@core/ui";
import type { IWorklog, ActivityType } from "../../models/IWorklog";
import { ACTIVITY_TYPE_LABELS } from "../../models/IWorklog";
import { SCOPE_OPTIONS, PAGE_SIZE } from "../../config/constants";
import type { WorklogScope } from "../../services/WorklogService";
import WeekSelector from "../../components/WeekSelector/WeekSelector";
import WorklogDetailPanel from "../../components/WorklogDetailPanel/WorklogDetailPanel";
import WorklogMobileCard from "../../components/WorklogMobileCard/WorklogMobileCard";
import MyProjectsPanel from "../../components/MyProjectsPanel/MyProjectsPanel";
import MyPlansPanel from "../../components/MyPlansPanel/MyPlansPanel";
import WorklogFilterModal from "../../components/WorklogFilterModal/WorklogFilterModal";
import styles from "./ListPage.module.scss";

function useIsMobile(breakpoint = 768): boolean {
  const [isMobile, setIsMobile] = React.useState(window.innerWidth <= breakpoint);
  React.useEffect(() => {
    const handleResize = (): void => setIsMobile(window.innerWidth <= breakpoint);
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [breakpoint]);
  return isMobile;
}

// Desktop type tabs — giữ nguyên như cũ
const DESKTOP_TABS: { key: ActivityType | "All"; label: string }[] = [
  { key: "All", label: "Tất cả" },
  { key: "Project", label: "Dự án" },
  { key: "Learning", label: "Học tập" },
  { key: "Seminar", label: "Hội thảo" },
  { key: "Other", label: "Khác" },
];

const WorklogListPage: React.FC = () => {
  const ctx = useReportContext();
  const navigate = useNavigate();
  const isMobile = useIsMobile();

  const [deleteTarget, setDeleteTarget] = React.useState<IWorklog | null>(null);
  const [detailItem, setDetailItem] = React.useState<IWorklog | null>(null);

  // Desktop state
  const [desktopSearch, setDesktopSearch] = React.useState("");
  const [desktopTypeTab, setDesktopTypeTab] = React.useState<ActivityType | "All">("All");
  const [isDesktopFilterOpen, setIsDesktopFilterOpen] = React.useState(false);
  const desktopFilterBtnRef = React.useRef<HTMLDivElement>(null);

  // Mobile state
  const [isFilterOpen, setIsFilterOpen] = React.useState(false);
  const [isSearchOpen, setIsSearchOpen] = React.useState(false);
  const [mobileSearch, setMobileSearch] = React.useState("");
  const searchInputRef = React.useRef<HTMLInputElement>(null);

  // Sync search theo platform
  React.useEffect(() => {
    if (!isMobile) ctx.setSearchTerm(desktopSearch);
  }, [desktopSearch, isMobile]);

  React.useEffect(() => {
    if (isMobile) ctx.setSearchTerm(mobileSearch);
  }, [mobileSearch, isMobile]);

  // Desktop type tab → filterTypes
  React.useEffect(() => {
    if (!isMobile) {
      ctx.setFilterTypes(desktopTypeTab === "All" ? [] : [desktopTypeTab]);
    }
  }, [desktopTypeTab, isMobile]);

  // Focus search khi mở (mobile)
  React.useEffect(() => {
    if (isSearchOpen && searchInputRef.current) {
      searchInputRef.current.focus();
    }
  }, [isSearchOpen]);

  const items = ctx.filteredWorklogs;
  const {
    paginatedItems,
    currentPage,
    totalPages,
    pageSize,
    setCurrentPage,
    setPageSize,
  } = usePagination(items, PAGE_SIZE);

  const isFirstLoad = ctx.loading && items.length === 0;

  const handleWeekChange = (w: number, y: number): void => {
    ctx.setCurrentWeek(w);
    ctx.setCurrentYear(y);
    setCurrentPage(1);
  };

  const handleApplyFilter = (
    types: ActivityType[],
    riskOnly: boolean,
    scope: WorklogScope,
  ): void => {
    ctx.setFilterTypes(types);
    ctx.setFilterRiskOnly(riskOnly);
    ctx.setViewScope(scope);
    setCurrentPage(1);
  };

  // ── Desktop columns (giữ nguyên như cũ) ────────────────────────────────────
  const columns: Column<IWorklog>[] = [
    {
      title: "Loại",
      width: "100px",
      render: (w: IWorklog) => (
        <span className={`${styles.typeBadge} ${w.activityType ? (styles as any)[`type${w.activityType}`] ?? "" : ""}`}>
          {w.activityType ? ACTIVITY_TYPE_LABELS[w.activityType] : "—"}
        </span>
      ),
    },
    {
      title: "Dự án / Kế hoạch",
      width: "200px",
      render: (w: IWorklog) => w.projectTitle || w.planTitle || "—",
    },
    {
      title: "Giai đoạn",
      width: "110px",
      render: (w: IWorklog) => w.phaseTitle || "—",
    },
    {
      title: "Trạng thái",
      width: "110px",
      render: (w: IWorklog) => w.statusTitle || "—",
    },
    {
      title: "Thời lượng",
      width: "90px",
      render: (w: IWorklog) => `${w.effort} ngày`,
    },
    {
      title: "Mô tả",
      render: (w: IWorklog) => (
        <div className={styles.descCell}>
          {w.risk && <Icon iconName="Warning" className={styles.riskIcon} title="Có rủi ro" />}
          <span>{w.description.length > 80 ? w.description.substring(0, 80) + "..." : w.description}</span>
        </div>
      ),
    },
    {
      title: "Nhân viên",
      width: "140px",
      render: (w: IWorklog) => w.employeeName,
    },
    {
      title: "Hành động",
      width: "80px",
      render: (w: IWorklog) =>
        ctx.canEditWorklog(w) ? (
          <div className={styles.actionBtns}>
            <button
              type="button"
              className={styles.actionBtn}
              onClick={(e) => { e.stopPropagation(); navigate(`/reports/edit/${w.id}`); }}
              title="Sửa"
            >
              <Icon iconName="Edit" />
            </button>
            <button
              type="button"
              className={`${styles.actionBtn} ${styles.deleteBtn}`}
              onClick={(e) => { e.stopPropagation(); setDeleteTarget(w); }}
              title="Xóa"
            >
              <Icon iconName="Delete" />
            </button>
          </div>
        ) : null,
    },
  ];

  // ══════════════════════════════════════════════════════════════════════════
  //  DESKTOP RENDER — giữ nguyên như cũ
  // ══════════════════════════════════════════════════════════════════════════
  const renderDesktop = (): React.ReactElement => (
    <div className={styles.listPageWrap}>
      {/* Header */}
      <div className={styles.headerContainer}>
        <div className={styles.headerLayout}>
          <h2 style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <Icon iconName="WorkItem" style={{ fontSize: 22, color: "#006aad" }} />
            Nhật ký công việc
          </h2>
        </div>

        <div className={styles.actions}>
          <WeekSelector
            week={ctx.currentWeek}
            year={ctx.currentYear}
            onChange={handleWeekChange}
          />
          <div className={styles.rightActions}>
            <div className={styles.searchWrap}>
              <SearchBox
                value={desktopSearch}
                onChange={setDesktopSearch}
                placeholder="Tìm kiếm..."
              />
            </div>
            {ctx.canCreate && (
              <button
                type="button"
                className={formControlStyles.buttonPrimary}
                onClick={() => navigate("/reports/create")}
              >
                <Icon iconName="Add" style={{ marginRight: 6 }} />
                Thêm mới
              </button>
            )}
            {(ctx.canViewDepartment || ctx.canViewCenter) && (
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

        {/* Scope bar — desktop only */}
        {(() => {
          const availableOptions = SCOPE_OPTIONS.filter((opt) => {
            if (opt.value === "department") return ctx.canViewDepartment;
            if (opt.value === "center") return ctx.canViewCenter;
            return true;
          });
          if (availableOptions.length <= 1) return null;
          return (
            <div className={styles.scopeBar}>
              {availableOptions.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  className={`${styles.scopeBtn} ${ctx.viewScope === opt.value ? styles.scopeActive : ""}`}
                  onClick={() => ctx.setViewScope(opt.value as any)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          );
        })()}

        {/* Type tabs — desktop only */}
        <div className={styles.typeTabs}>
          {DESKTOP_TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              className={`${styles.typeTab} ${desktopTypeTab === tab.key ? styles.typeTabActive : ""}`}
              onClick={() => { setDesktopTypeTab(tab.key); setCurrentPage(1); }}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>



      <InlineAlert type="error" message={ctx.error} />

      <DataTable
        items={paginatedItems}
        columns={columns}
        loading={isFirstLoad}
        onRowClick={(item: IWorklog) => setDetailItem(item)}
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
        totalItems={items.length}
        onPageChange={setCurrentPage}
        onPageSizeChange={setPageSize}
      />
    </div>
  );

  // ══════════════════════════════════════════════════════════════════════════
  //  MOBILE TAB: Công việc
  // ══════════════════════════════════════════════════════════════════════════
  const renderMobileWorkTab = (): React.ReactElement => (
    <div className={styles.workTabWrap}>
      <MyProjectsPanel
        projectStatuses={ctx.myProjectStatuses}
        currentWeek={ctx.currentWeek}
        currentYear={ctx.currentYear}
        onAddWorklog={(projectId) => navigate(`/reports/create?projectId=${projectId}`)}
      />
      <MyPlansPanel
        planStatuses={ctx.myPlanStatuses}
        currentWeek={ctx.currentWeek}
        currentYear={ctx.currentYear}
        onAddWorklog={(planId, activityType) => navigate(`/reports/create?planId=${planId}&activityType=${activityType}`)}
      />
      {ctx.myProjectStatuses.length === 0 && ctx.myPlanStatuses.length === 0 && !ctx.loading && (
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

  // ══════════════════════════════════════════════════════════════════════════
  //  MOBILE TAB: Nhật ký
  // ══════════════════════════════════════════════════════════════════════════
  const renderMobileLogsTab = (): React.ReactElement => (
    <>
      <InlineAlert type="error" message={ctx.error} />

      <div className={styles.mobileList}>
        {paginatedItems.length === 0 && !isFirstLoad ? (
          <div className={styles.emptyState}>
            <Icon iconName="WorkItem" className={styles.emptyIcon} />
            <p className={styles.emptyTitle}>
              {mobileSearch || ctx.activeFilterCount > 0 ? "Không tìm thấy nhật ký phù hợp" : "Chưa có nhật ký nào"}
            </p>
            <p className={styles.emptyDesc}>
              {mobileSearch || ctx.activeFilterCount > 0
                ? "Thử thay đổi bộ lọc hoặc từ khóa tìm kiếm."
                : "Chuyển sang tab \"Công việc\" để thêm báo cáo."}
            </p>
          </div>
        ) : (
          paginatedItems.map((w) => (
            <WorklogMobileCard
              key={w.id}
              item={w}
              canEdit={ctx.canEditWorklog(w)}
              onEdit={(item) => navigate(`/reports/edit/${item.id}`)}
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
        totalItems={items.length}
        onPageChange={setCurrentPage}
        onPageSizeChange={setPageSize}
      />
    </>
  );

  // ══════════════════════════════════════════════════════════════════════════
  //  MOBILE RENDER
  // ══════════════════════════════════════════════════════════════════════════
  const showWorkTab = ctx.isEmployee;
  const unreportedCount = ctx.myProjectStatuses.filter((s) => !s.hasWorklogThisWeek).length;

  const renderMobile = (): React.ReactElement => (
    <div className={styles.mobilePageWrap}>
      {/* Page Header */}
      <div className={styles.mobilePageHeader}>
        <h2 className={styles.mobilePageTitle}>
          <Icon iconName="WorkItem" className={styles.pageTitleIcon} />
          Nhật ký công việc
        </h2>
      </div>

      {/* Main Tabs — chỉ Employee mới thấy tab Công việc */}
      {showWorkTab && (
        <div className={styles.mainTabs}>
          <button
            type="button"
            className={`${styles.mainTab} ${ctx.activeMainTab === "work" ? styles.mainTabActive : ""}`}
            onClick={() => ctx.setActiveMainTab("work")}
          >
            <Icon iconName="ProjectDocument" />
            Công việc
            {unreportedCount > 0 && (
              <span className={styles.tabWarnDot}>{unreportedCount}</span>
            )}
          </button>
          <button
            type="button"
            className={`${styles.mainTab} ${ctx.activeMainTab === "logs" ? styles.mainTabActive : ""}`}
            onClick={() => ctx.setActiveMainTab("logs")}
          >
            <Icon iconName="BulletedList" />
            Nhật ký
          </button>
        </div>
      )}

      {/* Global Mobile Controls (Week + Actions) */}
      <div className={styles.mobileLogsControls}>
        <WeekSelector
          week={ctx.currentWeek}
          year={ctx.currentYear}
          onChange={handleWeekChange}
        />
        <div className={styles.mobileLogsActions}>
          {(ctx.canViewDepartment || ctx.canViewCenter) && (
            <button
              type="button"
              className={styles.iconBtn}
              onClick={() => navigate("/reports/weekly")}
              title="Báo cáo tuần"
            >
              <Icon iconName="ReportDocument" />
            </button>
          )}

          {/* Chỉ hiển thị Search và Filter ở tab Nhật ký */}
          {ctx.activeMainTab === "logs" && (
            <>
              <button
                type="button"
                className={`${styles.iconBtn} ${isSearchOpen ? styles.iconBtnActive : ""}`}
                onClick={() => setIsSearchOpen((v) => !v)}
                title="Tìm kiếm"
              >
                <Icon iconName="Search" />
              </button>
              <button
                type="button"
                className={`${styles.iconBtn} ${ctx.activeFilterCount > 0 ? styles.iconBtnActive : ""}`}
                onClick={() => setIsFilterOpen(true)}
                title="Lọc nâng cao"
              >
                <Icon iconName="Filter" />
                {ctx.activeFilterCount > 0 && (
                  <span className={styles.filterDot}>{ctx.activeFilterCount}</span>
                )}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Search bar expandable (chỉ ở tab logs) */}
      {ctx.activeMainTab === "logs" && isSearchOpen && (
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

      {/* Active filter chips (chỉ ở tab logs) */}
      {ctx.activeMainTab === "logs" && (ctx.filterTypes.length > 0 || ctx.filterRiskOnly) && (
        <div className={styles.activeFilters}>
          {ctx.filterTypes.map((type) => (
            <span key={type} className={styles.filterChip}>
              {ACTIVITY_TYPE_LABELS[type]}
              <button
                type="button"
                onClick={() => ctx.setFilterTypes(ctx.filterTypes.filter((t) => t !== type))}
              >
                <Icon iconName="Cancel" />
              </button>
            </span>
          ))}
          {ctx.filterRiskOnly && (
            <span className={styles.filterChip}>
              <Icon iconName="Warning" />
              Có rủi ro
              <button type="button" onClick={() => ctx.setFilterRiskOnly(false)}>
                <Icon iconName="Cancel" />
              </button>
            </span>
          )}
        </div>
      )}

      {/* Tab Content */}
      <div className={styles.mobileTabContent}>
        {ctx.activeMainTab === "work" && showWorkTab && renderMobileWorkTab()}
        {ctx.activeMainTab === "logs" && renderMobileLogsTab()}
        {!showWorkTab && renderMobileLogsTab()}
      </div>

      {/* FAB */}
      {ctx.canCreate && (
        <div className={styles.fab} onClick={() => navigate("/reports/create")}>
          <Icon iconName="Add" />
        </div>
      )}
    </div>
  );

  // ── Main ──────────────────────────────────────────────────────────────────
  return (
    <DataLoader
      loading={!ctx.roleResolved || ctx.loading}
      loadingMessage={!ctx.roleResolved ? "Đang kiểm tra phân quyền..." : "Đang tải nhật ký..."}
      hasAccess={ctx.canView}
      accessDeniedMessage="Bạn không có quyền truy cập module Nhật ký công việc."
      showBackButton={false}
    >
      <>
        {!isMobile && renderDesktop()}
        {isMobile && renderMobile()}

        <ConfirmDialog
          open={!!deleteTarget}
          title="Xoá nhật ký công việc"
          subText={deleteTarget ? `Bạn có chắc muốn xoá nhật ký "${deleteTarget.description.substring(0, 50)}..."?` : ""}
          confirmLabel="Xoá"
          cancelLabel="Huỷ"
          onConfirm={async () => {
            if (deleteTarget) {
              await ctx.handleDelete(deleteTarget.id);
              setDeleteTarget(null);
            }
          }}
          onCancel={() => setDeleteTarget(null)}
        />

        <WorklogDetailPanel
          isOpen={!!detailItem}
          item={detailItem}
          onClose={() => setDetailItem(null)}
          canEdit={detailItem ? ctx.canEditWorklog(detailItem) : false}
          onEdit={(item) => navigate(`/reports/edit/${item.id}`)}
          onDelete={(item) => {
            setDetailItem(null);
            setDeleteTarget(item);
          }}
        />

        <WorklogFilterModal
          isOpen={isFilterOpen}
          onDismiss={() => setIsFilterOpen(false)}
          filterTypes={ctx.filterTypes}
          filterRiskOnly={ctx.filterRiskOnly}
          viewScope={ctx.viewScope}
          canViewDepartment={ctx.canViewDepartment}
          canViewCenter={ctx.canViewCenter}
          onApply={handleApplyFilter}
        />
      </>
    </DataLoader>
  );
};

export default WorklogListPage;
