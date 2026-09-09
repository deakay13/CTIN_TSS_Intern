import * as React from "react";

import ActionButton from "@core/ui/buttons/ActionButton";
import CustomTextField from "@core/ui/fields/CustomTextField";
import DropdownField from "@core/ui/fields/DropdownField";
import Textarea from "@core/ui/fields/Textarea";
import InlineAlert from "@core/ui/InlineAlert/InlineAlert";
import Modal from "@core/ui/Modal/Modal";
import { useToast } from "@core/ui/Toast/useToast";

import type {
  IIntakeEmailReplyContext,
  IIntakeEmailReplyRuntime,
} from "../../contracts/IIntakeEmailReply";
import { useIntakeEmailReplyVM } from "../../viewmodels/useIntakeEmailReplyVM";
import styles from "./IntakeEmailReplyModal.module.scss";

export interface IIntakeEmailReplyModalProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly context?: IIntakeEmailReplyContext;
  readonly runtime: IIntakeEmailReplyRuntime;
  readonly onSent?: () => void;
}

export const IntakeEmailReplyModal: React.FC<IIntakeEmailReplyModalProps> = ({
  isOpen,
  onClose,
  context,
  runtime,
  onSent,
}) => {
  const toast = useToast();

  const handleSent = React.useCallback(() => {
    toast.success("Email phản hồi đã được gửi thành công.", { title: "Thành công" });
    onClose();
    onSent?.();
  }, [onClose, onSent, toast]);

  const handleSendFailed = React.useCallback((message: string) => {
    toast.error(message, { title: "Gửi email thất bại" });
  }, [toast]);

  const handleSendWarning = React.useCallback((message: string) => {
    toast.warning(message, { title: "Cần kiểm tra" });
    onClose();
  }, [onClose, toast]);

  const vm = useIntakeEmailReplyVM({
    isOpen,
    context,
    runtime,
    onSent: handleSent,
    onSendFailed: handleSendFailed,
    onSendWarning: handleSendWarning,
  });

  const templateOptions = React.useMemo(() => vm.choices.map((choice) => ({
    value: choice.key,
    label: `${choice.name} — ${choice.scopeLabel}`,
  })), [vm.choices]);

  const disabled = vm.isLoading || vm.isSending || vm.isSendLocked || vm.choices.length === 0;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Phản hồi email cho khách hàng"
      headerIcon="Mail"
      size="large"
      closeOnOverlayClick={!vm.isSending}
      closeOnEscape={!vm.isSending}
      footer={(
        <div className={styles.footer}>
          <ActionButton
            label="Hủy"
            variant="ghost"
            iconName="Cancel"
            onClick={onClose}
            disabled={vm.isSending}
          />
          <ActionButton
            label="Gửi email"
            variant="full"
            iconName="Send"
            onClick={vm.send}
            disabled={!vm.canSend}
            loading={vm.isSending}
          />
        </div>
      )}
    >
      <div className={styles.form}>
        {vm.isLoading && (
          <InlineAlert
            type="info"
            message="Đang tìm mẫu email phù hợp nhất..."
          />
        )}
        <InlineAlert type="error" message={vm.error} />
        <InlineAlert type="warning" message={vm.warning} />
        <InlineAlert type="success" message={vm.success} />

        <DropdownField
          label="Mẫu email"
          options={templateOptions}
          value={vm.selectedTemplateKey}
          onChange={vm.selectTemplate}
          placeholder={vm.isLoading ? "Đang tải mẫu..." : "Chọn mẫu email"}
          disabled={disabled || templateOptions.length === 0}
          error={vm.fieldErrors.selectedTemplateKey}
          searchable={templateOptions.length > 8}
          searchPlaceholder="Tìm mẫu email..."
          required
        />
        <CustomTextField
          label="Email người nhận"
          type="email"
          value={vm.recipientEmail}
          onChange={vm.setRecipientEmail}
          disabled={disabled}
          error={vm.fieldErrors.recipientEmail}
          required
        />
        <CustomTextField
          label="Tiêu đề email"
          value={vm.subject}
          onChange={vm.setSubject}
          disabled={disabled}
          error={vm.fieldErrors.subject}
          required
        />
        <InlineAlert
          type="info"
          message={vm.requiredCcRecipients
            ? `CC tự động: ${vm.requiredCcRecipients}`
            : undefined}
        />
        <CustomTextField
          label="CC bổ sung"
          value={vm.additionalCcRecipients}
          onChange={vm.setAdditionalCcRecipients}
          placeholder="Nhập địa chỉ email, ngăn cách bằng dấu ; hoặc ,"
          multiline
          rows={2}
          disabled={disabled}
          error={vm.ccError}
        />
        <InlineAlert type="warning" message={vm.ccWarning} />
        <Textarea
          label="Nội dung email"
          type="textarea"
          value={vm.body}
          onChange={vm.setBody}
          rows={8}
          disabled={disabled}
          error={vm.fieldErrors.body}
          required
        />
      </div>
    </Modal>
  );
};
