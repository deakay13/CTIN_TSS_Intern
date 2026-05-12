import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import { PaginationControls, SearchBox } from "@core/ui";
import { DeleteButton, EditButton } from "@core/ui/buttons";
import { cx } from "@core/helper/cx";
import type { IListPageViewProps } from "../ListPage.types";
import styles from "./CategoryListMobile.module.scss";

export const CategoryListMobile: React.FC<IListPageViewProps> = ({
  groups,
  selectedGroup,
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
  const gridClassName = cx(
    styles,
    "rowGrid",
    canManage ? "rowGridManage" : "rowGridReadOnly",
  );

  return (
    <div className={styles.mobileLayout}>
      <SearchBox
        value={searchValue}
        onChange={onSearchChange}
        placeholder="Tìm kiếm"
        className={styles.searchField}
        collapsible
      />

      {searchValue.trim() ? (
        <div className={styles.globalSearchPanel}>
          <div className={styles.groupSummary}>
            Tìm thấy {items.length} kết quả
          </div>
          
          <div className={cx(styles, "tableHead", canManage && "tableHeadManage")}>
            <span>Tiêu đề</span>
            <span>Miêu tả</span>
            {canManage && <span className={styles.actionHead}>Tác vụ</span>}
          </div>

          <div className={styles.itemList}>
            {loading ? (
              <div className={styles.stateRow}>Đang tải kết quả...</div>
            ) : items.length > 0 ? (
              items.map((item) => (
                <div key={item.id} className={cx(styles, "itemRow", gridClassName)}>
                  <div className={styles.itemCell}>
                    <div className={styles.itemTitle}>{item.title}</div>
                    <div className={styles.itemGroupBadge}>{item.group}</div>
                  </div>

                  <div className={styles.itemCell}>
                    <div className={styles.itemDescription}>
                      {item.description || "—"}
                    </div>
                  </div>

                  {canManage && (
                    <div className={styles.itemActions}>
                      <EditButton
                        variant="icon"
                        className={styles.itemAction}
                        onClick={() => onEdit(item.id)}
                      />
                      <DeleteButton
                        variant="icon"
                        className={cx(styles, "itemAction", "deleteAction")}
                        onClick={async () => {
                          await onDelete(item.id);
                        }}
                        confirmDialog={{
                          title: "Xóa danh mục",
                          message: `Bạn chắc chắn muốn xóa danh mục "${item.title}"?`,
                        }}
                      />
                    </div>
                  )}
                </div>
              ))
            ) : (
              <div className={styles.stateRow}>Không tìm thấy danh mục phù hợp.</div>
            )}
          </div>
        </div>
      ) : (
        <div className={styles.sectionStack}>
          {groups.map((group) => {
            const isExpanded = group.key === selectedGroup;

            return (
              <section
                key={group.key}
                className={cx(styles, "groupSection", isExpanded && "groupSectionActive")}
              >
                <button
                  type="button"
                  className={styles.groupHeader}
                  onClick={() => onGroupSelect(isExpanded ? "" : group.key)}
                >
                  <span className={styles.groupHeaderLabel}>{group.label}</span>
                  <Icon
                    iconName="ChevronDown"
                    className={cx(
                      styles,
                      "groupHeaderIcon",
                      isExpanded && "groupHeaderIconOpen",
                    )}
                  />
                </button>

                {isExpanded && (
                  <div className={styles.groupPanel}>
                    <div className={styles.groupPanelInner}>
                      <div className={styles.groupSummary}>
                        {allItemsCount} danh mục trong nhóm hiện tại
                      </div>

                      <div className={cx(styles, "tableHead", canManage && "tableHeadManage")}>
                        <span>Tiêu đề</span>
                        <span>Miêu tả</span>
                        {canManage && <span className={styles.actionHead}>Tác vụ</span>}
                      </div>

                      <div className={styles.itemList}>
                        {loading ? (
                          <div className={styles.stateRow}>Đang tải danh mục...</div>
                        ) : items.length > 0 ? (
                          items.map((item) => (
                            <div key={item.id} className={cx(styles, "itemRow", gridClassName)}>
                              <div className={styles.itemCell}>
                                <div className={styles.itemTitle}>{item.title}</div>
                              </div>

                              <div className={styles.itemCell}>
                                <div className={styles.itemDescription}>
                                  {item.description || "—"}
                                </div>
                              </div>

                              {canManage && (
                                <div className={styles.itemActions}>
                                  <EditButton
                                    variant="icon"
                                    className={styles.itemAction}
                                    onClick={() => onEdit(item.id)}
                                  />
                                  <DeleteButton
                                    variant="icon"
                                    className={cx(styles, "itemAction", "deleteAction")}
                                    onClick={async () => {
                                      await onDelete(item.id);
                                    }}
                                    confirmDialog={{
                                      title: "Xóa danh mục",
                                      message: `Bạn chắc chắn muốn xóa danh mục "${item.title}"?`,
                                    }}
                                  />
                                </div>
                              )}
                            </div>
                          ))
                        ) : (
                          <div className={styles.stateRow}>{emptyDescription}</div>
                        )}
                      </div>

                      {canManage && (
                        <div className={styles.addRow}>
                          <button
                            type="button"
                            className={styles.iconCircleButton}
                            onClick={onCreate}
                            aria-label="Thêm danh mục"
                            title="Thêm danh mục"
                          >
                            <Icon iconName="Add" />
                          </button>
                          <span className={styles.addLabel}>Thêm danh mục</span>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      {totalPages > 1 && (
        <div className={styles.paginationWrap}>
          <PaginationControls
            currentPage={currentPage}
            totalPages={totalPages}
            pageSize={pageSize}
            totalItems={allItemsCount}
            onPageChange={onPageChange}
            onPageSizeChange={onPageSizeChange}
          />
        </div>
      )}
    </div>
  );
};

export default CategoryListMobile;
