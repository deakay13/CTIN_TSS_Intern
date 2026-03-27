import * as React from "react";
import { useNavigate } from "react-router-dom";
import { Icon } from "@fluentui/react/lib/Icon";
import { useCategoryContext } from "../../context/CategoryContext";
import { CATEGORY_GROUPS } from "../../config/constants";
import {
  SearchBox,
  formControlStyles,
  InlineAlert,
  Spinner,
  AccessDenied,
} from "@core/ui";
import { DeleteButton } from "@core/ui/buttons";
import { useDebounce } from "@core/hooks";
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

  if (!ctx.roleResolved || ctx.loading) {
    const label = !ctx.roleResolved
      ? "Đang kiểm tra phân quyền..."
      : "Đang tải danh mục...";
    return (
      <div
        style={{
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          minHeight: 320,
        }}
      >
        <Spinner size="large" label={label} />
      </div>
    );
  }

  // Employee không có quyền vào CAT
  if (ctx.roleResolved && !ctx.canView) {
    return (
      <AccessDenied message="Bạn không có quyền truy cập module Danh mục." />
    );
  }

  return (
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
            <h2>{ctx.selectedGroup}</h2>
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

        {ctx.groupedItems.length === 0 ? (
          <div
            style={{
              textAlign: "center",
              padding: "48px 24px",
              color: "#9ca3af",
            }}
          >
            <Icon iconName="Tag" style={{ fontSize: 40, marginBottom: 12, display: "block", margin: "0 auto 8px" }} />
            <p style={{ margin: 0, fontWeight: 600 }}>Không có dữ liệu</p>
            <p style={{ margin: "4px 0 0", fontSize: 13 }}>
              {ctx.searchTerm
                ? "Không tìm thấy danh mục phù hợp."
                : "Nhóm này chưa có danh mục nào."}
            </p>
          </div>
        ) : (
          <table className={styles.table}>
            <thead className={styles.tableHeader}>
              <tr>
                <th>Tiêu đề</th>
                <th>Miêu tả</th>
                {ctx.isManager && <th>Hành động</th>}
              </tr>
            </thead>
            <tbody>
              {ctx.groupedItems.map((item) => (
                <tr key={item.id} className={styles.tableRow}>
                  <td className={styles.tdTitle}>{item.title}</td>
                  <td className={styles.tdDescription}>{item.description}</td>
                  {ctx.isManager && (
                    <td className={styles.tdActions}>
                      <div className={styles.actionBtns}>
                        <button
                          type="button"
                          title="Chỉnh sửa"
                          onClick={() => navigate(`/categories/edit/${item.id}`)}
                          style={{
                            background: "none",
                            border: "none",
                            cursor: "pointer",
                            color: "#2563eb",
                            padding: 4,
                          }}
                        >
                          <Icon iconName="Edit" />
                        </button>
                        <DeleteButton
                          variant="icon"
                          onClick={async () => {
                            await ctx.handleDelete(item.id);
                          }}
                          confirmDialog={{
                            title: "Xóa danh mục",
                            message: `Bạn chắc chắn muốn xóa danh mục "${item.title}"?`,
                          }}
                        />
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};

export default CategoryListPage;
