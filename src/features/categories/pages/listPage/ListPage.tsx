import * as React from "react";
import { useNavigate } from "react-router-dom";
import { Icon } from "@fluentui/react/lib/Icon";
import { useCategoryContext } from "../../context/CategoryContext";
import { CATEGORY_GROUPS } from "../../config/constants";
import {
  SearchBox,
  formControlStyles,
  InlineAlert,
  DataLoader,
  usePagination,
  PaginationControls,
} from "@core/ui";
import DataTable, { type Column } from "@core/ui/table/DataTable";
import { DeleteButton, EditButton } from "@core/ui/buttons";
import { useDebounce } from "@core/hooks";
import type { ICategory } from "../../models/ICategory";
import styles from "./ListPage.module.scss";

const CategoryListPage: React.FC = () => {
  const ctx = useCategoryContext();
  const navigate = useNavigate();

  const [localSearch, setLocalSearch] = React.useState("");
  const debouncedSearch = useDebounce(localSearch, 250);

  React.useEffect(() => {
    ctx.setSearchTerm(debouncedSearch);
  }, [debouncedSearch, ctx.setSearchTerm]);

  const handleGroupSelect = (key: string) => {
    ctx.setSelectedGroup(key);
    setLocalSearch("");
    ctx.setSearchTerm("");
  };

  const columns = React.useMemo<Column<ICategory>[]>(() => {
    const cols: Column<ICategory>[] = [
      {
        title: "Tiêu đề",
        sortAccessor: (c) => c.title,
        render: (c) => <span style={{ fontWeight: 500 }}>{c.title}</span>,
      },
      {
        title: "Miêu tả",
        sortAccessor: (c) => c.description,
        render: (c) => c.description || "—",
      },
    ];

    if (ctx.isManager) {
      cols.push({
        title: "Hành động",
        width: "90px",
        render: (c) => (
          <div className={styles.actionBtns}>
            <EditButton
              variant="icon"
              onClick={() => navigate(`/categories/edit/${c.id}`)}
            />
            <DeleteButton
              variant="icon"
              onClick={async () => {
                await ctx.handleDelete(c.id);
              }}
              confirmDialog={{
                title: "Xóa danh mục",
                message: `Bạn chắc chắn muốn xóa danh mục "${c.title}"?`,
              }}
            />
          </div>
        ),
      });
    }
    return cols;
  }, [ctx.isManager, navigate, ctx.handleDelete]);

  const {
    paginatedItems,
    currentPage,
    totalPages,
    pageSize,
    setCurrentPage,
    setPageSize,
  } = usePagination(ctx.groupedItems, 10, [ctx.selectedGroup, debouncedSearch]);

  return (
    <DataLoader
      loading={!ctx.roleResolved || ctx.loading}
      loadingMessage={
        !ctx.roleResolved
          ? "Đang kiểm tra phân quyền..."
          : "Đang tải danh mục..."
      }
      hasAccess={ctx.canView}
      accessDeniedMessage="Bạn không có quyền truy cập module Danh mục."
      showBackButton={false}
    >
      <div className={styles.listPageWrap}>
        {/* ── Sidebar nhóm ── */}
        <aside className={styles.groupSidebar}>
          <div className={styles.groupSidebarTitle}>Nhóm danh mục</div>
          {CATEGORY_GROUPS.map((g) => (
            <button
              key={g.key}
              type="button"
              className={`${styles.groupButton} ${
                ctx.selectedGroup === g.key ? styles.groupButtonActive : ""
              }`}
              onClick={() => handleGroupSelect(g.key)}
            >
              <Icon iconName={g.icon} style={{ fontSize: 15 }} />
              {g.label}
            </button>
          ))}
        </aside>

        {/* ── Nội dung chính ── */}
        <div className={styles.mainContent}>
          {/* Mobile: dropdown chọn nhóm */}
          <div className={styles.groupDropdown}>
            <select
              value={ctx.selectedGroup}
              onChange={(e) => handleGroupSelect(e.target.value)}
              style={{ width: "100%", padding: "8px 12px", borderRadius: 6, border: "1px solid #d1d5db", fontSize: 14 }}
            >
              {CATEGORY_GROUPS.map((g) => (
                <option key={g.key} value={g.key}>
                  {g.label}
                </option>
              ))}
            </select>
          </div>

          <div className={styles.headerContainer}>
            <div className={styles.headerLeft}>
              <h2 style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <Icon
                  iconName={CATEGORY_GROUPS.find((g) => g.key === ctx.selectedGroup)?.icon || "Tag"}
                  style={{ fontSize: 22, color: "#006aad" }}
                />
                {ctx.selectedGroup}
              </h2>
            </div>

            <div className={styles.actions}>
              <SearchBox
                value={localSearch}
                onChange={setLocalSearch}
                placeholder="Tìm kiếm danh mục..."
              />
              {ctx.isManager && (
                <button
                  type="button"
                  className={formControlStyles.buttonPrimary}
                  onClick={() => navigate("create")}
                >
                  <Icon iconName="Add" style={{ marginRight: 6 }} />
                  Thêm danh mục
                </button>
              )}
            </div>
          </div>

          <InlineAlert type="error" message={ctx.error} />

          <div style={{ flex: 1, paddingBottom: 16 }}>
            <DataTable
              items={paginatedItems}
              columns={columns}
              loading={ctx.loading && ctx.groupedItems.length === 0}
              emptyTitle="Không có dữ liệu"
              emptyDescription={
                ctx.searchTerm
                  ? "Không tìm thấy danh mục phù hợp."
                  : "Nhóm này chưa có danh mục nào."
              }
            />
          </div>

          <PaginationControls
            currentPage={currentPage}
            totalPages={totalPages}
            pageSize={pageSize}
            totalItems={ctx.groupedItems.length}
            onPageChange={setCurrentPage}
            onPageSizeChange={setPageSize}
          />
        </div>
      </div>
    </DataLoader>
  );
};

export default CategoryListPage;
