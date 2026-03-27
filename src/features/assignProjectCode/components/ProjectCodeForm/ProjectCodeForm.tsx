import * as React from "react";
import { CustomTextField, DropdownField, InlineAlert } from "@core/ui";
import { budgetToWords } from "@core/helper";
import formControlStyles from "@core/ui/styles/FormControls.module.scss";
import type { IProjectCodeFormState } from "../../viewmodels/form/useProjectCodeFormVM";
import styles from "./ProjectCodeForm.module.scss";
import {
  BU_OPTIONS,
  TYPE_OF_BUSINESS_OPTIONS,
  INVESTOR_OPTIONS,
  PROCUREMENT_METHOD_OPTIONS,
  OTHER_CUSTOMER_VALUE,
} from "../../config/constants";
import { AttachmentSection } from "../AttachmentSection";
import type { UseAttachmentsReturn } from "../../viewmodels/form/useAttachments";
import { isFieldLocked } from "../../utils/access";

interface ProjectCodeFormProps {
  form: IProjectCodeFormState;
  onChange?: (changes: Partial<IProjectCodeFormState>) => void;
  onSubmit?: () => void;
  onSaveDraft?: () => void;
  onCancel: () => void;
  saving?: boolean;
  savingDraft?: boolean;
  error?: string | null;
  readOnly?: boolean;
  buLocked?: boolean;
  existingStatus?: string;
  attachmentHook?: UseAttachmentsReturn;
  projectDetailId?: number;
  amOptions?: { value: string; label: string }[];
  showAmPicker?: boolean;
  submitLabel?: string;
  amDisplayName?: string;
}

export const ProjectCodeForm: React.FC<ProjectCodeFormProps> = ({
  form,
  onChange,
  onSubmit,
  onSaveDraft,
  onCancel,
  saving,
  savingDraft,
  error,
  readOnly = false,
  buLocked = false,
  existingStatus,
  attachmentHook,
  projectDetailId,
  amOptions,
  showAmPicker,
  amDisplayName,
  submitLabel,
}) => {
  const handleChange = (changes: Partial<IProjectCodeFormState>) => {
    if (readOnly || !onChange) return;
    // Filter out locked fields
    const filtered = Object.fromEntries(
      Object.entries(changes).filter(
        ([key]) => !isFieldLocked(key as keyof IProjectCodeFormState, existingStatus),
      ),
    );
    if (Object.keys(filtered).length > 0)
      onChange(filtered as Partial<IProjectCodeFormState>);
  };

  return (
    <div className={styles.formContainer}>
      <InlineAlert type="error" message={error} />

      <div className={styles.formSection}>
        <div className={styles.formGrid}>
          <DropdownField
            label="Loại hình kinh doanh"
            required
            value={form.typeOfBusiness}
            options={TYPE_OF_BUSINESS_OPTIONS}
            onChange={(val) => handleChange({ typeOfBusiness: val })}
            placeholder="-- Chọn loại hình --"
            disabled={readOnly || isFieldLocked("typeOfBusiness", existingStatus)}
          />
          <DropdownField
            label="BU"
            required
            value={form.bu}
            options={BU_OPTIONS}
            onChange={(val) => handleChange({ bu: val })}
            placeholder="-- Chọn BU --"
            disabled={readOnly || buLocked}
          />
        </div>
      </div>

      <div className={styles.formSection}>
        <div className={styles.formGrid}>
          <CustomTextField
            label="Tên dự án"
            required
            value={form.projectName}
            onChange={(val) => handleChange({ projectName: val })}
            placeholder="Nhập tên dự án"
            readOnly={readOnly}
          />
          <DropdownField
            label="Chủ đầu tư"
            searchable
            fallbackOption={{
              value: OTHER_CUSTOMER_VALUE,
              label: OTHER_CUSTOMER_VALUE,
            }}
            value={form.investor}
            options={INVESTOR_OPTIONS}
            onChange={(val) => handleChange({ investor: val })}
            placeholder="-- Chọn chủ đầu tư --"
            disabled={readOnly || isFieldLocked("investor", existingStatus)}
          />

          {/* OtherCustomer — conditional field when investor === "Khác" */}
          {form.investor === OTHER_CUSTOMER_VALUE && (
            <CustomTextField
              label="Tên chủ đầu tư khác"
              required
              value={form.otherCustomer}
              onChange={(val) => handleChange({ otherCustomer: val })}
              placeholder="Nhập tên chủ đầu tư..."
              readOnly={readOnly}
            />
          )}

          <div>
            <CustomTextField
              label="Ngân sách dự kiến"
              required
              value={
                form.budget
                  ? new Intl.NumberFormat("vi-VN").format(form.budget)
                  : ""
              }
              onChange={(val) => {
                const raw = val.replace(/\D/g, "");
                handleChange({ budget: Number(raw) || 0 });
              }}
              placeholder="Nhập ngân sách"
              readOnly={readOnly}
            />
            {form.budget > 0 && (
              <div
                style={{
                  fontSize: 13,
                  color: "#64748b",
                  fontStyle: "italic",
                  marginTop: 4,
                }}
              >
                Bằng chữ: {budgetToWords(form.budget)}
              </div>
            )}
          </div>
          <DropdownField
            label="Phương thức mua sắm"
            value={form.procurementMethod}
            options={PROCUREMENT_METHOD_OPTIONS}
            onChange={(val) => handleChange({ procurementMethod: val })}
            placeholder="-- Chọn phương thức --"
            disabled={readOnly}
          />
          
          {/* AM Selection Field */}
          {showAmPicker && amOptions ? (
            <DropdownField
              label="AM"
              required
              searchable
              value={form.amEmail || ""}
              options={amOptions}
              onChange={(val) => handleChange({ amEmail: val })}
              placeholder="-- Chọn AM --"
              disabled={readOnly || isFieldLocked("amEmail" as any, existingStatus)}
            />
          ) : !showAmPicker && amDisplayName ? (
            <CustomTextField
              label="AM"
              value={amDisplayName}
              readOnly
            />
          ) : null}
        </div>
      </div>

      <CustomTextField
        label="Mô tả"
        multiline
        rows={5}
        value={form.description ?? ""}
        onChange={(val) => handleChange({ description: val })}
        placeholder="Ghi chú thêm (không bắt buộc)"
        readOnly={readOnly}
      />

      {/* ── Attachments ── */}
      {attachmentHook && (
        <AttachmentSection
          attachments={attachmentHook}
          itemId={projectDetailId}
          readOnly={readOnly}
        />
      )}

      <div className={styles.footerActions}>
        <button
          className={formControlStyles.buttonGhost}
          onClick={onCancel}
          type="button"
          disabled={saving || savingDraft}
        >
          {readOnly ? "Đóng" : "Hủy"}
        </button>
        {!readOnly && onSaveDraft && (
          <button
            className={formControlStyles.buttonSecondary}
            onClick={onSaveDraft}
            disabled={saving || savingDraft}
            type="button"
          >
            {savingDraft && <span className={styles.spinner} />}
            {savingDraft ? "Đang lưu..." : "Lưu nháp"}
          </button>
        )}
        {!readOnly && onSubmit && (
          <button
            className={formControlStyles.buttonPrimary}
            onClick={onSubmit}
            disabled={saving || savingDraft}
            type="button"
          >
            {saving && <span className={styles.spinner} />}
            {saving ? "Đang gửi..." : (submitLabel || "Gửi yêu cầu")}
          </button>
        )}
      </div>
    </div>
  );
};

export default ProjectCodeForm;
