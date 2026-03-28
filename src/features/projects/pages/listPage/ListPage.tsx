import * as React from "react";
import { useNavigate } from "react-router-dom";
import { Icon } from "@fluentui/react/lib/Icon";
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
  SidePanel,
  DropdownField,
} from "@core/ui";
import { DeleteButton, EditButton, ViewButton } from "@core/ui/buttons";
import { useDebounce } from "@core/hooks";
import styles from "./ListPage.module.scss";

// ── Detail panel body ─────────────────────────────────────────────────────────
const ProjectDetailBody: React.FC<{ project: IProject }> = ({ project }) => (
  <div className={styles.detailGrid}>
    <div className={styles.detailField}>
      <span className={styles.detailLabel}>Mã nội bộ</span>
      <span className={styles.detailValue}>
        {project.internalCode || project.projectCode || "—"}
      </span>
    </div>
    <div className={styles.detailField}>
      <span className={styles.detailLabel}>BU</span>
      <span className={styles.detailValue}>{project.businessUnitCode || "—"}</span>
    </div>
    <div className={`${styles.detailField} ${styles.detailFullWidth}`}>
      <span className={styles.detailLabel}>Tên dự án</span>
      <span className={styles.detailValue} style={{ fontWeight: 600, fontSize: 15 }}>
        {project.title}
      </span>
    </div>
    <div className={styles.detailField}>
      <span className={styles.detailLabel}>Khách hàng</span>
      <span className={styles.detailValue}>{project.customer || "—"}</span>
    </div>
    <div className={styles.detailField}>
      <span className={styles.detailLabel}>AM phụ trách</span>
      <span className={styles.detailValue}>{project.am || "—"}</span>
    </div>
    <div className={styles.detailField}>
      <span className={styles.detailLabel}>Người phụ trách</span>
      <span className={styles.detailValue}>{project.leaderName || "—"}</span>
    </div>
    <div className={styles.detailField}>
      <span className={styles.detailLabel}>Ngày bắt đầu</span>
      <span className={styles.detailValue}>
        {project.startDate
          ? new Date(project.startDate).toLocaleDateString("vi-VN")
          : "—"}
      </span>
    </div>
    <div className={styles.detailField}>
      <span className={styles.detailLabel}>Giai đoạn</span>
      <span className={styles.detailValue}>{project.milestoneTitle || "—"}</span>
    </div>
    <div className={styles.detailField}>
      <span className={styles.detailLabel}>Tiến độ</span>
      <span className={styles.detailValue}>{project.progressTitle || "—"}</span>
    </div>
    <div className={styles.detailField}>
      <span className={styles.detailLabel}>Đồng bộ PMS</span>
      <span className={styles.detailValue}>
        <span className={project.isSyncedFromPMS ? styles.badgeSynced : styles.badgeNotSynced}>
          {project.isSyncedFromPMS ? "Đã đồng bộ" : "Chưa đồng bộ"}
        </span>
      </span>
    </div>
    {project.technologyTitles && project.technologyTitles.length > 0 && (
      <div className={`${styles.detailField} ${styles.detailFullWidth}`}>
        <span className={styles.detailLabel}>Công nghệ</span>
        <span className={styles.detailValue}>
          {project.technologyTitles.join(", ")}
        </span>
      </div>
    )}
    {project.description && (
      <div className={`${styles.detailField} ${styles.detailFullWidth}`}>
        <span className={styles.detailLabel}>Mô tả</span>
        <span className={styles.detailValue}>{project.description}</span>
      </div>
    )}
    {project.memberNames && project.memberNames.length > 0 && (
      <div className={`${styles.detailField} ${styles.detailFullWidth}`}>
        <span className={styles.detailLabel}>Thành viên</span>
        <span className={styles.detailValue}>
          {project.memberNames.join(", ")}
        </span>
      </div>
    )}
  </div>
);

