import * as React from "react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";
import { Icon } from "@fluentui/react/lib/Icon";
import { useProjectFormVM } from "../../viewmodels/useProjectFormVM";
import { useProjectContext } from "../../context/ProjectContext";
import { TSSRole } from "@core/repositories/DepartmentRepository";
import {
  CustomTextField,
  DropdownField,
  DateField,
  MultiSelectDropdown,
  SearchableDropdown,
  formControlStyles,
  InlineAlert,
  BackButton,
  ConfirmDialog,
} from "@core/ui";
import { useUnsavedChangesGuard, useBlocker } from "@core/hooks";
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

interface ICustomerFreeformDropdownProps {
  label: string;
  required?: boolean;
  value: string;
  options: string[];
  placeholder?: string;
  disabled?: boolean;
  error?: string;
  onChange: (value: string) => void;
}

const CustomerFreeformDropdown: React.FC<ICustomerFreeformDropdownProps> = ({
  label,
  required,
  value,
  options,
  placeholder,
  disabled,
  error,
  onChange,
}) => {
  const wrapperRef = React.useRef<HTMLDivElement | null>(null);
  const inputRef = React.useRef<HTMLInputElement | null>(null);
  const [isOpen, setIsOpen] = React.useState(false);

  React.useEffect(() => {
    const handleClickOutside = (event: MouseEvent | TouchEvent) => {
      if (!wrapperRef.current?.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    // iOS Safari doesn't reliably fire mousedown on non-interactive elements
    document.addEventListener("touchstart", handleClickOutside as EventListener, { passive: true });
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("touchstart", handleClickOutside as EventListener);
    };
  }, []);

  const filteredOptions = React.useMemo(() => {
    const search = value.trim().toLowerCase();
    if (!search) return options;

    return options.filter((option) => option.toLowerCase().includes(search));
  }, [options, value]);

  const wrapperClassName = [
    styles.customerCombo,
    disabled ? styles.customerComboDisabled : "",
  ].filter(Boolean).join(" ");
  const controlClassName = [
    styles.customerComboControl,
    isOpen ? styles.customerComboControlOpen : "",
    error ? styles.customerComboControlError : "",
  ].filter(Boolean).join(" ");

  const selectOption = (option: string) => {
    onChange(option);
    setIsOpen(false);
    inputRef.current?.focus();
  };

  return (
    <div className={wrapperClassName} ref={wrapperRef}>
      <label className={styles.customerComboLabel}>
        {label}
        {required && <span style={{ color: "red", marginLeft: 4 }}>*</span>}
      </label>
      <div className={controlClassName}>
        <input
          ref={inputRef}
          className={styles.customerComboInput}
          value={value}
          placeholder={placeholder}
          disabled={disabled}
          onFocus={() => !disabled && setIsOpen(true)}
          onChange={(event) => {
            onChange(event.target.value);
            setIsOpen(true);
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              setIsOpen(false);
            }
          }}
        />
        <button
          type="button"
          className={styles.customerComboButton}
          disabled={disabled}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            if (disabled) return;
            setIsOpen((current) => !current);
            inputRef.current?.focus();
          }}
          aria-label="Mở danh sách khách hàng"
        >
          <Icon iconName="ChevronDown" className={isOpen ? styles.customerComboArrowOpen : ""} />
        </button>
      </div>

      {isOpen && !disabled && (
        <div className={styles.customerComboMenu} role="listbox">
          {filteredOptions.length > 0 ? (
            filteredOptions.map((option) => (
              <button
                key={option}
                type="button"
                role="option"
                aria-selected={option === value}
                className={[
                  styles.customerComboOption,
                  option === value ? styles.customerComboOptionSelected : "",
                ].filter(Boolean).join(" ")}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => selectOption(option)}
                title={option}
              >
                {option}
              </button>
            ))
          ) : (
            <div className={styles.customerComboEmpty}>Không có gợi ý phù hợp</div>
          )}
        </div>
      )}

      {error && <span className={styles.customerComboErrorText}>{error}</span>}
    </div>
  );
};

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
  const ctx = useProjectContext();
  const vm = useProjectFormVM(context, ctx.currentUser?.email || "", projectId);
  const {
    form, setField,
    loading, saving, error, errors,
    isSyncedFromPMS,
    milestoneOptions, statusOptions, technologyOptions, buOptions, customerOptions, personOptions, memberOptions, amOptions,
    handleSubmit,
    requestInternalCodeRegeneration,
    cancelInternalCodeRegeneration,
    originalForm,
    currentUserRole,
    pendingWarning,
    setPendingWarning,
  } = vm;

  const isEdit = !!projectId;
  const isDirty = useUnsavedChangesGuard(form, originalForm, !saving);
  const blocker = useBlocker(isDirty);

  const milestoneOpts = milestoneOptions.map(o => ({ value: String(o.id), label: o.title }));
  const statusOpts = statusOptions.map(o => ({ value: String(o.id), label: o.title }));
  const techOpts = technologyOptions.map(o => ({ value: String(o.id), label: o.title }));
  const personOpts = personOptions.map(p => ({ value: p.email, label: p.title, subtitle: p.email }));
  const memberOpts = memberOptions.map(p => ({ value: p.email, label: p.title, subtitle: p.email }));
  const amOpts = amOptions.map((p) => ({
    value: p.email,
    label: p.title,
    subtitle: p.statusTag ? `${p.email} ${p.statusTag}` : p.email,
  }));
  const buOpts = buOptions.length > 0
    ? buOptions.map(b => ({ value: b.code, label: `${b.code} — ${b.name}` }))
    : BU_CODES.map(b => ({ value: b, label: b }));

  const handleSave = async () => {
    if (!canEdit) return;
    const result = await handleSubmit();
    if (result) onSaved();
  };

  const isFinished = React.useMemo(() => {
    const milestone = milestoneOptions.find(o => o.id === form.milestoneId);
    const status = statusOptions.find(o => o.id === form.statusId);
    return !!(milestone?.isFinish || status?.isFinish);
  }, [form.milestoneId, form.statusId, milestoneOptions, statusOptions]);

  const isFormReadOnly = !canEdit || (isFinished && currentUserRole !== TSSRole.Manager);
  const canEditInternalCode =
    !isEdit ||
    (!isFormReadOnly &&
      (currentUserRole === TSSRole.Manager || currentUserRole === TSSRole.UnitManager));
  const budgetDisplay = typeof form.budget === "number"
    ? form.budget.toLocaleString("en-US")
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
          message="Dự án này đang được theo dõi từ APC. Bạn không thể thay đổi khách hàng."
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
                  disabled={isFormReadOnly}
                  error={errors.businessUnitCode}
                />
                <SearchableDropdown
                  label="AM"
                  required
                  options={amOpts}
                  value={form.am || null}
                  onChange={(v) => setField("am", v || "")}
                  placeholder={!form.businessUnitCode ? "Vui lòng chọn BU trước..." : "Chọn AM (lọc theo BU)..."}
                  disabled={isFormReadOnly || !form.businessUnitCode}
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
              <CustomerFreeformDropdown
                label="Khách hàng"
                required
                value={form.customer}
                options={customerOptions}
                onChange={(value) => setField("customer", value)}
                placeholder="Nhập hoặc chọn khách hàng / chủ đầu tư"
                disabled={isFormReadOnly || isSyncedFromPMS}
                error={errors.customer}
              />

              <SearchableDropdown
                label="Người phụ trách chính"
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
                  disabled={isFormReadOnly || currentUserRole === TSSRole.Employee}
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
            <div className={`${styles.formGrid} ${styles.trackingGrid}`}>
              <div className={`${styles.readonlyField} ${styles.trackingCode}`}>
                {canEditInternalCode ? (
                  <CustomTextField
                    label={isEdit ? "Mã nội bộ" : "Mã nội bộ (không bắt buộc)"}
                    value={form.internalCode}
                    onChange={(value) => setField("internalCode", value)}
                    placeholder={isEdit ? "Nhập mã nội bộ" : "Nhập mã nội bộ (nếu có). Để trống để tự động sinh"}
                    readOnly={isFormReadOnly || form.regenerateInternalCode}
                    error={errors.internalCode}
                    trailingAction={isEdit && canEditInternalCode ? (
                      <button
                        type="button"
                        className={styles.internalCodeAction}
                        onClick={form.regenerateInternalCode
                          ? cancelInternalCodeRegeneration
                          : requestInternalCodeRegeneration}
                        disabled={form.regenerateInternalCode
                          ? isFormReadOnly || saving
                          : !form.businessUnitCode || !form.am || isFormReadOnly || saving}
                      >
                        {form.regenerateInternalCode ? "Hủy" : "Sinh lại tự động"}
                      </button>
                    ) : undefined}
                  />
                ) : (
                  <>
                    <span className={styles.readonlyLabel}>Mã nội bộ</span>
                    <div className={styles.readonlyValue}>
                      {form.internalCode || "—"}
                    </div>
                  </>
                )}
                {isEdit && canEditInternalCode && form.regenerateInternalCode && (
                  <span className={styles.internalCodeRegenerationHint}>
                    Mã mới sẽ được tự động sinh khi cập nhật.
                  </span>
                )}
              </div>

              <div className={styles.trackingStartDate}>
                <DateField
                  label="Ngày bắt đầu"
                  value={form.startDate}
                  onChange={(v) => setField("startDate", v ?? "")}
                  disabled={isFormReadOnly}
                  error={errors.startDate}
                />
              </div>

              <div className={styles.trackingMilestone}>
                <DropdownField
                  label="Giai đoạn"
                  required
                  options={[{ value: "", label: "— Chọn giai đoạn —" }, ...milestoneOpts]}
                  value={form.milestoneId ? String(form.milestoneId) : ""}
                  onChange={(v) => setField("milestoneId", v ? Number(v) : undefined)}
                  disabled={isFormReadOnly}
                  error={errors.milestoneId}
                />
              </div>
              <div className={styles.trackingResult}>
                <DropdownField
                  label="Kết quả dự án"
                  required
                  options={[{ value: "", label: "— Chọn kết quả dự án —" }, ...statusOpts]}
                  value={form.statusId ? String(form.statusId) : ""}
                  onChange={(v) => setField("statusId", v ? Number(v) : undefined)}
                  disabled={isFormReadOnly}
                  error={errors.statusId}
                />
              </div>

              <div className={styles.trackingBudget}>
              <div className={styles.budgetFieldWrap}>
                  <CustomTextField
                    label="Ngân sách (VND)"
                    value={budgetDisplay}
                    onChange={(v) => {
                      const normalized = v.replace(/[^\d]/g, "");
                      setField("budget", normalized ? Number(normalized) : undefined);
                    }}
                    placeholder="Nhập ngân sách..."
                    readOnly={isFormReadOnly}
                    type="text"
                    inputMode="numeric"
                  />
                <div className={styles.budgetHint}>
                  {typeof form.budget === "number"
                    ? `Số tiền đang nhập: ${budgetWords}`
                    : "Số tiền đang nhập: chưa có"}
                </div>
              </div>
              </div>

              <div className={styles.trackingTechnology}>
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
          <ConfirmDialog
            open={blocker.isBlocked}
            title="Bạn có dữ liệu chưa lưu"
            subText="Nếu rời trang bây giờ, toàn bộ thông tin đã nhập sẽ bị mất. Bạn có chắc muốn huỷ?"
            confirmLabel="Rời trang"
            cancelLabel="Tiếp tục chỉnh sửa"
            onConfirm={blocker.confirm}
            onCancel={blocker.cancel}
          />
          <ConfirmDialog
            open={!!pendingWarning}
            title="Cảnh báo: Gỡ người quản lý"
            subText={pendingWarning || ""}
            confirmLabel="Xác nhận gỡ"
            cancelLabel="Tiếp tục chỉnh sửa"
            onConfirm={async () => {
              setPendingWarning(null);
              const result = await handleSubmit(true);
              if (result) onSaved();
            }}
            onCancel={() => setPendingWarning(null)}
          />
        </div>
      </div>
      )}
    </div>
  );
};

export default ProjectForm;
