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
    {[4, 3, 4].map((count, si) => (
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

const VI_DIGITS = ["không", "một", "hai", "ba", "bốn", "năm", "sáu", "bảy", "tám", "chín"];

function readThreeDigits(value: number, hasLeadingZero: boolean, forceHundreds: boolean): string {
  const hundreds = Math.floor(value / 100);
  const tens = Math.floor((value % 100) / 10);
  const ones = value % 10;
  const parts: string[] = [];

  if (hundreds > 0 || forceHundreds) {
    parts.push(`${VI_DIGITS[hundreds]} trăm`);
  }

  if (tens > 1) {
    parts.push(`${VI_DIGITS[tens]} mươi`);
  } else if (tens === 1) {
    parts.push("mười");
  } else if ((hundreds > 0 || forceHundreds) && ones > 0) {
    parts.push("lẻ");
  }

  if (ones > 0) {
    if (tens > 1 && ones === 1) {
      parts.push("mốt");
    } else if (tens >= 1 && ones === 5) {
      parts.push("lăm");
    } else {
      parts.push(VI_DIGITS[ones]);
    }
  }

  if (parts.length === 0 && hasLeadingZero) {
    return "";
  }

  return parts.join(" ");
}

function numberToVietnameseWords(value: number): string {
  if (!Number.isFinite(value)) return "";
  if (value === 0) return "không";

  const scales = ["", " nghìn", " triệu", " tỷ", " nghìn tỷ", " triệu tỷ"];
  const chunks: number[] = [];
  let n = Math.trunc(Math.abs(value));

  while (n > 0) {
    chunks.push(n % 1000);
    n = Math.floor(n / 1000);
  }

  const parts: string[] = [];
  for (let i = chunks.length - 1; i >= 0; i--) {
    const chunk = chunks[i];
    if (chunk === 0) continue;
    const text = readThreeDigits(chunk, i !== chunks.length - 1, i < chunks.length - 1);
    if (text) parts.push(`${text}${scales[i]}`);
  }

  return parts.join(" ").replace(/\s+/g, " ").trim();
}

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
  const budgetDisplay = typeof form.budget === "number"
    ? `${form.budget.toLocaleString("en-US")} VND`
    : "";
  const budgetWords = typeof form.budget === "number"
    ? `${numberToVietnameseWords(form.budget)} VND`
    : "chưa có";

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
          {/* ── Section: Thông tin chính ── */}
          <div className={styles.formSection}>
            <h3>
              <Icon iconName="Info" />
              Thông tin chính
            </h3>
            <div className={styles.formGrid}>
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

              <div className={styles.twoColRow}>
                <DropdownField
                  label="BU"
                  required
                  options={[{ value: "", label: "— Chọn BU —" }, ...buOpts]}
                  value={form.businessUnitCode}
                  onChange={(v) => setField("businessUnitCode", v)}
                  disabled={isFormReadOnly || isSyncedFromPMS}
                  error={errors.businessUnitCode}
                />
                <SearchableDropdown
                  label="AM"
                  required
                  options={amOpts}
                  value={form.am || null}
                  onChange={(v) => setField("am", v || "")}
                  placeholder="Chọn AM (lọc theo BU)..."
                  disabled={isFormReadOnly || isSyncedFromPMS || !form.businessUnitCode}
                  error={errors.am}
                />
              </div>
            </div>
          </div>

          {/* ── Section: Khách hàng & đội ngũ ── */}
          <div className={styles.formSection}>
            <h3>
              <Icon iconName="People" />
              Khách hàng & đội ngũ
            </h3>
            <div className={styles.formGrid}>
              <CustomTextField
                label="Khách hàng"
                required
                value={form.customer}
                onChange={(v) => setField("customer", v)}
                placeholder="Tên khách hàng / chủ đầu tư"
                readOnly={isFormReadOnly || isSyncedFromPMS}
                error={errors.customer}
              />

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
            </div>
          </div>

          {/* ── Section: Theo dõi dự án ── */}
          <div className={styles.formSection}>
            <h3>
              <Icon iconName="Calendar" />
              Theo dõi dự án
            </h3>
            <div className={styles.formGrid}>
              <div className={styles.readonlyField}>
                <span className={styles.readonlyLabel}>Mã nội bộ</span>
                <div className={styles.readonlyValue}>
                  {isEdit ? (form.internalCode || "—") : "Tự động sinh"}
                </div>
              </div>

              <DateField
                label="Ngày bắt đầu"
                value={form.startDate}
                onChange={(v) => setField("startDate", v ?? "")}
                disabled={isFormReadOnly}
                error={errors.startDate}
              />

              <div className={styles.threeColRow}>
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
                  label="Kết quả dự án"
                  required
                  options={[{ value: "", label: "— Chọn kết quả dự án —" }, ...statusOpts]}
                  value={form.statusId ? String(form.statusId) : ""}
                  onChange={(v) => setField("statusId", v ? Number(v) : undefined)}
                  disabled={isFormReadOnly}
                  error={errors.statusId}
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
              </div>

              <div className={styles.fullWidth}>
                <div className={styles.budgetFieldWrap}>
                  <CustomTextField
                    label="Ngân sách"
                    value={budgetDisplay}
                    onChange={(v) => {
                      const normalized = v.replace(/[^\d]/g, "");
                      setField("budget", normalized ? Number(normalized) : undefined);
                    }}
                    placeholder="Nhập ngân sách..."
                    readOnly={isFormReadOnly}
                    type="text"
                  />
                  <div className={styles.budgetHint}>
                    {typeof form.budget === "number"
                      ? `Số tiền đang nhập: ${budgetWords}`
                      : "Số tiền đang nhập: chưa có"}
                  </div>
                </div>
              </div>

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
