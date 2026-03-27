import * as React from 'react';
import { Dialog, DialogFooter, DialogType } from '@fluentui/react/lib/Dialog';

import styles from '../styles/FormControls.module.scss';

export interface IConfirmDialogProps {
  open: boolean;
  title: string;
  subText: string;
  confirmLabel?: string;
  cancelLabel?: string;
  confirmButtonClassName?: string;
  cancelButtonClassName?: string;
  confirmDisabled?: boolean;
  cancelDisabled?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

const ConfirmDialog: React.FC<IConfirmDialogProps> = ({
  open,
  title,
  subText,
  confirmLabel = 'Xác nhận',
  cancelLabel = 'Huỷ',
  confirmButtonClassName,
  cancelButtonClassName,
  confirmDisabled = false,
  cancelDisabled = false,
  onConfirm,
  onCancel
}) => {
  const handleDismiss = React.useCallback(() => {
    if (cancelDisabled) {
      return;
    }
    onCancel();
  }, [cancelDisabled, onCancel]);

  const resolvedCancelClassName = cancelButtonClassName ?? styles.buttonGhost;
  const resolvedConfirmClassName = confirmButtonClassName ?? styles.buttonPrimary;

  return (
    <Dialog
      hidden={!open}
      onDismiss={handleDismiss}
      dialogContentProps={{
        type: DialogType.normal,
        title,
        subText,
        className: styles.confirmDialogContent
      }}
      modalProps={{
        isBlocking: cancelDisabled || confirmDisabled,
        className: styles.confirmDialog
      }}
    >
      <DialogFooter>
        <button
          type="button"
          className={resolvedCancelClassName}
          onClick={onCancel}
          disabled={cancelDisabled}
        >
          {cancelLabel}
        </button>
        <button
          type="button"
          className={resolvedConfirmClassName}
          onClick={onConfirm}
          disabled={confirmDisabled}
        >
          {confirmLabel}
        </button>
      </DialogFooter>
    </Dialog>
  );
};

export default ConfirmDialog;
