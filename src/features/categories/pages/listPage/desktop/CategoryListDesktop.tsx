import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import { SearchBox, formControlStyles, PaginationControls } from "@core/ui";
import DataTable, { type Column } from "@core/ui/table/DataTable";
import { DeleteButton, EditButton } from "@core/ui/buttons";
import { cx } from "@core/helper/cx";
import type { ICategory } from "../../../models/ICategory";
import type { IListPageViewProps } from "../ListPage.types";
import styles from "./CategoryListDesktop.module.scss";

export const CategoryListDesktop: React.FC<IListPageViewProps> = ({
  groups,
  selectedGroup,
  selectedGroupMeta,
  onGroupSelect,
  searchValue,
  onSearchChange,
  canManage,
  onCreate,
  onEdit,
  onDelete,
  items,
  allItemsCount,
  loading,
  emptyDescription,
  currentPage,
  totalPages,
  pageSize,
  onPageChange,
  onPageSizeChange,
}) => {
  const columns = React.useMemo<Column<ICategory>[]>(() => {
    const desktopColumns: Column<ICategory>[] = [
      {
        title: "Tiêu đề",
        sortAccessor: (item) => item.title,
        render: (item) => <span className={styles.titleCell}>{item.title}</span>,
      },
      ...(searchValue.trim()
        ? [
            {
              title: "Nhóm",
              sortAccessor: (item: ICategory) => item.group,
              render: (item: ICategory) => (
                <span className={styles.groupBadge}>{item.group}</span>
              ),
            },
          ]
        : []),
      {
        title: "Miêu tả",
        sortAccessor: (item) => item.description,
        render: (item) => (
          <span className={styles.descriptionCell}>{item.description || "—"}</span>
        ),
      },
    ];

    if (canManage) {
      desktopColumns.push({
        title: "Hành động",
        width: "116px",
        render: (item) => (
          <div className={styles.actionGroup}>
            <EditButton
              variant="icon"
              className={styles.actionButton}
              onClick={() => onEdit(item.id)}
            />
            <DeleteButton
              variant="icon"
              className={cx(styles, "actionButton", "deleteAction")}
              onClick={async () => {
                await onDelete(item.id);
              }}
              confirmDialog={{
                title: "Xóa danh mục",
                message: `Bạn chắc chắn muốn xóa danh mục "${item.title}"?`,
              }}
            />
          </div>
        ),
      });
    }

    return desktopColumns;
  }, [canManage, onDelete, onEdit, searchValue]);

  return (
    <div className={styles.desktopLayout}>
      <aside className={styles.sidebar}>
        <div className={styles.sidebarCard}>
          <div className={styles.sidebarTitle}>Nhóm danh mục</div>
          <div className={styles.groupList}>
            {groups.map((group) => (
              <button
                key={group.key}
                type="button"
                className={cx(
                  styles,
                  "groupButton",
                  selectedGroup === group.key && !searchValue.trim() && "groupButtonActive",
                )}
                onClick={() => onGroupSelect(group.key)}
              >
                <Icon iconName={group.icon} className={styles.groupButtonIcon} />
                <span>{group.label}</span>
              </button>
            ))}
          </div>
        </div>
      </aside>

      <div className={styles.desktopContent}>
        <div className={styles.toolbarCard}>
          <div className={styles.headingBlock}>
            <div className={styles.headingRow}>
              <div className={styles.headingIcon}>
                <Icon iconName={searchValue.trim() ? "Search" : (selectedGroupMeta?.icon || "Tag")} />
              </div>
              <div>
                <p className={styles.headingEyebrow}>Danh mục</p>
                <h2>{searchValue.trim() ? `Kết quả tìm kiếm "${searchValue}"` : (selectedGroupMeta?.label || selectedGroup)}</h2>
              </div>
            </div>
            <div className={styles.summaryPill}>
              {allItemsCount} mục trong nhóm hiện tại
            </div>
          </div>

          <div className={styles.actionsRow}>
            <SearchBox
              value={searchValue}
              onChange={onSearchChange}
              placeholder="Tìm kiếm danh mục..."
              className={styles.searchField}
            />
            {canManage && (
              <button
                type="button"
                className={[formControlStyles.buttonPrimary, styles.createButton].join(
                  " ",
                )}
                onClick={onCreate}
              >
                <Icon iconName="Add" />
                <span>Thêm danh mục</span>
              </button>
            )}
          </div>
        </div>

        <div className={styles.tableCard}>
          <DataTable
            items={items}
            columns={columns}
            loading={loading}
            emptyTitle="Không có dữ liệu"
            emptyDescription={emptyDescription}
          />

          <div className={styles.tableFooter}>
            <PaginationControls
              currentPage={currentPage}
              totalPages={totalPages}
              pageSize={pageSize}
              totalItems={allItemsCount}
              onPageChange={onPageChange}
              onPageSizeChange={onPageSizeChange}
            />
          </div>
        </div>
      </div>
    </div>
  );
};

export default CategoryListDesktop;