// ── Main page ─────────────────────────────────────────────────────────────────
const ProjectListPage: React.FC = () => {
  const ctx = useProjectContext();
  const navigate = useNavigate();

  // ── Search & filter state ─────────────────────────────────────────────────
  const [localSearch, setLocalSearch] = React.useState("");
  const debouncedSearch = useDebounce(localSearch, 250);

  const [buFilter, setBuFilter] = React.useState("");
  const [milestoneFilter, setMilestoneFilter] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("");
  const [customerFilter, setCustomerFilter] = React.useState("");
  
  const [filterPanelOpen, setFilterPanelOpen] = React.useState(false);

  const activeFilterCount = React.useMemo(() => {
    let count = 0;
    if (buFilter) count++;
    if (milestoneFilter) count++;
    if (statusFilter) count++;
    if (customerFilter) count++;
    return count;
  }, [buFilter, milestoneFilter, statusFilter, customerFilter]);

  React.useEffect(() => {
    ctx.setSearchTerm(debouncedSearch);
  }, [debouncedSearch, ctx.setSearchTerm]);

  // ── Detail panel state ────────────────────────────────────────────────────
  const [selectedProject, setSelectedProject] = React.useState<IProject | null>(null);
  const [panelOpen, setPanelOpen] = React.useState(false);

  const handleRowClick = React.useCallback((p: unknown) => {
    setSelectedProject(p as IProject);
    setPanelOpen(true);
  }, []);

  const handlePanelClose = React.useCallback(() => {
    setPanelOpen(false);
  }, []);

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

  // ── Local filter after VM search ──────────────────────────────────────────
  const localFiltered = React.useMemo(() => {
    let items = ctx.filteredProjects;
    if (buFilter) items = items.filter((p) => p.businessUnitCode === buFilter);
    if (milestoneFilter) items = items.filter((p) => p.milestoneTitle === milestoneFilter);
    if (statusFilter) items = items.filter((p) => p.statusTitle === statusFilter);
    if (customerFilter) items = items.filter((p) => p.customer === customerFilter);
    return items;
  }, [ctx.filteredProjects, buFilter, milestoneFilter, statusFilter, customerFilter]);

  // ── Pagination ────────────────────────────────────────────────────────────
  const { paginatedItems, currentPage, totalPages, pageSize, setCurrentPage, setPageSize } =
    usePagination(localFiltered, 15, [debouncedSearch, buFilter, milestoneFilter, statusFilter, customerFilter]);

  // ── Loading states ────────────────────────────────────────────────────────
  const hasData = ctx.filteredProjects.length > 0;
  const isFirstLoad = ctx.loading && !hasData;

  // ── Column definitions ────────────────────────────────────────────────────
  const columns: Column<IProject>[] = React.useMemo(
    () => [
      {
        title: "Mã DA",
        width: "120px",
        sticky: "left",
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
        title: "Bắt đầu",
        width: "110px",
        sortAccessor: (p) => (p.startDate ? new Date(p.startDate) : null),
        render: (p) =>
          p.startDate
            ? new Date(p.startDate).toLocaleDateString("vi-VN")
            : "—",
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
            <div className={styles.actionBtns}>
              <ViewButton
                variant="icon"
                onClick={() => {
                  setSelectedProject(p);
                  setPanelOpen(true);
                }}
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
            <h2>Danh sách dự án</h2>
            {ctx.canCreate && (
              <button
                type="button"
                className={formControlStyles.buttonPrimary}
                onClick={() => navigate("create")}
              >
                <Icon iconName="Add" style={{ marginRight: 6 }} />
                Thêm dự án
              </button>
            )}
          </div>

          {/* ── Filter bar ── */}
          <div className={styles.actions}>
            <SearchBox
              value={localSearch}
              onChange={setLocalSearch}
              placeholder="Tìm kiếm danh sách dự án..."
            />
            <div className={styles.filterBtnWrap}>
              <button
                type="button"
                className={formControlStyles.buttonSecondary}
                onClick={() => setFilterPanelOpen(true)}
              >
                <Icon iconName="Filter" style={{ marginRight: 6 }} />
                Lọc nâng cao
              </button>
              {activeFilterCount > 0 && (
                <span className={styles.filterBadge}>{activeFilterCount}</span>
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
              localSearch || buFilter || milestoneFilter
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

      {/* ── Detail SidePanel ── */}
      <SidePanel
        isOpen={panelOpen}
        onClose={handlePanelClose}
        title={selectedProject?.title ?? "Chi tiết dự án"}
        headerIcon="ProjectCollection"
        width="wide"
        footer={
          selectedProject && ctx.canEditProject(selectedProject) ? (
            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
              <button
                type="button"
                className={formControlStyles.buttonSecondary}
                onClick={handlePanelClose}
              >
                Đóng
              </button>
              <button
                type="button"
                className={formControlStyles.buttonPrimary}
                onClick={() => {
                  setPanelOpen(false);
                  navigate(`/projects/edit/${selectedProject.id}`);
                }}
              >
                <Icon iconName="Edit" style={{ marginRight: 6 }} />
                Chỉnh sửa
              </button>
            </div>
          ) : (
            <div style={{ display: "flex", justifyContent: "flex-end" }}>
              <button
                type="button"
                className={formControlStyles.buttonSecondary}
                onClick={handlePanelClose}
              >
                Đóng
              </button>
            </div>
          )
        }
      >
        {selectedProject && <ProjectDetailBody project={selectedProject} />}
      </SidePanel>

      {/* ── Filter SidePanel ── */}
      <SidePanel
        isOpen={filterPanelOpen}
        onClose={() => setFilterPanelOpen(false)}
        title="Lọc dự án nâng cao"
        headerIcon="Filter"
        width="medium"
        footer={
          <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", width: "100%" }}>
            <button
              type="button"
              className={formControlStyles.buttonGhost}
              onClick={() => {
                setBuFilter("");
                setMilestoneFilter("");
                setStatusFilter("");
                setCustomerFilter("");
              }}
              style={{ marginRight: "auto" }}
            >
              Xoá bộ lọc
            </button>
            <button
              type="button"
              className={formControlStyles.buttonPrimary}
              onClick={() => setFilterPanelOpen(false)}
            >
              Hoàn tất
            </button>
          </div>
        }
      >
        <div className={styles.filterForm}>
          <div className={styles.filterRow}>
            <DropdownField
              label="Giai đoạn dự án"
              options={milestoneOptions}
              value={milestoneFilter}
              onChange={setMilestoneFilter}
            />
          </div>
          <div className={styles.filterRow}>
            <DropdownField
              label="Trạng thái"
              options={statusOptions}
              value={statusFilter}
              onChange={setStatusFilter}
            />
          </div>
          <div className={styles.filterRow}>
            <DropdownField
              label="Business Unit (BU)"
              options={buOptions}
              value={buFilter}
              onChange={setBuFilter}
            />
          </div>
          <div className={styles.filterRow}>
            <DropdownField
              label="Khách hàng / Đối tác"
              options={customerOptions}
              value={customerFilter}
              onChange={setCustomerFilter}
            />
          </div>
        </div>
      </SidePanel>
    </DataLoader>
  );
};

export default ProjectListPage;
