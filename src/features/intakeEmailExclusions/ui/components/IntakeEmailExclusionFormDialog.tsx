import * as React from "react";
import { Toggle } from "@fluentui/react";

import {
  CustomTextField,
  DropdownField,
  InlineAlert,
  Modal,
  ModalPrimaryButton,
  ModalSecondaryButton,
} from "@core/ui";

import type {
  IIntakeEmailExclusionDraft,
  IIntakeEmailExclusionRule,
  IntakeEmailExclusionMatchType,
} from "../../domain/models/IntakeEmailExclusion";
import {
  getIntakeEmailExclusionRedundancyWarning,
  normalizeIntakeEmailExclusionDraft,
} from "../../domain/policies/IntakeEmailExclusionPolicy";

export interface IIntakeEmailExclusionFormDialogProps {
  readonly isOpen: boolean;
  readonly item?: IIntakeEmailExclusionRule;
  readonly rules: readonly IIntakeEmailExclusionRule[];
  readonly isSaving: boolean;
  readonly errorMessage?: string;
  readonly onDismiss: () => void;
  readonly onSave: (draft: IIntakeEmailExclusionDraft) => Promise<boolean>;
}

export const IntakeEmailExclusionFormDialog: React.FC<
  IIntakeEmailExclusionFormDialogProps
> = ({ isOpen, item, rules, isSaving, errorMessage, onDismiss, onSave }) => {
  const [matchType, setMatchType] = React.useState<IntakeEmailExclusionMatchType>(
    item?.matchType || "Email",
  );
  const [value, setValue] = React.useState(item?.value || "");
  const [note, setNote] = React.useState(item?.note || "");
  const [isActive, setIsActive] = React.useState(item?.isActive !== false);
  const [validationError, setValidationError] = React.useState<string>();

  React.useEffect(() => {
    if (!isOpen) return;
    setMatchType(item?.matchType || "Email");
    setValue(item?.value || "");
    setNote(item?.note || "");
    setIsActive(item?.isActive !== false);
    setValidationError(undefined);
  }, [isOpen, item]);

  const draft: IIntakeEmailExclusionDraft = {
    matchType,
    value,
    note,
    isActive,
  };
  const warning = getIntakeEmailExclusionRedundancyWarning(
    draft,
    rules.filter((rule) => rule.id !== item?.id),
  );

  const submit = async (): Promise<void> => {
    try {
      normalizeIntakeEmailExclusionDraft(draft);
      setValidationError(undefined);
    } catch (error) {
      setValidationError(error instanceof Error ? error.message : String(error));
      return;
    }
    await onSave(draft);
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={isSaving ? () => undefined : onDismiss}
      title={item ? "Chỉnh sửa quy tắc" : "Thêm quy tắc không tiếp nhận"}
      headerIcon={item ? "Edit" : "Blocked2"}
      size="medium"
      closeOnEscape={!isSaving}
      closeOnOverlayClick={!isSaving}
      showCloseButton={!isSaving}
      footer={(
        <>
          <ModalSecondaryButton disabled={isSaving} onClick={onDismiss}>
            Hủy bỏ
          </ModalSecondaryButton>
          <ModalPrimaryButton loading={isSaving} onClick={() => void submit()}>
            {isSaving ? "Đang lưu..." : "Lưu quy tắc"}
          </ModalPrimaryButton>
        </>
      )}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <p style={{ margin: 0, color: "#475569", fontSize: 13, lineHeight: 1.5 }}>
        Email hoặc tên miền khớp quy tắc sẽ được đưa vào nhóm kiểm tra riêng trong luồng Intake.
      </p>
      {(validationError || errorMessage) && (
        <InlineAlert type="error" message={validationError || errorMessage} />
      )}
      {warning && (
        <InlineAlert type="warning" message={warning} />
      )}
      <DropdownField
        label="Loại đối chiếu"
        required
        value={matchType}
        options={[
          { value: "Email", label: "Email chính xác" },
          { value: "Domain", label: "Tên miền" },
        ]}
        disabled={isSaving}
        onChange={(next) => setMatchType(next as IntakeEmailExclusionMatchType)}
      />
      <CustomTextField
        label={matchType === "Email" ? "Email" : "Tên miền"}
        required
        value={value}
        disabled={isSaving}
        placeholder={matchType === "Email" ? "user@example.com" : "example.com"}
        error={validationError}
        onChange={setValue}
      />
      <CustomTextField
        label="Ghi chú"
        multiline
        rows={4}
        value={note}
        disabled={isSaving}
        placeholder="Mô tả lý do áp dụng quy tắc (không bắt buộc)"
        onChange={setNote}
      />
      <div style={{ padding: "12px 14px", border: "1px solid #e2e8f0", borderRadius: 8, background: "#f8fafc" }}>
        <Toggle
          label="Trạng thái quy tắc"
          checked={isActive}
          onText="Đang hoạt động"
          offText="Đã ngừng"
          disabled={isSaving}
          onChange={(_, checked) => setIsActive(checked === true)}
          styles={{ root: { marginBottom: 0 }, label: { fontWeight: 600, color: "#334155" } }}
        />
      </div>
      </div>
    </Modal>
  );
};
