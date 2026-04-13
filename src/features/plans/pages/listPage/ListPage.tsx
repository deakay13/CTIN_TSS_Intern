import * as React from "react";
import { useNavigate } from "react-router-dom";
import { Icon } from "@fluentui/react/lib/Icon";
import {
  SearchBox,
  formControlStyles,
  InlineAlert,
  DataLoader,
  usePagination,
  PaginationControls,
  useToast,
} from "@core/ui";
import DataTable, { type Column } from "@core/ui/table/DataTable";
import { DeleteButton, EditButton, ViewButton } from "@core/ui/buttons";
import { useIsMobile, useDebounce } from "@core/hooks";
import { usePlanContext } from "../../context/PlanContext";
import type { IPlan } from "../../models/IPlan";
import { ACTIVITY_TYPE_LABELS } from "../../models/IPlan";
import { PAGE_SIZE } from "../../config/constants";
import PlanMobileCard from "../../components/PlanMobileCard/PlanMobileCard";
import styles from "./ListPage.module.scss";

const PlanListPage: React.FC = () => {
  const ctx = usePlanContext();
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const toast = useToast();

  const [localSearch, setLocalSearch] = React.useState("");
  const debouncedSearch = useDebounce(localSearch, 250);
  const [deleteTarget, setDeleteTarget] = React.useState<IPlan | null>(null);
  const [isDeleting, setIsDeleting] = React.useState(false);

  React.useEffect(() => {
    ctx.setSearchTerm(debouncedSearch);
  }, [debouncedSearch, ctx.setSearchTerm]);

  const { paginatedItems, currentPage, totalPages, pageSize, setCurrentPage, setPageSize } =
    usePagination(ctx.filteredPlans, PAGE_SIZE, [debouncedSearch]);

  const isFirstLoad = ctx.loading && ctx.plans.length === 0;

  const handleDeleteConfirm = React.useCallback(async (plan: IPlan) => {
    setIsDeleting(true);
    const ok = await ctx.handleDelete(plan.id);
    setIsDeleting(false);
    if (ok) setDeleteTarget(null);
  }, [ctx]);

  const columns: Column<IPlan>[] = React.useMemo(
    () => [
      {
        title: "Loại",
        width: "110px",
        render: (p) => (
          <span className={`${styles.typeBadge} ${(styles as any)[`type${p.activityType}`] ?? ""}`}>
            {ACTIVITY_TYPE_LABELS[p.activityType] || p.activityType}
          </span>
        ),
      },
      {
        title: "Tiêu đề",
        sortAccessor: (p) => p.title,
        render: (p) => (
          <button
            type="button"
            className={styles.titleLink}
            onClick={() => navigate(`/plans/${p.id}`)}
            title={`Xem chi tiết: ${p.title}`}
          >
            {p.title}
          </button>
        ),
      },
      {
        title: "Nội dung",
        width: "200px",
        render: (p) =>
          p.content ? (
            <span style={{ color: "#6b7280", fontSize: 13 }}>
              {p.content.length > 60 ? p.content.substring(0, 60) + "..." : p.content}
            </span>
          ) : (
            "—"
          ),
      },
      {
        title: "Danh mục",
        width: "120px",
        sortAccessor: (p) => p.categoryTitle || "",
        render: (p) => p.categoryTitle || "—",
      },
      {
        title: "Trạng thái",
        width: "120px",
        sortAccessor: (p) => p.statusTitle || "",
        render: (p) => p.statusTitle || "—",
      },
      {
        title: "Kết thúc",
        width: "110px",
        sortAccessor: (p) => (p.endDate ? new Date(p.endDate) : null),
        render: (p) =>
          p.endDate ? new Date(p.endDate).toLocaleDateString("vi-VN") : "—",
      },
      {
        title: "Hành động",
        width: "110px",
        render: (p) => (
          <div className={styles.actionBtns} onClick={(e) => e.stopPropagation()}>
            <ViewButton variant="icon" onClick={() => navigate(`/plans/${p.id}`)} />
            <EditButton variant="icon" onClick={() => navigate(`/plans/edit/${p.id}`)} />
            <DeleteButton
              variant="icon"
              onClick={() => setDeleteTarget(p)}
              confirmDialog={{
                title: "Xóa kế hoạch",
                message: `Bạn có chắc muốn xóa kế hoạch "${p.title}" không?`,
              }}
            />
          </div>
        ),
      },
    ],
    [navigate]
  );

  return (
    <DataLoader
      loading={ctx.loading && ctx.plans.length === 0}
      loadingMessage="Đang tải kế hoạch..."
      hasAccess={true}
      showBackButton={false}
    >
      <div className={styles.listPageWrap}>
        {/* ── Header ── */}
        <div className={styles.headerContainer}>
          <div className={styles.headerLayout}>
            <h2 style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <Icon iconName="TaskManager" style={{ fontSize: 22, color: "#006aad" }} />
              Kế hoạch của tôi
            </h2>
          </div>

          <div className={styles.actions}>
            <div style={{ flex: 1, maxWidth: 320 }}>
              <SearchBox
                value={localSearch}
                onChange={setLocalSearch}
                placeholder="Tìm kiếm kế hoạch..."
              />
            </div>
            {!isMobile && (
              <button
                type="button"
                className={formControlStyles.buttonPrimary}
                onClick={() => navigate("create")}
              >
                <Icon iconName="Add" style={{ marginRight: 6 }} />
                Thêm kế hoạch
              </button>
            )}
          </div>
        </div>

        <InlineAlert type="error" message={ctx.error} />

        {/* ── Desktop table / Mobile cards ── */}
        {isMobile ? (
          <div className={styles.mobileCardList}>
            {isFirstLoad ? (
              <div className={styles.mobileLoading}>
                <Icon iconName="ProgressRingDots" style={{ fontSize: 24, color: "#006aad" }} />
                <span>Đang tải kế hoạch...</span>
              </div>
            ) : paginatedItems.length === 0 ? (
              <div className={styles.mobileEmpty}>
                <Icon iconName="TaskManager" style={{ fontSize: 40, color: "#d1d5db", display: "block", marginBottom: 12 }} />
                <p style={{ margin: 0, fontWeight: 600, color: "#6b7280" }}>Chưa có kế hoạch nào</p>
                <p style={{ margin: "4px 0 0", fontSize: 13, color: "#9ca3af" }}>
                  {localSearch ? "Không tìm thấy kế hoạch phù hợp." : "Thêm kế hoạch mới để bắt đầu."}
                </p>
              </div>
            ) : (
              (paginatedItems as IPlan[]).map((plan) => (
                <PlanMobileCard
                  key={plan.id}
                  plan={plan}
                  onClick={(p) => navigate(`/plans/${p.id}`)}
                  onEdit={(p) => navigate(`/plans/edit/${p.id}`)}
                  onDelete={(p) => setDeleteTarget(p)}
                />
              ))
            )}
          </div>
        ) : (
          <div className={styles.tableWrap}>
            <DataTable
              items={paginatedItems as IPlan[]}
              columns={columns}
              loading={isFirstLoad}
              onRowClick={(p: IPlan) => navigate(`/plans/${p.id}`)}
              emptyTitle="Chưa có kế hoạch nào"
              emptyDescription={
                localSearch
                  ? "Không tìm thấy kế hoạch phù hợp với từ khóa tìm kiếm."
                  : "Thêm kế hoạch mới để bắt đầu quản lý."
              }
            />
          </div>
        )}

        <PaginationControls
          currentPage={currentPage}
          totalPages={totalPages}
          pageSize={pageSize}
          totalItems={ctx.filteredPlans.length}
          onPageChange={setCurrentPage}
          onPageSizeChange={setPageSize}
        />

        {/* ── FAB (Mobile) ── */}
        {isMobile && (
          <button
            type="button"
            className={styles.fab}
            onClick={() => navigate("create")}
            title="Thêm kế hoạch mới"
          >
            <Icon iconName="Add" style={{ fontSize: 24, color: "#fff" }} />
          </button>
        )}

        {/* ── Delete confirm dialog ── */}
        {deleteTarget && (
          <div className={styles.confirmOverlay}>
            <div className={styles.confirmDialog}>
              <h3>Xóa kế hoạch</h3>
              <p>Bạn có chắc muốn xóa kế hoạch <strong>"{deleteTarget.title}"</strong> không?</p>
              <div className={styles.confirmActions}>
                <button
                  type="button"
                  className={formControlStyles.buttonGhost}
                  onClick={() => setDeleteTarget(null)}
                  disabled={isDeleting}
                >
                  Huỷ
                </button>
                <button
                  type="button"
                  className={formControlStyles.buttonDanger}
                  onClick={() => handleDeleteConfirm(deleteTarget)}
                  disabled={isDeleting}
                >
                  {isDeleting ? "Đang xóa..." : "Xóa"}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </DataLoader>
  );
};

export default PlanListPage;
