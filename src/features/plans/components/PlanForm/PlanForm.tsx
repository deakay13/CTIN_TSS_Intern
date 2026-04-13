import * as React from "react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";
import { Icon } from "@fluentui/react/lib/Icon";
import {
  CustomTextField,
  DropdownField,
  DateField,
  formControlStyles,
  InlineAlert,
  BackButton,
} from "@core/ui";
import { usePlanFormVM } from "../../viewmodels/usePlanFormVM";
import { PLAN_ACTIVITY_TYPES } from "../../config/constants";
import styles from "./PlanForm.module.scss";

// ── FormSkeleton — shimmer loading placeholder ────────────────────────────────
const FieldSkeleton: React.FC<{ textarea?: boolean }> = ({ textarea }) => (
  <div className={styles.fieldSkeleton}>
    <div className={styles.skeletonLabel} />
    <div className={textarea ? styles.skeletonTextarea : styles.skeletonInput} />
  </div>
);

const FormSkeleton: React.FC = () => (
  <div className={styles.skeletonWrap}>
    {[2, 2].map((count, si) => (
      <div key={si} className={styles.skeletonSection}>
        <div className={styles.skeletonSectionTitle} />
        <div className={styles.formGrid}>
          {Array.from({ length: count }).map((_, fi) => (
            <FieldSkeleton key={fi} textarea={si === 0 && fi === 1} />
          ))}
        </div>
      </div>
    ))}
  </div>
);

interface IPlanFormProps {
  context: WebPartContext;
  planId?: number;
  canEdit?: boolean;
  onSaved: () => void;
  onCancel: () => void;
}

const PlanForm: React.FC<IPlanFormProps> = ({
  context,
  planId,
  canEdit = true,
  onSaved,
  onCancel,
}) => {
  const {
    form, setField,
    loading, saving, error, errors,
    categoryOptions, phaseOptions, statusOptions,
    handleSubmit,
  } = usePlanFormVM(context, planId);

  const isEdit = !!planId;
  const isFormReadOnly = !canEdit;

  const catOpts = categoryOptions.map((c) => ({ value: String(c.id), label: c.title }));
  const phOpts = phaseOptions.map((c) => ({ value: String(c.id), label: c.title }));
  const stOpts = statusOptions.map((c) => ({ value: String(c.id), label: c.title }));
  const activityOpts = PLAN_ACTIVITY_TYPES.map((t) => ({ value: t.value, label: t.label }));

  const handleSave = async (): Promise<void> => {
    if (!canEdit) return;
    const result = await handleSubmit();
    if (result) onSaved();
  };

  return (
    <div className={styles.formPageWrap}>
      {/* ── Header ── */}
      <div className={styles.headerContainer}>
        <div className={styles.headerLeft}>
          <BackButton label="Quay lại" onClick={onCancel} />
          <h2>{isEdit ? "Chỉnh sửa kế hoạch" : "Tạo kế hoạch mới"}</h2>
        </div>
      </div>

      {!canEdit && (
        <InlineAlert
          type="warning"
          message="Bạn không có quyền chỉnh sửa kế hoạch này."
        />
      )}

      <InlineAlert type="error" message={error} />

      {loading ? (
        <FormSkeleton />
      ) : (
        <div className={styles.formContainer}>
          {/* ── Section: Thông tin cơ bản ── */}
          <div className={styles.formSection}>
            <h3>
              <Icon iconName="ClipboardList" />
              Thông tin kế hoạch
            </h3>
            <div className={styles.formGrid}>
              {/* Tiêu đề — full width */}
              <div className={styles.fullWidth}>
                <CustomTextField
                  label="Tiêu đề kế hoạch"
                  required
                  value={form.title}
                  onChange={(v) => setField("title", v)}
                  placeholder="Nhập tiêu đề kế hoạch..."
                  error={errors.title}
                  readOnly={isFormReadOnly}
                />
              </div>

              {/* Loại hoạt động + Kết thúc: 2 cột */}
              <CustomTextField
                label="Loại hoạt động"
                readOnly
                value={form.activityType && PLAN_ACTIVITY_TYPES.find(a => a.value === form.activityType)?.label || form.activityType}
              />
              <DateField
                label="Ngày kết thúc"
                value={form.endDate}
                onChange={(val) => setField("endDate", val || undefined)}
                disabled={isFormReadOnly}
              />

              {/* Nội dung — full width */}
              <div className={styles.fullWidth}>
                <CustomTextField
                  label="Nội dung kế hoạch"
                  multiline
                  rows={4}
                  value={form.content}
                  onChange={(v) => setField("content", v)}
                  placeholder="Mô tả nội dung công việc dự kiến..."
                  readOnly={isFormReadOnly}
                />
              </div>
            </div>
          </div>

          {/* ── Section: Phân loại ── */}
          <div className={styles.formSection}>
            <h3>
              <Icon iconName="Tag" />
              Phân loại
            </h3>
            <div className={styles.formGrid}>
              <div className={styles.twoColRow}>
                <DropdownField
                  label="Giai đoạn"
                  options={[{ value: "", label: "— Chọn —" }, ...phOpts]}
                  value={form.phaseId ? String(form.phaseId) : ""}
                  onChange={(v) => setField("phaseId", v ? Number(v) : undefined)}
                  disabled={isFormReadOnly}
                />
                <DropdownField
                  label="Trạng thái"
                  options={[{ value: "", label: "— Chọn —" }, ...stOpts]}
                  value={form.statusId ? String(form.statusId) : ""}
                  onChange={(v) => setField("statusId", v ? Number(v) : undefined)}
                  disabled={isFormReadOnly}
                />
              </div>

              {/* Danh mục (dùng 1 ô) */}
              <div className={styles.fullWidth}>
                <DropdownField
                  label="Danh mục liên quan"
                  options={[{ value: "", label: "— Chọn —" }, ...catOpts]}
                  value={form.categoryId ? String(form.categoryId) : ""}
                  onChange={(v) => setField("categoryId", v ? Number(v) : undefined)}
                  disabled={isFormReadOnly}
                />
              </div>
            </div>
          </div>

          {/* ── Footer ── */}
          <div className={styles.footerActions}>
            <button
              type="button"
              className={formControlStyles.buttonGhost}
              onClick={onCancel}
              disabled={saving}
            >
              {isFormReadOnly ? "Đóng" : "Huỷ"}
            </button>
            {!isFormReadOnly && (
              <button
                type="button"
                className={formControlStyles.buttonPrimary}
                onClick={handleSave}
                disabled={saving}
              >
                {saving && <span className={styles.spinner} />}
                {saving ? "Đang lưu..." : isEdit ? "Cập nhật" : "Tạo kế hoạch"}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default PlanForm;
