import * as React from "react";
import { ConfirmDialog } from "@core/ui/fields";

export interface IPublishConfirmationDialogProps {
  hidden: boolean;
  templateLabel: string;
  message?: string;
  isPublishing?: boolean;
  onCancel(): void;
  onPublish(): void;
}

export const PublishConfirmationDialog: React.FC<IPublishConfirmationDialogProps> = ({
  hidden,
  templateLabel,
  message,
  isPublishing,
  onCancel,
  onPublish,
}) => (
  <ConfirmDialog
    open={!hidden}
    title="Xác nhận phát hành"
    subText={message || `Phát hành ${templateLabel} sẽ áp dụng cho các yêu cầu mới. Các phản hồi lịch sử vẫn được giữ theo đúng phiên bản biểu mẫu ban đầu.`}
    confirmLabel="Phát hành"
    cancelLabel="Hủy"
    confirmDisabled={isPublishing}
    cancelDisabled={isPublishing}
    onConfirm={onPublish}
    onCancel={onCancel}
  />
);
