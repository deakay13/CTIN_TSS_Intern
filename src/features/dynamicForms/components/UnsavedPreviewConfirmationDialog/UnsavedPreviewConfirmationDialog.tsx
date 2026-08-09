 import * as React from "react";
import { ConfirmDialog } from "@core/ui/fields";

export interface IUnsavedPreviewConfirmationDialogProps {
  hidden: boolean;
  isSaving?: boolean;
  onCancel(): void;
  onConfirm(): void;
}

export const UnsavedPreviewConfirmationDialog: React.FC<IUnsavedPreviewConfirmationDialogProps> = ({
  hidden,
  isSaving,
  onCancel,
  onConfirm,
}) => (
  <ConfirmDialog
    open={!hidden}
    title="Có thay đổi chưa lưu"
    subText="Bạn cần lưu bản nháp trước khi xem trước. Bạn có muốn lưu các thay đổi hiện tại không?"
    confirmLabel={isSaving ? "Đang lưu..." : "Lưu và xem trước"}
    cancelLabel="Ở lại thiết kế"
    confirmDisabled={isSaving}
    cancelDisabled={isSaving}
    onConfirm={onConfirm}
    onCancel={onCancel}
  />
);

