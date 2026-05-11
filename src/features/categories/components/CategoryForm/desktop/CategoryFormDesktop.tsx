import * as React from "react";
import {
  CustomTextField,
  DropdownField,
  InlineAlert,
  formControlStyles,
} from "@core/ui";
import { BackButton } from "@core/ui/buttons";
import { CATEGORY_GROUPS } from "../../../config/constants";
import type { ICategoryFormViewProps } from "../CategoryForm.types";
import styles from "./CategoryFormDesktop.module.scss";

const groupOptions = CATEGORY_GROUPS.map((group) => ({
  value: group.key,
  label: group.label,
}));

export const CategoryFormDesktop: React.FC<ICategoryFormViewProps> = ({
  pageTitle,
  form,
  saving,
  error,
  errors,
  onUpdate,
  onCancel,
  onSubmit,
  isEditing,
}) => {
  return (
    <div className={styles.desktopShell}>
      <div className={styles.headerRow}>
        <BackButton label="Quay lại" onClick={onCancel} />

        <div className={styles.headerText}>
          <span className={styles.eyebrow}>
            {isEditing ? "Chỉnh sửa" : "Tạo mới"}
          </span>
          <h2>{pageTitle}</h2>
        </div>
      </div>

      <div className={styles.formCard}>
        <InlineAlert type="error" message={error} />

        <DropdownField
          label="Nhóm"
          options={groupOptions}
          value={form.group}
          onChange={(value) => onUpdate({ group: value })}
          required
          disabled={saving || isEditing}
          error={errors?.group}
        />

        <CustomTextField
          label="Tiêu đề"
          value={form.title}
          onChange={(value) => onUpdate({ title: value })}
          placeholder="Nhập tiêu đề danh mục..."
          disabled={saving}
          required
          error={errors?.title}
        />

        <CustomTextField
          label="Miêu tả"
          value={form.description}
          onChange={(value) => onUpdate({ description: value })}
          placeholder="Nhập mô tả danh mục..."
          multiline
          rows={4}
          disabled={saving}
          required
          error={errors?.description}
        />

        <div style={{ display: "flex", gap: 18, flexWrap: "wrap" }}>
          <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontWeight: 600 }}>
            <input
              type="checkbox"
              checked={form.isStart}
              onChange={(event) => onUpdate({ isStart: event.target.checked })}
              disabled={saving}
            />
            IsStart
          </label>
          <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontWeight: 600 }}>
            <input
              type="checkbox"
              checked={form.isFinish}
              onChange={(event) => onUpdate({ isFinish: event.target.checked })}
              disabled={saving}
            />
            IsFinish
          </label>
        </div>

        <div className={styles.actionRow}>
          <button
            type="button"
            className={[formControlStyles.buttonSecondary, styles.secondaryButton].join(
              " ",
            )}
            onClick={onCancel}
            disabled={saving}
          >
            Hủy bỏ
          </button>
          <button
            type="button"
            className={[formControlStyles.buttonPrimary, styles.primaryButton].join(
              " ",
            )}
            onClick={() => {
              void onSubmit();
            }}
            disabled={saving}
          >
            {saving ? "Đang lưu..." : "Lưu"}
          </button>
        </div>
      </div>
    </div>
  );
};

export default CategoryFormDesktop;
