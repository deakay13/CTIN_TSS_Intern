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
import WeekSelector from "../../components/WeekSelector/WeekSelector";
import WorklogDetailPanel from "../../components/WorklogDetailPanel/WorklogDetailPanel";
import WorklogMobileCard from "../../components/WorklogMobileCard/WorklogMobileCard";
import MyProjectsPanel from "../../components/MyProjectsPanel/MyProjectsPanel";
import styles from "./ListPage.module.scss";

function useIsMobile(breakpoint = 768): boolean {
  const [isMobile, setIsMobile] = React.useState(window.innerWidth <= breakpoint);
  React.useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth <= breakpoint);
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [breakpoint]);
  return isMobile;
}

const TABS: { key: ActivityType | "All"; label: string }[] = [
  { key: "All", label: "Tất cả" },
  { key: "Project", label: "Dự án" },
  { key: "Learning", label: "Học tập" },
  { key: "Seminar", label: "Hội thảo" },
  { key: "Other", label: "Khác" },
];

const WorklogListPage: React.FC = () => {
  const ctx = useReportContext();
  const navigate = useNavigate();
  const [localSearch, setLocalSearch] = React.useState("");
  const [deleteTarget, setDeleteTarget] = React.useState<IWorklog | null>(null);
  const [detailItem, setDetailItem] = React.useState<IWorklog | null>(null);

  const isMobile = useIsMobile();
  const [isFilterOpen, setIsFilterOpen] = React.useState(false);
  const filterBtnRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    ctx.setSearchTerm(localSearch);
  }, [localSearch]);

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
              onClick={(e) => {
                e.stopPropagation();
                navigate(`/reports/edit/${w.id}`);
              }}
              title="Sửa"
            >
              <Icon iconName="Edit" />
            </button>
            <button
              type="button"
              className={`${styles.actionBtn} ${styles.deleteBtn}`}
              onClick={(e) => {
                e.stopPropagation();
                setDeleteTarget(w);
              }}
              title="Xóa"
            >
              <Icon iconName="Delete" />
            </button>
          </div>
        ) : null,
    },
  ];

  return (
    <DataLoader
      loading={!ctx.roleResolved || ctx.loading}
      loadingMessage={
        !ctx.roleResolved
          ? "Đang kiểm tra phân quyền..."
          : "Đang tải nhật ký..."
      }
      hasAccess={ctx.canView}
      accessDeniedMessage="Bạn không có quyền truy cập module Nhật ký công việc."
      showBackButton={false}
    >
    <div className={styles.listPageWrap}>
      {/* ── Header ── */}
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
                value={localSearch}
                onChange={setLocalSearch}
                placeholder="Tìm kiếm..."
              />
            </div>

            {!isMobile && ctx.canCreate && (
              <button
                type="button"
                className={formControlStyles.buttonPrimary}
                onClick={() => navigate("/reports/create")}
              >
                <Icon iconName="Add" style={{ marginRight: 6 }} />
                Thêm mới
              </button>
            )}
            {/* Chỉ UnitManager và Manager mới được xem Báo cáo tuần (Use Case Diagram: FR-21) */}
            {(ctx.canViewDepartment || ctx.canViewCenter) && (
              <button
                type="button"
                className={isMobile ? styles.filterBtn : formControlStyles.buttonSecondary}
                onClick={() => navigate("/reports/weekly")}
                title="Báo cáo tuần"
              >
                <Icon iconName="ReportDocument" style={!isMobile ? { marginRight: 6 } : {}} />
                {!isMobile && "Báo cáo tuần"}
              </button>
            )}
          </div>
        </div>

        {(() => {
          const availableOptions = SCOPE_OPTIONS.filter((opt) => {
            if (opt.value === "department") return ctx.canViewDepartment;
            if (opt.value === "center") return ctx.canViewCenter;
            return true;
          });
          if (availableOptions.length <= 1) return null;

          const scopeBar = (
            <div className={styles.scopeBar}>
              {availableOptions.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  className={`${styles.scopeBtn} ${ctx.viewScope === opt.value ? styles.scopeActive : ""}`}
                  onClick={() => {
                    ctx.setViewScope(opt.value as any);
                    if (isMobile) setIsFilterOpen(false);
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          );

          if (!isMobile) return scopeBar;

          return isFilterOpen && filterBtnRef.current ? (
            <Callout
              target={filterBtnRef.current}
              onDismiss={() => setIsFilterOpen(false)}
              directionalHint={DirectionalHint.bottomAutoEdge}
              isBeakVisible={false}
              calloutWidth={Math.min(window.innerWidth - 24, 300)}
            >
              <div className={styles.bottomSheet}>
                <h3 style={{ margin: "0 0 12px 0", fontSize: 16 }}>Phạm vi xem</h3>
                {scopeBar}
              </div>
            </Callout>
          ) : null;
        })()}

        <div className={styles.typeTabs}>
          {TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              className={`${styles.typeTab} ${ctx.activeTypeTab === tab.key ? styles.typeTabActive : ""}`}
              onClick={() => {
                ctx.setActiveTypeTab(tab.key);
                setCurrentPage(1);
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <InlineAlert type="error" message={ctx.error} />

      {/* ── My Projects Panel (chỉ Employee mới thấy) ── */}
      {ctx.isEmployee && (
        <MyProjectsPanel
          projectStatuses={ctx.myProjectStatuses}
          currentWeek={ctx.currentWeek}
          currentYear={ctx.currentYear}
          onAddWorklog={(projectId) =>
            navigate(`/reports/create?projectId=${projectId}`)
          }
        />
      )}

      {isMobile ? (
        <div className={styles.mobileList}>
          {!isFirstLoad && items.length > 0 && (
            <div className={styles.weekGroupHeader}>
              Tuần {ctx.currentWeek} - Năm {ctx.currentYear}
            </div>
          )}
          {paginatedItems.length === 0 && !isFirstLoad ? (
            <div style={{ textAlign: "center", padding: "40px 16px", color: "#6b7280" }}>
              {localSearch || ctx.activeTypeTab !== "All"
                ? "Không tìm thấy nhật ký phù hợp."
                : "Chưa có báo cáo nào."}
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
      ) : (
        <DataTable
          items={paginatedItems}
          columns={columns}
          loading={isFirstLoad}
          onRowClick={(item: IWorklog) => setDetailItem(item)}
          emptyTitle="Chưa có nhật ký nào"
          emptyDescription={
            localSearch || ctx.activeTypeTab !== "All"
              ? "Không tìm thấy nhật ký phù hợp."
              : "Thêm nhật ký mới để bắt đầu ghi nhận công việc."
          }
        />
      )}

      {isMobile && ctx.canCreate && (
        <div className={styles.fab} onClick={() => navigate("/reports/create")}>
          <Icon iconName="Add" />
        </div>
      )}

      <PaginationControls
        currentPage={currentPage}
        totalPages={totalPages}
        pageSize={pageSize}
        totalItems={items.length}
        onPageChange={setCurrentPage}
        onPageSizeChange={setPageSize}
      />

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
    </div>
    </DataLoader>
  );
};

export default WorklogListPage;
