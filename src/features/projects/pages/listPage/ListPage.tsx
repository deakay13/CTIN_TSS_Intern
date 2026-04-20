import * as React from "react";
import { useNavigate } from "react-router-dom";
import { Icon } from "@fluentui/react/lib/Icon";
import { Callout, DirectionalHint } from "@fluentui/react/lib/Callout";
import { useProjectContext } from "../../context/ProjectContext";
import type { IProject } from "../../models/IProject";
import DataTable, { type Column } from "@core/ui/table/DataTable";
import {
  SearchBox,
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
import { ProjectMembersCell } from "../../components/ProjectMembersCell/ProjectMembersCell";
import { ProjectMobileCard } from "../../components/ProjectMobileCard/ProjectMobileCard";
import SyncConfirmDialog from "../../components/SyncConfirmDialog/SyncConfirmDialog";
import type { IAPCProject } from "../../models/IApcProject";
import { SRMRole } from "@core/repositories/DepartmentRepository";
import { getProjectPrimaryCode, getProjectTrackingToken } from "../../utils/projectDisplay";
import { formatProjectPerson } from "../../utils/projectPeople";
import styles from "./ListPage.module.scss";



// ── Helpers ─────────────────────────────────────────────────────────────────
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

// ── Main page ─────────────────────────────────────────────────────────────────
const ProjectListPage: React.FC = () => {
  const ctx = useProjectContext();
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const toast = useToast();

  // Tính trong render để luôn đúng nếu app mở qua đêm sang tuần mới
  const currentWeekNumber = React.useMemo(() => getISOWeekNumber(new Date()), []);

  // ── Search & filter state ─────────────────────────────────────────────────
  const [localSearch, setLocalSearch] = React.useState("");
  const debouncedSearch = useDebounce(localSearch, 250);

  const [filters, setFilters] = React.useState({
    fromDate: "",
    toDate: "",
    milestone: "",
    status: "",
    budget: "",
    bu: "",
    am: "",
    leader: "",
    member: "",
    customer: "",
  });

  const [pendingFilters, setPendingFilters] = React.useState(filters);
  const [filterCalloutOpen, setFilterCalloutOpen] = React.useState(false);
  const filterBtnRef = React.useRef<HTMLButtonElement>(null);

  const activeFilterCount = React.useMemo(() => {
    return Object.values(filters).filter((v) => !!v).length;
  }, [filters]);

  React.useEffect(() => {
    ctx.setSearchTerm(debouncedSearch);
  }, [debouncedSearch, ctx.setSearchTerm]);

  // ── History callout state ────────────────────────────────────────────────
  const [historyCalloutOpen, setHistoryCalloutOpen] = React.useState(false);
  const historyBtnRef = React.useRef<HTMLButtonElement>(null);

  // ── History side panel state ──────────────────────────────────────────────
  const [historyPanelProject, setHistoryPanelProject] = React.useState<IProject | null>(null);

  // ── Sync dialog state (Mobile) ───────────────────────────────────────────
  const [syncDialogProject, setSyncDialogProject] = React.useState<IProject | null>(null);
  const [syncCandidates, setSyncCandidates] = React.useState<IAPCProject[]>([]);
  const [isSyncSearching, setIsSyncSearching] = React.useState(false);
  const [isSyncConfirming, setIsSyncConfirming] = React.useState(false);

  const isManager = ctx.scopeInfo?.role === SRMRole.Manager;

  const handleSyncClick = React.useCallback(async (project: IProject) => {
    if (!isManager) return;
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
  }, [isManager, ctx.syncService]);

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
      setSyncDialogProject(null);
      toast.success(isReselect ? "Đã cập nhật dự án theo dõi." : "Đã bật theo dõi dự án thành công.");
    } catch (err: any) {
      toast.error(err?.message ?? "Có lỗi xảy ra, vui lòng thử lại.");
    } finally {
      setIsSyncConfirming(false);
    }
  }, [syncDialogProject, ctx]);

  const openProjectDetail = React.useCallback(
    (project: IProject) => {
      navigate(`/projects/${project.id}`, {
        state: { breadcrumbLabel: project.title },
      });
    },
    [navigate],
  );


  const getProjectRowStyle = React.useCallback(
    (project: IProject): React.CSSProperties | undefined =>
      isPendingSyncProject(project)
        ? { backgroundColor: "#eff6ff" }
        : undefined,
    [],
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
    if (filters.fromDate) items = items.filter((p) => p.startDate && new Date(p.startDate) >= new Date(filters.fromDate));
    if (filters.toDate) items = items.filter((p) => p.startDate && new Date(p.startDate) <= new Date(filters.toDate));
    return items;
  }, [ctx.filteredProjects, filters]);

  // ── Pagination ────────────────────────────────────────────────────────────
  const { paginatedItems, currentPage, totalPages, pageSize, setCurrentPage, setPageSize } =
    usePagination(localFiltered, 10, [debouncedSearch, filters]);

  // ── Loading states ────────────────────────────────────────────────────────
  const hasData = ctx.filteredProjects.length > 0;
  const isFirstLoad = ctx.loading && !hasData;

  // ── Aggregated recent changes for callout ───────────────────────────────
  const recentChanges = React.useMemo(() => {
    const all: { projectTitle: string; projectCode: string; action: string; details?: string; timestamp: string }[] = [];
    for (const p of localFiltered) {
      for (const evt of (p.histories || [])) {
        all.push({
          projectTitle: p.title,
          projectCode: getProjectPrimaryCode(p) || "",
          action: evt.action,
          details: evt.details,
          timestamp: evt.timestamp,
        });
      }
    }
    return all
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      .slice(0, 20);
  }, [localFiltered]);

  // ── Column definitions ────────────────────────────────────────────────────
  const columns: Column<IProject>[] = React.useMemo(
    () => [
      {
        title: "Cập nhật",
        width: "120px",
        sticky: "left",
        sortAccessor: (p) => (p.modifiedAt ? new Date(p.modifiedAt) : null),
        render: (p) => {
          if (!p.modifiedAt) return "—";
          const d = new Date(p.modifiedAt);
          const weekNum = getISOWeekNumber(d);
          const isCurrent = weekNum === currentWeekNumber && d.getFullYear() === new Date().getFullYear();
          
          const dateStr = d.toLocaleDateString("vi-VN", { day: '2-digit', month: '2-digit', year: 'numeric' });
          const timeStr = d.toLocaleTimeString("vi-VN", { hour: '2-digit', minute: '2-digit' });

          return (
            <button
              type="button"
              className={styles.updateCellBtn}
              onClick={(e) => { e.stopPropagation(); setHistoryPanelProject(p); }}
              title="Xem lịch sử thay đổi"
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                {isCurrent ? (
                  <span style={{ display: 'inline-block', width: 6, height: 6, borderRadius: '50%', backgroundColor: '#10b981', flexShrink: 0 }} />
                ) : (
                  <span style={{ display: 'inline-block', width: 6, height: 6, borderRadius: '50%', backgroundColor: '#d1d5db', flexShrink: 0 }} />
                )}
                <span style={{ fontSize: 13, fontWeight: 500, color: '#374151' }}>{dateStr}</span>
              </div>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center', paddingLeft: 12 }}>
                <span style={{ 
                  fontSize: 11, 
                  padding: '2px 6px', 
                  borderRadius: 4, 
                  backgroundColor: isCurrent ? '#ecfdf5' : '#f3f4f6', 
                  color: isCurrent ? '#059669' : '#6b7280',
                  border: `1px solid ${isCurrent ? '#a7f3d0' : '#e5e7eb'}`,
                  fontWeight: 500
                }}>
                  Tuần {weekNum}
                </span>
                <span style={{ fontSize: 11, color: '#9ca3af' }}>{timeStr}</span>
              </div>
            </button>
          );
        },
      },

      {
        title: "Mã nội bộ",
        width: "110px",
        sortAccessor: (p) => p.internalCode || "",
        render: (p) => (
          <button
            type="button"
            className={styles.internalCodeLink}
            onClick={() => openProjectDetail(p)}
            title={`Xem chi tiết ${p.internalCode || "dự án"}`}
          >
            {p.internalCode || "—"}
          </button>
        ),
      },
      {
        title: "Mã Công Ty",
        width: "110px",
        sortAccessor: (p) => p.projectCode || p.syncReference || "",
        render: (p) => {
          const trackingToken = getProjectTrackingToken(p);
          if (p.syncCodeStatus === "Approved" && p.projectCode) {
            return (
              <button
                type="button"
                className={styles.internalCodeLink}
                onClick={() => openProjectDetail(p)}
                title={`Xem chi tiết ${p.projectCode}`}
                style={{ color: "#059669" }}
              >
                {p.projectCode}
              </button>
            );
          }
          if (
            p.syncCodeStatus === "PendingBUApproval" ||
            p.syncCodeStatus === "PendingBODApproval"
          ) {
            return (
              <div>
                <span style={{
                  fontSize: 12, fontWeight: 500, color: "#ea580c",
                  backgroundColor: "#fff7ed",
                  border: "1px solid #fed7aa",
                  borderRadius: 4, padding: "2px 6px", display: "inline-block", whiteSpace: "nowrap"
                }}>
                  Chờ xác nhận
                </span>
                {trackingToken && (
                  <div style={{ fontSize: 11, color: "#9ca3af", marginTop: 4, whiteSpace: "nowrap" }}>
                    {trackingToken}
                  </div>
                )}
              </div>
            );
          }
          if (p.isSyncedFromPMS && trackingToken) {
            return (
              <div>
                <span style={{
                  fontSize: 12, fontWeight: 500, color: "#2563eb",
                  backgroundColor: "#eff6ff",
                  border: "1px solid #bfdbfe",
                  borderRadius: 4, padding: "2px 6px", display: "inline-block", whiteSpace: "nowrap"
                }}>
                  Đang theo dõi
                </span>
                <div style={{ fontSize: 11, color: "#9ca3af", marginTop: 4, whiteSpace: "nowrap" }}>
                  {trackingToken}
                </div>
              </div>
            );
          }
          return <span style={{ color: "#d1d5db", fontSize: 12 }}>—</span>;
        },
      },

      {
        title: "Tên dự án",
        width: "200px",
        sortAccessor: (p) => p.title,
        render: (p) => (
          <span style={{ fontWeight: 500 }}>{p.title}</span>
        ),
      },
      {
        title: "Bắt đầu",
        width: "110px",
        sortAccessor: (p) => (p.startDate ? new Date(p.startDate) : null),
        render: (p) =>
          p.startDate
            ? new Date(p.startDate).toLocaleDateString("vi-VN")
            : "—",
      },
      {
        title: "Giai đoạn",
        width: "110px",
        sortAccessor: (p) => p.milestoneTitle || "",
        render: (p) => p.milestoneTitle || "—",
      },
      {
        title: "Tiến độ",
        width: "110px",
        sortAccessor: (p) => p.progressTitle || "",
        render: (p) => p.progressTitle || "—",
      },
      {
        title: "Ngân sách",
        width: "120px",
        sortAccessor: (p) => p.budget ?? 0,
        render: (p) => (typeof p.budget === "number" ? p.budget.toLocaleString("vi-VN") : "—"),
      },
      {
        title: "Khách hàng",
        width: "140px",
        sortAccessor: (p) => p.customer,
        render: (p) => p.customer || "—",
      },
      {
        title: "BU",
        width: "80px",
        sortAccessor: (p) => p.businessUnitCode,
        render: (p) => p.businessUnitCode || "—",
      },
      {
        title: "AM",
        width: "100px",
        sortAccessor: (p) => p.am,
        render: (p) => formatProjectPerson(p.am) || "—",
      },
      {
        title: "Phụ trách",
        width: "120px",
        sortAccessor: (p) => p.leaderName || "",
        render: (p) => p.leaderName || "—",
      },
      {
        title: "Thành viên",
        width: "110px",
        render: (p) => (
          <div onClick={(e) => e.stopPropagation()}>
            <ProjectMembersCell project={p} />
          </div>
        ),
      },
      {
        title: "Hành động",
        width: "110px",
        render: (p) => {
          const canEdit = ctx.canEditProject(p);
          return (
            <div className={styles.actionBtns} onClick={(e) => e.stopPropagation()}>
              <ViewButton
                variant="icon"
                onClick={() => openProjectDetail(p)}
              />
              {canEdit && (
                <>
                  <EditButton
                    variant="icon"
                    onClick={() => navigate(`/projects/edit/${p.id}`)}
                  />
                  <DeleteButton
                    variant="icon"
                    onClick={async () => {
                      await ctx.handleDelete(p.id);
                    }}
                    confirmDialog={{
                      title: "Xóa dự án",
                      message: `Bạn có chắc muốn xóa dự án "${p.title}" không?`,
                    }}
                  />
                </>
              )}
            </div>
          );
        },
      },
    ],
    [ctx, navigate, openProjectDetail],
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
      <div className={styles.listPageWrap}>
        {/* ── Header ── */}
        <div className={styles.headerContainer}>
          <div className={styles.headerLayout}>
            <h2 style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <Icon iconName="ProjectDocument" style={{ fontSize: 22, color: "#006aad" }} />
              Tổng hợp dự án
            </h2>
          </div>

          {/* ── Filter bar & Tabs ── */}
          <div className={styles.actions} style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
            <div style={{ flex: 1, maxWidth: 320, paddingRight: 16 }}>
              <SearchBox
                value={localSearch}
                onChange={setLocalSearch}
                placeholder="Tìm kiếm dự án..."
              />
            </div>
            
            <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
              {/* Thay đổi gần đây */}
              <button
                type="button"
                ref={historyBtnRef}
                className={`${styles.historyToggle} ${historyCalloutOpen ? styles.historyToggleActive : ""}`}
                onClick={() => setHistoryCalloutOpen(!historyCalloutOpen)}
              >
                <Icon iconName="History" style={{ fontSize: 14 }} />
                {!isMobile && "Thay đổi gần đây"}
              </button>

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
                  onClick={() => navigate("create")}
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
                  {localSearch || activeFilterCount > 0
                    ? "Không tìm thấy dự án phù hợp với bộ lọc hiện tại."
                    : "Thêm dự án mới để bắt đầu quản lý."}
                </p>
              </div>
            ) : (
              (paginatedItems as IProject[]).map((p) => (
                <ProjectMobileCard
                  key={p.id}
                  project={p}
                  onSyncClick={isManager && !p.isSyncedFromPMS ? handleSyncClick : undefined}
                />
              ))
            )}
          </div>
        ) : (
          <div className={styles.tableWrap}>
            <DataTable
              items={paginatedItems as IProject[]}
              columns={columns}
              loading={isFirstLoad}
              emptyTitle="Chưa có dự án nào"
              emptyDescription={
                localSearch || activeFilterCount > 0
                  ? "Không tìm thấy dự án phù hợp với bộ lọc hiện tại."
                  : "Thêm dự án mới để bắt đầu quản lý."
              }
            />
          </div>
        )}

        <PaginationControls
          currentPage={currentPage}
          totalPages={totalPages}
          pageSize={pageSize}
          totalItems={localFiltered.length}
          onPageChange={setCurrentPage}
          onPageSizeChange={setPageSize}
        />

        {/* ── FAB: Thêm mới (Mobile only) ── */}
        {isMobile && ctx.canCreate && (
          <button
            type="button"
            className={styles.fab}
            onClick={() => navigate("create")}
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
            zIndex: 1100,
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
            <div style={{ display: "flex", gap: 24, flexDirection: "row" }}>
              <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 16 }}>
                <div>
                  <label className={formControlStyles.fieldLabel}>Từ ngày</label>
                  <input type="date" className={formControlStyles.inputControl} value={pendingFilters.fromDate}
                    onChange={(e) => setPendingFilters(p => ({ ...p, fromDate: e.target.value }))} />
                </div>
                <DropdownField label="Giai đoạn" options={milestoneOptions} value={pendingFilters.milestone}
                  onChange={(v) => setPendingFilters(p => ({ ...p, milestone: v }))} />
                <DropdownField label="BU" options={buOptions} value={pendingFilters.bu}
                  onChange={(v) => setPendingFilters(p => ({ ...p, bu: v }))} />
                <DropdownField label="Phụ trách" options={leaderOptions} value={pendingFilters.leader}
                  onChange={(v) => setPendingFilters(p => ({ ...p, leader: v }))} />
                <DropdownField label="Khách hàng / Đối tác" options={customerOptions} value={pendingFilters.customer}
                  onChange={(v) => setPendingFilters(p => ({ ...p, customer: v }))} />
              </div>
              <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 16 }}>
                <div>
                  <label className={formControlStyles.fieldLabel}>Đến ngày</label>
                  <input type="date" className={formControlStyles.inputControl} value={pendingFilters.toDate}
                    onChange={(e) => setPendingFilters(p => ({ ...p, toDate: e.target.value }))} />
                </div>
                <DropdownField label="Kết quả dự án" options={statusOptions} value={pendingFilters.status}
                  onChange={(v) => setPendingFilters(p => ({ ...p, status: v }))} />
                <input
                  type="text"
                  className={formControlStyles.inputControl}
                  placeholder="Ngân sách"
                  value={pendingFilters.budget}
                  onChange={(e) => setPendingFilters(p => ({ ...p, budget: e.target.value.replace(/[^\d]/g, "") }))}
                />
                <DropdownField label="AM" options={amOptions} value={pendingFilters.am}
                  onChange={(v) => setPendingFilters(p => ({ ...p, am: v }))} />
                <DropdownField label="Thành viên" options={memberOptions} value={pendingFilters.member}
                  onChange={(v) => setPendingFilters(p => ({ ...p, member: v }))} />
              </div>
            </div>
          </div>
          <div style={{ padding: "12px 16px", borderTop: "1px solid #e5e7eb", backgroundColor: "#f9fafb", display: "flex", justifyContent: "flex-end", gap: 10, borderBottomLeftRadius: 8, borderBottomRightRadius: 8, position: "sticky", bottom: 0 }}>
            <button type="button" className={formControlStyles.buttonGhost}
              onClick={() => {
                const empty = { fromDate: "", toDate: "", milestone: "", status: "", budget: "", bu: "", am: "", leader: "", member: "", customer: "" };
                setPendingFilters(empty); setFilters(empty); setFilterCalloutOpen(false);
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
              <div>
                <label className={formControlStyles.fieldLabel}>Từ ngày</label>
                <input type="date" className={formControlStyles.inputControl} value={pendingFilters.fromDate}
                  onChange={(e) => setPendingFilters(p => ({ ...p, fromDate: e.target.value }))} />
              </div>
              <div>
                <label className={formControlStyles.fieldLabel}>Đến ngày</label>
                <input type="date" className={formControlStyles.inputControl} value={pendingFilters.toDate}
                  onChange={(e) => setPendingFilters(p => ({ ...p, toDate: e.target.value }))} />
              </div>
              <DropdownField label="Giai đoạn" options={milestoneOptions} value={pendingFilters.milestone}
                onChange={(v) => setPendingFilters(p => ({ ...p, milestone: v }))} />
              <DropdownField label="Kết quả dự án" options={statusOptions} value={pendingFilters.status}
                onChange={(v) => setPendingFilters(p => ({ ...p, status: v }))} />
              <DropdownField label="BU" options={buOptions} value={pendingFilters.bu}
                onChange={(v) => setPendingFilters(p => ({ ...p, bu: v }))} />
              <input
                type="text"
                className={formControlStyles.inputControl}
                placeholder="Ngân sách"
                value={pendingFilters.budget}
                onChange={(e) => setPendingFilters(p => ({ ...p, budget: e.target.value.replace(/[^\d]/g, "") }))}
              />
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
                  const empty = { fromDate: "", toDate: "", milestone: "", status: "", budget: "", bu: "", am: "", leader: "", member: "", customer: "" };
                  setPendingFilters(empty); setFilters(empty); setFilterCalloutOpen(false);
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

      {/* ── History Callout (Desktop + Mobile) ── */}
      {historyCalloutOpen && (
        <Callout
          target={historyBtnRef.current}
          onDismiss={() => setHistoryCalloutOpen(false)}
          directionalHint={DirectionalHint.bottomAutoEdge}
          isBeakVisible={false}
          gapSpace={4}
          setInitialFocus
          styles={{
            calloutMain: {
              padding: 0,
              width: isMobile ? "100%" : 480,
              maxWidth: isMobile ? "min(calc(100vw - 24px), 360px)" : undefined,
              maxHeight: "75vh",
              overflowY: "auto",
              borderRadius: 8,
              boxShadow: "0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05)",
            }
          }}
        >
          <div style={{ padding: "12px 16px", borderBottom: "1px solid #e5e7eb", backgroundColor: "#f9fafb", borderTopLeftRadius: 8, borderTopRightRadius: 8 }}>
            <h4 style={{ margin: 0, fontSize: 14, color: "#111827", fontWeight: 600 }}>Thay đổi gần đây</h4>
          </div>
          <div style={{ maxHeight: 420, overflowY: "auto", padding: "8px 16px 16px" }}>
            {recentChanges.length === 0 ? (
              <div style={{ padding: 20, textAlign: "center", color: "#9ca3af", fontSize: 13, fontStyle: "italic" }}>
                Chưa có thay đổi nào.
              </div>
            ) : (
              <div className={styles.timeline}>
                {recentChanges.map((evt, i) => (
                  <div key={i} className={styles.timelineItem}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <span style={{ fontSize: 11, fontWeight: 700, color: "#006aad", backgroundColor: "#eff6ff", padding: "1px 6px", borderRadius: 4, flexShrink: 0 }}>
                        {evt.projectCode}
                      </span>
                      <span className={styles.timelineAction}>{evt.action}</span>
                    </div>
                    {evt.details && (
                      <div className={styles.timelineDetails}>{evt.details}</div>
                    )}
                    <div className={styles.timelineDate}>
                      {new Date(evt.timestamp).toLocaleDateString("vi-VN")} {new Date(evt.timestamp).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}
                      {" — "}{evt.projectTitle}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Callout>
      )}

      {/* ── History Side Panel ── */}
      {historyPanelProject && (
        <>
          {/* Overlay */}
          <div
            style={{
              position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.25)', zIndex: 999,
            }}
            onClick={() => setHistoryPanelProject(null)}
          />
          {/* Panel */}
          <div style={{
            position: 'fixed', top: 0, right: 0, bottom: 0,
            width: isMobile ? '100%' : 420,
            backgroundColor: '#fff', zIndex: 1000,
            boxShadow: '-4px 0 24px rgba(0,0,0,0.15)',
            display: 'flex', flexDirection: 'column',
          }}>
            {/* Header */}
            <div style={{
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              padding: '16px 20px', borderBottom: '1px solid #e5e7eb',
              backgroundColor: '#f9fafb',
            }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: '#111827' }}>
                  Lịch sử thay đổi
                </h3>
                <p style={{ margin: '2px 0 0', fontSize: 13, color: '#6b7280' }}>
                  <span style={{ fontWeight: 600, color: '#006aad' }}>{getProjectPrimaryCode(historyPanelProject) || "—"}</span>
                  {' '}{historyPanelProject.title}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryPanelProject(null)}
                style={{
                  border: 'none', background: 'none', cursor: 'pointer',
                  padding: 6, borderRadius: 6, color: '#6b7280', fontSize: 18, lineHeight: 1,
                }}
                title="Đóng"
              >
                ×
              </button>
            </div>

            {/* Body */}
            <div style={{ flex: 1, overflowY: 'auto', padding: '16px 20px' }}>
              {(!historyPanelProject.histories || historyPanelProject.histories.length === 0) ? (
                <div style={{ textAlign: 'center', padding: '40px 0', color: '#9ca3af' }}>
                  <Icon iconName="History" style={{ fontSize: 32, display: 'block', margin: '0 auto 12px', color: '#d1d5db' }} />
                  <p style={{ margin: 0, fontWeight: 500 }}>Chưa có lịch sử hoạt động</p>
                </div>
              ) : (
                <div style={{ position: 'relative', paddingLeft: 8 }}>
                  {[...historyPanelProject.histories]
                    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
                    .map((evt, idx, arr) => (
                      <div key={idx} style={{ position: 'relative', marginBottom: 20, paddingLeft: 30 }}>
                        {/* Line Segment separating dots */}
                        {idx < arr.length - 1 && (
                          <div style={{ position: 'absolute', left: 10, top: 12, bottom: -32, width: 2, backgroundColor: '#e5e7eb' }} />
                        )}
                        {/* Dot */}
                        <div style={{
                          position: 'absolute', left: 5, top: 6,
                          width: 12, height: 12, borderRadius: '50%',
                          border: '2px solid #006aad', backgroundColor: '#fff', zIndex: 1,
                        }} />
                        {/* Card */}
                        <div style={{
                          backgroundColor: '#f9fafb', border: '1px solid #e5e7eb',
                          borderRadius: 8, padding: '12px 14px',
                        }}>
                          <p style={{ margin: '0 0 4px', fontWeight: 600, fontSize: 13, color: '#111827' }}>
                            {evt.action}
                          </p>
                          <p style={{ margin: '0 0 6px', fontSize: 12, color: '#9ca3af' }}>
                            {new Date(evt.timestamp).toLocaleString('vi-VN', {
                              hour: '2-digit', minute: '2-digit',
                              day: '2-digit', month: '2-digit', year: 'numeric'
                            })}
                            {evt.actorName ? ` — ${evt.actorName}` : ''}
                          </p>
                          {evt.details && (
                            <p style={{
                              margin: 0, fontSize: 12, color: '#4b5563',
                              whiteSpace: 'pre-line', wordBreak: 'break-word',
                              backgroundColor: '#fff', borderRadius: 6,
                              padding: '8px 10px', border: '1px solid #e5e7eb',
                            }}>
                              {evt.details}
                            </p>
                          )}
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </div>

            {/* Footer */}
            <div style={{ padding: '12px 20px', borderTop: '1px solid #e5e7eb', backgroundColor: '#f9fafb' }}>
              <button
                type="button"
                onClick={() => navigate(`/projects/${historyPanelProject.id}`)}
                style={{
                  width: '100%', padding: '9px 0', borderRadius: 8,
                  border: '1px solid #006aad', backgroundColor: 'transparent',
                  color: '#006aad', fontWeight: 600, fontSize: 13, cursor: 'pointer',
                }}
              >
                Xem chi tiết dự án
              </button>
            </div>
          </div>
        </>
      )}
    </DataLoader>
  );
};

export default ProjectListPage;
