import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import { ConfirmDialog } from "@core/ui/fields";
import { InlineAlert, DropdownField } from "@core/ui";
import { DeleteButton, EditButton } from "@core/ui/buttons";
import { cx } from "@core/helper/cx";
import { CATEGORY_GROUPS } from "../../../config/constants";
import type { ICategoryFormViewProps } from "../CategoryForm.types";
import styles from "./CategoryFormMobile.module.scss";

const groupOptions = CATEGORY_GROUPS.map((group) => ({
  value: group.key,
  label: group.label,
}));

export const CategoryFormMobile: React.FC<ICategoryFormViewProps> = ({
  pageTitle,
  form,
  saving,
  error,
  errors,
  onUpdate,
  onCancel,
  onSubmit,
  isEditing,
  existingItems,
  onEditExisting,
  onDeleteExisting,
}) => {
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [confirmConfig, setConfirmConfig] = React.useState<{
    title: string;
    subText: string;
    action: () => void;
  } | null>(null);

  const actionLabel = saving
    ? "Đang lưu..."
    : isEditing
      ? "Lưu chỉnh sửa"
      : "Lưu tạo mới";
  const actionIcon = saving ? "Sync" : "Save";

  return (
    <div className={styles.mobileShell}>
      <div className={styles.topBar}>
        <button
          type="button"
          className={styles.iconCircleButton}
          onClick={onCancel}
          aria-label="Quay lại"
          title="Quay lại"
        >
          <Icon iconName="ChevronLeft" />
        </button>

        <div className={styles.titleBlock}>
          <span className={styles.pageMode}>
            {isEditing ? "Chỉnh sửa" : "Tạo mới"}
          </span>
          <h2>{pageTitle}</h2>
        </div>
      </div>

      <InlineAlert type="error" message={error} />

      <div className={styles.sectionStack}>
        {CATEGORY_GROUPS.map((group) => {
          const isExpanded = group.key === form.group;

          return (
            <section
              key={group.key}
              className={cx(styles, "groupSection", isExpanded && "groupSectionActive")}
            >
              <button
                type="button"
                className={styles.groupHeader}
                onClick={() => {
                  if (form.group !== group.key) {
                    if (isEditing) {
                      setConfirmConfig({
                        title: "Thay đổi chưa được lưu",
                        subText: "Bạn đang chỉnh sửa. Bạn có muốn hủy bỏ những thay đổi này để chuyển sang nhóm danh mục khác không?",
                        action: () => onCancel(),
                      });
                      setConfirmOpen(true);
                    } else if (form.title?.trim() || form.description?.trim()) {
                      setConfirmConfig({
                        title: "Hủy soạn thảo dở",
                        subText: "Bạn đang tạo mới và có dữ liệu chưa lưu. Bạn có muốn xóa dữ liệu này và chuyển sang nhóm khác không?",
                        action: () => onUpdate({ group: group.key, title: "", description: "" }),
                      });
                      setConfirmOpen(true);
                    } else {
                      onUpdate({ group: group.key });
                    }
                  }
                }}
              >
                <span>{group.label}</span>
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
                    <div className={styles.tableHead}>
                      <span>Tiêu đề</span>
                      <span>Miêu tả</span>
                      <span className={styles.actionHead}>Tác vụ</span>
                    </div>

                    {existingItems.length > 0 ? (
                      existingItems.map((item) => (
                        <div key={item.id} className={styles.itemRow}>
                          <div className={styles.itemCell}>
                            <div className={styles.itemTitle}>{item.title}</div>
                          </div>

                          <div className={styles.itemCell}>
                            <div className={styles.itemDescription}>
                              {item.description || "—"}
                            </div>
                          </div>

                          <div className={styles.itemActions}>
                            <EditButton
                              variant="icon"
                              className={styles.itemAction}
                              onClick={() => onEditExisting(item.id)}
                            />
                            <DeleteButton
                              variant="icon"
                              className={cx(styles, "itemAction", "deleteAction")}
                              onClick={async () => {
                                await onDeleteExisting(item.id);
                              }}
                              confirmDialog={{
                                title: "Xóa danh mục",
                                message: `Bạn chắc chắn muốn xóa danh mục "${item.title}"?`,
                              }}
                            />
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className={styles.emptyState}>
                        Nhóm này chưa có danh mục nào.
                      </div>
                    )}

                    <div className={styles.editorStack}>
                      <div style={{ display: 'flex', flexDirection: 'column', width: '100%', gap: '6px' }}>
                        {isEditing && (
                          <div>
                            <DropdownField
                              label="Thuộc nhóm"
                              options={groupOptions}
                              value={form.group}
                              onChange={(value) => onUpdate({ group: value })}
                              disabled={saving}
                              error={errors?.group}
                            />
                          </div>
                        )}
                        <div>
                          <input
                            id="category-mobile-title"
                            className={styles.inlineInput}
                            value={form.title}
                            onChange={(event) => onUpdate({ title: event.target.value })}
                            placeholder="Tiêu đề"
                            aria-label="Tiêu đề danh mục"
                            disabled={saving}
                          />
                          {errors?.title && <span style={{ color: "#a4262c", fontSize: "12px", display: "block", marginTop: "2px" }}>{errors.title}</span>}
                        </div>

                        <div>
                          <input
                            id="category-mobile-description"
                            className={styles.inlineInput}
                            value={form.description}
                            onChange={(event) =>
                              onUpdate({ description: event.target.value })
                            }
                            placeholder="Miêu tả"
                            aria-label="Miêu tả danh mục"
                            disabled={saving}
                          />
                          {errors?.description && <span style={{ color: "#a4262c", fontSize: "12px", display: "block", marginTop: "2px" }}>{errors.description}</span>}
                        </div>
                      </div>

                      <div className={styles.editorActions}>
                        <button
                          type="button"
                          className={cx(
                            styles,
                            "saveButton",
                            saving && "saveButtonSpinning",
                          )}
                          onClick={() => {
                            void onSubmit();
                          }}
                          disabled={saving}
                          aria-label={actionLabel}
                          title={actionLabel}
                        >
                          <Icon iconName={actionIcon} className={styles.saveButtonIcon} />
                          <span>{actionLabel}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </section>
          );
        })}
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title={confirmConfig?.title || ""}
        subText={confirmConfig?.subText || ""}
        confirmLabel="Đồng ý (Hủy thao tác)"
        cancelLabel="Quay lại"
        onConfirm={() => {
          confirmConfig?.action();
          setConfirmOpen(false);
        }}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
};

export default CategoryFormMobile;
