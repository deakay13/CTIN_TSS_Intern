import * as React from "react";
import {
  DefaultButton,
  Dialog,
  DialogFooter,
  DialogType,
  MessageBar,
  MessageBarType,
  PrimaryButton,
  TextField,
} from "@fluentui/react";

const DEFAULT_REASON = "Người gửi thuộc danh sách không tiếp nhận";

export interface IIntakeBulkRejectDialogProps {
  readonly isOpen: boolean;
  readonly selectedCount: number;
  readonly isSubmitting: boolean;
  readonly errorMessage?: string;
  readonly onDismiss: () => void;
  readonly onConfirm: (reason: string) => Promise<void>;
}

export const IntakeBulkRejectDialog: React.FC<IIntakeBulkRejectDialogProps> = ({
  isOpen,
  selectedCount,
  isSubmitting,
  errorMessage,
  onDismiss,
  onConfirm,
}) => {
  const [reason, setReason] = React.useState(DEFAULT_REASON);
  const [validationError, setValidationError] = React.useState<string>();

  React.useEffect(() => {
    if (isOpen) {
      setReason(DEFAULT_REASON);
      setValidationError(undefined);
    }
  }, [isOpen]);

  const submit = (): void => {
    if (!reason.trim()) {
      setValidationError("Vui lòng nhập lý do từ chối.");
      return;
    }
    setValidationError(undefined);
    void onConfirm(reason.trim());
  };

  return (
    <Dialog
      hidden={!isOpen}
      onDismiss={isSubmitting ? undefined : onDismiss}
      dialogContentProps={{
        type: DialogType.normal,
        title: `Từ chối ${selectedCount} yêu cầu đã chọn`,
        subText: "Hệ thống sẽ kiểm tra lại trạng thái yêu cầu và quy tắc đang hoạt động trước khi ghi.",
      }}
      modalProps={{ isBlocking: isSubmitting }}
    >
      {(validationError || errorMessage) && (
        <MessageBar messageBarType={MessageBarType.error} role="alert">
          {validationError || errorMessage}
        </MessageBar>
      )}
      <TextField
        label="Lý do từ chối"
        required
        multiline
        rows={4}
        value={reason}
        disabled={isSubmitting}
        onChange={(_, value) => setReason(value || "")}
      />
      <DialogFooter>
        <PrimaryButton
          text={isSubmitting ? "Đang xử lý..." : "Từ chối đã chọn"}
          disabled={isSubmitting}
          onClick={submit}
        />
        <DefaultButton text="Hủy bỏ" disabled={isSubmitting} onClick={onDismiss} />
      </DialogFooter>
    </Dialog>
  );
};
