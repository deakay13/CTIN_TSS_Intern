import * as React from "react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";
import { Icon } from "@fluentui/react/lib/Icon";
import { useProjectFormVM } from "../../viewmodels/useProjectFormVM";
import {
  CustomTextField,
  DropdownField,
  DateField,
  MultiSelectDropdown,
  SearchableDropdown,
  formControlStyles,
  InlineAlert,
  BackButton,
} from "@core/ui";
import { BU_CODES } from "../../config/constants";
import styles from "./ProjectForm.module.scss";

// ── FormSkeleton — shimmer loading placeholder ────────────────────────────────
const FieldSkeleton: React.FC<{ textarea?: boolean }> = ({ textarea }) => (
  <div className={styles.fieldSkeleton}>
    <div className={styles.skeletonLabel} />
    <div className={textarea ? styles.skeletonTextarea : styles.skeletonInput} />
  </div>
);

const FormSkeleton: React.FC = () => (
  <div className={styles.skeletonWrap}>
    {[2, 4, 2].map((count, si) => (
      <div key={si} className={styles.skeletonSection}>
        <div className={styles.skeletonSectionTitle} />
        <div className={styles.formGrid}>
          {Array.from({ length: count }).map((_, fi) => (
            <FieldSkeleton key={fi} textarea={si === 2 && fi === 0} />
          ))}
        </div>
      </div>
    ))}
  </div>
);

interface IProjectFormProps {
  context: WebPartContext;
  projectId?: number;
  /** Nếu false (EditPage không có quyền) → hiện warning + readOnly form */
  canEdit?: boolean;
  onSaved: () => void;
  onCancel: () => void;
}

