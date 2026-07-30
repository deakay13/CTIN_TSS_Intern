import * as React from "react";
import {
  Dialog,
  DialogFooter,
  DialogType,
  PrimaryButton,
  DefaultButton,
} from "@fluentui/react";
import styles from "../DynamicForms.module.scss";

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
  <Dialog
    hidden={hidden}
    onDismiss={onCancel}
    dialogContentProps={{
      type: DialogType.normal,
      title: "Xác nhận phát hành",
    }}
    modalProps={{ isBlocking: true }}
  >
    <div className={styles.dialogContent}>
      <p>{message || (
        <>
          Phát hành {templateLabel} sẽ áp dụng cho các yêu cầu mới. Các phản hồi lịch sử
          vẫn được giữ theo đúng phiên bản mẫu ban đầu.
        </>
      )}</p>
    </div>
    <DialogFooter>
      <PrimaryButton text="Phát hành" onClick={onPublish} disabled={isPublishing} />
      <DefaultButton text="Hủy" onClick={onCancel} disabled={isPublishing} />
    </DialogFooter>
  </Dialog>
);
