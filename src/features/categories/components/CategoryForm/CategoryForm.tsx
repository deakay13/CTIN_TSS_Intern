import * as React from "react";
import { useCategoryContext } from "../../context/CategoryContext";
import { CATEGORY_GROUPS } from "../../config/constants";
import {
  CustomTextField,
  DropdownField,
  formControlStyles,
  InlineAlert,
} from "@core/ui";
import { BackButton } from "@core/ui/buttons";
import styles from "./CategoryForm.module.scss";

export interface ICategoryFormState {
  title: string;
  description: string;
  group: string;
}

interface ICategoryFormProps {
  initialValues: ICategoryFormState;
  onSubmit: (values: ICategoryFormState) => Promise<void>;
  onCancel: () => void;
  saving: boolean;
  error: string | null;
  pageTitle: string;
}

const groupOptions = CATEGORY_GROUPS.map((g) => ({ value: g.key, label: g.label }));

export const CategoryForm: React.FC<ICategoryFormProps> = ({
  initialValues,
  onSubmit,
  onCancel,
  saving,
  error,
  pageTitle,
}) => {
  const [form, setForm] = React.useState<ICategoryFormState>(initialValues);
  const [formError, setFormError] = React.useState<string | null>(null);

  const update = (changes: Partial<ICategoryFormState>) => {
    setFormError(null);
    setForm((prev) => ({ ...prev, ...changes }));
  };

  const handleSubmit = async () => {
    if (!form.title.trim()) { setFormError("Tiêu đề là bắt buộc."); return; }
    if (!form.description.trim()) { setFormError("Miêu tả là bắt buộc."); return; }
    if (!form.group) { setFormError("Vui lòng chọn nhóm."); return; }
    await onSubmit(form);
  };

  const displayError = formError || error;

  return (
    <div className={styles.formPageWrap}>
      <div className={styles.headerContainer}>
        <BackButton label="Quay lại" onClick={onCancel} />
        <h2>{pageTitle}</h2>
      </div>

      <div className={styles.formBody}>
        <InlineAlert type="error" message={displayError} />

        <div className={styles.fieldGroup}>
          <label className={styles.label}>
            Nhóm <span className={styles.required}>*</span>
          </label>
          <DropdownField
            label=""
            options={groupOptions}
            value={form.group}
            onChange={(val) => update({ group: val })}
            required
            disabled={saving}
          />
        </div>

        <div className={styles.fieldGroup}>
          <label className={styles.label}>
            Tiêu đề <span className={styles.required}>*</span>
          </label>
          <CustomTextField
            label=""
            value={form.title}
            onChange={(val) => update({ title: val })}
            placeholder="Nhập tiêu đề danh mục..."
            disabled={saving}
          />
        </div>

        <div className={styles.fieldGroup}>
          <label className={styles.label}>
            Miêu tả <span className={styles.required}>*</span>
          </label>
          <CustomTextField
            label=""
            value={form.description}
            onChange={(val) => update({ description: val })}
            placeholder="Nhập mô tả danh mục..."
            multiline
            rows={4}
            disabled={saving}
          />
        </div>

        <div className={styles.formActions}>
          <button
            type="button"
            className={formControlStyles.buttonSecondary}
            onClick={onCancel}
            disabled={saving}
          >
            Hủy bỏ
          </button>
          <button
            type="button"
            className={formControlStyles.buttonPrimary}
            onClick={handleSubmit}
            disabled={saving}
          >
            {saving ? "Đang lưu..." : "Lưu"}
          </button>
        </div>
      </div>
    </div>
  );
};

export default CategoryForm;