const ProjectForm: React.FC<IProjectFormProps> = ({
  context,
  projectId,
  canEdit = true,
  onSaved,
  onCancel,
}) => {
  const vm = useProjectFormVM(context, projectId);
  const {
    form, setField,
    loading, saving, error, errors,
    isSyncedFromPMS,
    milestoneOptions, progressOptions, statusOptions, technologyOptions, buOptions, personOptions, memberOptions, amOptions,
    handleSubmit,
  } = vm;

  const isEdit = !!projectId;

  const milestoneOpts = milestoneOptions.map(o => ({ value: String(o.id), label: o.title }));
  const progressOpts = progressOptions.map(o => ({ value: String(o.id), label: o.title }));
  const statusOpts = statusOptions.map(o => ({ value: String(o.id), label: o.title }));
  const techOpts = technologyOptions.map(o => ({ value: String(o.id), label: o.title }));
  const personOpts = personOptions.map(p => ({ value: p.email, label: p.title, subtitle: p.email }));
  const memberOpts = memberOptions.map(p => ({ value: p.email, label: p.title, subtitle: p.email }));
  const amOpts = amOptions.map(p => ({ value: p.email, label: p.title, subtitle: p.email }));
  const buOpts = buOptions.length > 0
    ? buOptions.map(b => ({ value: b.code, label: `${b.code} — ${b.name}` }))
    : BU_CODES.map(b => ({ value: b, label: b }));

  const handleSave = async () => {
    if (!canEdit) return;
    const result = await handleSubmit();
    if (result) onSaved();
  };

  const isFormReadOnly = !canEdit;

  return (
    <div className={styles.formPageWrap}>
      {/* ── Header ── */}
      <div className={styles.headerContainer}>
        <div className={styles.headerLeft}>
          <BackButton label="Quay lại" onClick={onCancel} />
          <h2>{isEdit ? "Chỉnh sửa dự án" : "Thêm mới dự án"}</h2>
        </div>
      </div>

      {!canEdit && (
        <InlineAlert
          type="warning"
          message="Bạn không có quyền chỉnh sửa dự án này."
        />
      )}
      {isSyncedFromPMS && (
        <InlineAlert
          type="warning"
          message="Dự án này đang được theo dõi từ APC. Bạn không thể thay đổi BU, khách hàng và AM."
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
              <Icon iconName="Info" />
              Thông tin cơ bản
            </h3>
            <div className={styles.formGrid}>
              {/* Mã nội bộ — readonly, full width */}
              <div className={`${styles.readonlyField} ${styles.fullWidth}`}>
                <span className={styles.readonlyLabel}>Mã nội bộ</span>
                <div className={styles.readonlyValue}>
                 {isEdit ? (form.internalCode || "—") : "Tự động sinh"}
                </div>
              </div>

              {/* Giai đoạn + Trạng thái: 2 cột cạnh nhau */}
              <div className={styles.twoColRow}>
                <DropdownField
                  label="Giai đoạn"
                  required
                  options={[{ value: "", label: "— Chọn giai đoạn —" }, ...milestoneOpts]}
                  value={form.milestoneId ? String(form.milestoneId) : ""}
                  onChange={(v) => setField("milestoneId", v ? Number(v) : undefined)}
                  disabled={isFormReadOnly}
                  error={errors.milestoneId}
                />
                <DropdownField
                  label="Trạng thái"
                  required
                  options={[{ value: "", label: "— Chọn trạng thái —" }, ...statusOpts]}
                  value={form.statusId ? String(form.statusId) : ""}
                  onChange={(v) => setField("statusId", v ? Number(v) : undefined)}
                  disabled={isFormReadOnly}
                  error={errors.statusId}
                />
              </div>

              {/* Tên dự án — full width */}
              <div className={styles.fullWidth}>
                <CustomTextField
                  label="Tên dự án"
                  required
                  value={form.title}
                  onChange={(v) => setField("title", v)}
                  placeholder="Nhập tên dự án..."
                  readOnly={isFormReadOnly}
                  error={errors.title}
                />
              </div>

              {/* Khách hàng + BU: 2 cột */}
              <CustomTextField
                label="Khách hàng"
                required
                value={form.customer}
                onChange={(v) => setField("customer", v)}
                placeholder="Tên khách hàng / chủ đầu tư"
                readOnly={isFormReadOnly || isSyncedFromPMS}
                error={errors.customer}
              />
              <DropdownField
                label="Business Unit (BU)"
                required
                options={[{ value: "", label: "— Chọn BU —" }, ...buOpts]}
                value={form.businessUnitCode}
                onChange={(v) => setField("businessUnitCode", v)}
                disabled={isFormReadOnly || isSyncedFromPMS}
                error={errors.businessUnitCode}
              />

              {/* AM — full width */}
              <div className={styles.fullWidth}>
                <SearchableDropdown
                  label="AM (Account Manager)"
                  required
                  options={amOpts}
                  value={form.am || null}
                  onChange={(v) => setField("am", v || "")}
                  placeholder="Chọn AM (Lọc theo BU)..."
                  disabled={isFormReadOnly || isSyncedFromPMS || !form.businessUnitCode}
                  error={errors.am}
                />
              </div>

              {/* Phụ trách — full width */}
              <div className={styles.fullWidth}>
                <SearchableDropdown
                  label="Người phụ trách chính"
                  required
                  options={personOpts}
                  value={form.leaderEmail || null}
                  onChange={(v) => setField("leaderEmail", v || "")}
                  placeholder="Chọn người phụ trách..."
                  disabled={isFormReadOnly}
                  error={errors.leaderEmail}
                />
              </div>

              {/* Thành viên — full width */}
              <div className={styles.fullWidth}>
                <MultiSelectDropdown
                  label="Thành viên tham gia"
                  multiple
                  options={memberOpts}
                  value={form.memberEmails}
                  onChange={(vals) => {
                    const arr = Array.isArray(vals) ? vals : vals ? [vals] : [];
                    setField("memberEmails", arr.map(String));
                  }}
                  disabled={isFormReadOnly}
                />
              </div>

              {/* Công nghệ — full width */}
              <div className={styles.fullWidth}>
                <MultiSelectDropdown
                  label="Công nghệ"
                  required
                  multiple
                  options={techOpts}
                  value={form.technologyIds.map(String)}
                  onChange={(vals) => {
                    const arr = Array.isArray(vals) ? vals : vals ? [vals] : [];
                    setField("technologyIds", arr.map(Number));
                  }}
                  disabled={isFormReadOnly}
                  error={errors.technologyIds}
                />
              </div>

              {/* Bắt đầu + Tiến độ: 2 cột */}
              <DateField
                label="Ngày bắt đầu"
                value={form.startDate}
                onChange={(v) => setField("startDate", v ?? "")}
                disabled={isFormReadOnly}
                error={errors.startDate}
              />
              <DropdownField
                label="Tiến độ"
                required
                options={[{ value: "", label: "— Chọn tiến độ —" }, ...progressOpts]}
                value={form.progressId ? String(form.progressId) : ""}
                onChange={(v) => setField("progressId", v ? Number(v) : undefined)}
                disabled={isFormReadOnly}
                error={errors.progressId}
              />

              {/* Mô tả — full width */}
              <div className={styles.fullWidth}>
                <CustomTextField
                  label="Mô tả"
                  multiline
                  rows={4}
                  value={form.description}
                  onChange={(v) => setField("description", v)}
                  placeholder="Mô tả chi tiết dự án..."
                  readOnly={isFormReadOnly}
                />
              </div>
            </div>
          </div>

        {/* ── Footer actions ── */}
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
              {saving ? "Đang lưu..." : isEdit ? "Cập nhật" : "Tạo dự án"}
            </button>
          )}
        </div>
      </div>
      )}
    </div>
  );
};

export default ProjectForm;
