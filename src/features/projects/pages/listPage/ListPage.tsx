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
} from "@core/ui";
import { DeleteButton, EditButton, ViewButton } from "@core/ui/buttons";
import { useDebounce } from "@core/hooks";
import { ProjectMembersCell } from "../../components/ProjectMembersCell/ProjectMembersCell";
import styles from "./ListPage.module.scss";

// ── Helpers ─────────────────────────────────────────────────────────────────
function getISOWeekNumber(d: Date): number {
  const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  return Math.ceil(((date.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

const currentWeekNumber = getISOWeekNumber(new Date());

// ── Main page ─────────────────────────────────────────────────────────────────
const ProjectListPage: React.FC = () => {
  const ctx = useProjectContext();
  const navigate = useNavigate();

  // ── Search & filter state ─────────────────────────────────────────────────
  const [localSearch, setLocalSearch] = React.useState("");
  const debouncedSearch = useDebounce(localSearch, 250);

  const [filters, setFilters] = React.useState({
    fromDate: "",
    toDate: "",
    milestone: "",
    status: "",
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

  // ── Detail panel state ────────────────────────────────────────────────────
  const [selectedProject, setSelectedProject] = React.useState<IProject | null>(null);

  const handleRowClick = React.useCallback(
    (p: unknown) => {
      navigate(`/projects/${(p as IProject).id}`);
    },
    [navigate]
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
      { value: "", label: "Tất cả trạng thái" },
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
    const titles = new Set(ctx.filteredProjects.map((p) => p.am || "").filter(Boolean));
    return [{ value: "", label: "Tất cả AM" }, ...Array.from(titles).sort().map((t) => ({ value: t, label: t }))];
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
    usePagination(localFiltered, 15, [debouncedSearch, filters]);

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
          projectCode: p.internalCode || p.projectCode || "",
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
            <div className={styles.updateCell}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                {isCurrent ? (
                  <span style={{ display: 'inline-block', width: 6, height: 6, borderRadius: '50%', backgroundColor: '#10b981', flexShrink: 0 }} title="Mới cập nhật tuần này" />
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
            </div>
          );
        },
      },
      {
        title: "Mã DA",
        width: "120px",
        sortAccessor: (p) => p.internalCode || p.projectCode || "",
        render: (p) => (
          <span style={{ fontWeight: 600, color: "#006aad" }}>
            {p.internalCode || p.projectCode || "—"}
          </span>
        ),
      },
      {
        title: "Tên dự án",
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
        sortAccessor: (p) => p.milestoneTitle || "",
        render: (p) => p.milestoneTitle || "—",
      },
      {
        title: "Tiến độ",
        sortAccessor: (p) => p.progressTitle || "",
        render: (p) => p.progressTitle || "—",
      },
      {
        title: "Khách hàng",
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
        sortAccessor: (p) => p.am,
        render: (p) => p.am || "—",
      },
      {
        title: "Phụ trách",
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
        title: "Đồng bộ",
        width: "90px",
        render: (p) => (
          <span
            className={
              p.isSyncedFromPMS ? styles.badgeSynced : styles.badgeNotSynced
            }
          >
            {p.isSyncedFromPMS ? "Yes" : "No"}
          </span>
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
                onClick={() => navigate(`/projects/${p.id}`)}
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
    [ctx, navigate],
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
            <h2>Tổng hợp dự án <span style={{ fontWeight: 400, fontSize: 14, color: "#6b7280" }}>(Tuần hiện tại {currentWeekNumber})</span></h2>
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
            
            <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
              <button
                type="button"
                ref={historyBtnRef}
                className={`${styles.historyToggle} ${historyCalloutOpen ? styles.historyToggleActive : ""}`}
                onClick={() => setHistoryCalloutOpen(!historyCalloutOpen)}
              >
                <Icon iconName="History" style={{ fontSize: 14 }} />
                Thay đổi gần đây
              </button>
              <div className={styles.tabContainer}>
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
              
              {/* ── Active Filter Summary from Mockup ── */}
              {activeFilterCount > 0 && (
                <div className={styles.filterSummary}>
                  {(() => {
                    const parts = [];
                    if (filters.fromDate && filters.toDate) {
                      parts.push(`Từ ngày ${new Date(filters.fromDate).toLocaleDateString("vi-VN")} đến ${new Date(filters.toDate).toLocaleDateString("vi-VN")}`);
                    } else if (filters.fromDate) {
                      parts.push(`Từ ngày ${new Date(filters.fromDate).toLocaleDateString("vi-VN")}`);
                    } else if (filters.toDate) {
                      parts.push(`Đến ngày ${new Date(filters.toDate).toLocaleDateString("vi-VN")}`);
                    }
                    if (filters.milestone) parts.push(`Giai đoạn ${filters.milestone}`);
                    if (filters.status) parts.push(`Trạng thái ${filters.status}`);
                    if (filters.bu) parts.push(`BU ${filters.bu}`);
                    if (filters.am) parts.push(`AM ${filters.am}`);
                    if (filters.leader) parts.push(`Phụ trách ${filters.leader}`);
                    if (filters.member) parts.push(`Thành viên ${filters.member}`);
                    if (filters.customer) parts.push(`Khách hàng ${filters.customer}`);
                    return parts.join(", ") + ".";
                  })()}
                  <button 
                    type="button" 
                    className={styles.clearFilterIcon} 
                    onClick={() => {
                      const empty = { fromDate: "", toDate: "", milestone: "", status: "", bu: "", am: "", leader: "", member: "", customer: "" };
                      setFilters(empty);
                      setPendingFilters(empty);
                    }}
                    title="Xoá bộ lọc"
                  >
                    X
                  </button>
                </div>
              )}
              </div>
              
              {ctx.canCreate && (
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

        {/* ── DataTable ── */}
        <div className={styles.tableWrap}>
          <DataTable
            items={paginatedItems as IProject[]}
            columns={columns}
            loading={isFirstLoad}
            onRowClick={handleRowClick}
            emptyTitle="Chưa có dự án nào"
            emptyDescription={
              localSearch || activeFilterCount > 0
                ? "Không tìm thấy dự án phù hợp với bộ lọc hiện tại."
                : "Thêm dự án mới để bắt đầu quản lý."
            }
          />
        </div>

        <PaginationControls
          currentPage={currentPage}
          totalPages={totalPages}
          pageSize={pageSize}
          totalItems={localFiltered.length}
          onPageChange={setCurrentPage}
          onPageSizeChange={setPageSize}
        />
      </div>

      {/* ── Filter Callout ── */}
      {filterCalloutOpen && (
        <Callout
          target={filterBtnRef.current}
          onDismiss={() => setFilterCalloutOpen(false)}
          directionalHint={DirectionalHint.bottomRightEdge}
          setInitialFocus
          styles={{ 
            calloutMain: { padding: 0, width: 640, borderRadius: 8, boxShadow: "0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05)" } 
          }}
        >
          <div style={{ padding: "20px 24px" }}>
            <div style={{ display: "flex", gap: 24 }}>
              <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 16 }}>
                <div>
                  <label className={formControlStyles.fieldLabel}>Từ ngày</label>
                  <input 
                    type="date" 
                    className={formControlStyles.inputControl} 
                    value={pendingFilters.fromDate} 
                    onChange={(e) => setPendingFilters(p => ({ ...p, fromDate: e.target.value }))} 
                  />
                </div>
                <DropdownField 
                  label="Giai đoạn" 
                  options={milestoneOptions} 
                  value={pendingFilters.milestone} 
                  onChange={(v) => setPendingFilters(p => ({ ...p, milestone: v }))} 
                />
                <DropdownField 
                  label="BU" 
                  options={buOptions} 
                  value={pendingFilters.bu} 
                  onChange={(v) => setPendingFilters(p => ({ ...p, bu: v }))} 
                />
                <DropdownField 
                  label="Phụ trách" 
                  options={leaderOptions} 
                  value={pendingFilters.leader} 
                  onChange={(v) => setPendingFilters(p => ({ ...p, leader: v }))} 
                />
                <DropdownField 
                  label="Khách hàng / Đối tác" 
                  options={customerOptions} 
                  value={pendingFilters.customer} 
                  onChange={(v) => setPendingFilters(p => ({ ...p, customer: v }))} 
                />
              </div>
              <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 16 }}>
                <div>
                  <label className={formControlStyles.fieldLabel}>Đến ngày</label>
                  <input 
                    type="date" 
                    className={formControlStyles.inputControl} 
                    value={pendingFilters.toDate} 
                    onChange={(e) => setPendingFilters(p => ({ ...p, toDate: e.target.value }))} 
                  />
                </div>
                <DropdownField 
                  label="Trạng thái" 
                  options={statusOptions} 
                  value={pendingFilters.status} 
                  onChange={(v) => setPendingFilters(p => ({ ...p, status: v }))} 
                />
                <DropdownField 
                  label="AM" 
                  options={amOptions} 
                  value={pendingFilters.am} 
                  onChange={(v) => setPendingFilters(p => ({ ...p, am: v }))} 
                />
                <DropdownField 
                  label="Thành viên" 
                  options={memberOptions} 
                  value={pendingFilters.member} 
                  onChange={(v) => setPendingFilters(p => ({ ...p, member: v }))} 
                />
              </div>
            </div>
          </div>
          
          <div style={{ padding: "12px 24px", borderTop: "1px solid #e5e7eb", backgroundColor: "#f9fafb", display: "flex", justifyContent: "flex-end", gap: 12, borderBottomLeftRadius: 8, borderBottomRightRadius: 8 }}>
            <button
              type="button"
              className={formControlStyles.buttonGhost}
              onClick={() => {
                const empty = { fromDate: "", toDate: "", milestone: "", status: "", bu: "", am: "", leader: "", member: "", customer: "" };
                setPendingFilters(empty);
                setFilters(empty);
                setFilterCalloutOpen(false);
              }}
              style={{ marginRight: "auto", color: "#dc2626" }}
            >
              Xoá lọc
            </button>
            <button
              type="button"
              className={formControlStyles.buttonSecondary}
              onClick={() => setFilterCalloutOpen(false)}
            >
              Huỷ
            </button>
            <button
              type="button"
              className={formControlStyles.buttonPrimary}
              onClick={() => {
                setFilters(pendingFilters);
                setFilterCalloutOpen(false);
              }}
            >
              Áp dụng
            </button>
          </div>
        </Callout>
      )}

      {/* ── History Callout ── */}
      {historyCalloutOpen && (
        <Callout
          target={historyBtnRef.current}
          onDismiss={() => setHistoryCalloutOpen(false)}
          directionalHint={DirectionalHint.bottomLeftEdge}
          setInitialFocus
          styles={{
            calloutMain: { padding: 0, width: 480, borderRadius: 8, boxShadow: "0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05)" }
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
    </DataLoader>
  );
};

export default ProjectListPage;
