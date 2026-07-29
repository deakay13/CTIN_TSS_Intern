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
      title: "Confirm publish",
    }}
    modalProps={{ isBlocking: true }}
  >
    <div className={styles.dialogContent}>
      <p>{message || (
        <>
          Publishing {templateLabel} affects new Tickets. Historical responses
          remain pinned to their original template version.
        </>
      )}</p>
    </div>
    <DialogFooter>
      <PrimaryButton text="Publish" onClick={onPublish} disabled={isPublishing} />
      <DefaultButton text="Cancel" onClick={onCancel} disabled={isPublishing} />
    </DialogFooter>
  </Dialog>
);
