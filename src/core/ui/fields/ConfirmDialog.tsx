import * as React from 'react';
import { Dialog, DialogFooter, DialogType } from '@fluentui/react/lib/Dialog';
import { Spinner, SpinnerSize } from '@fluentui/react/lib/Spinner';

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
  isConfirmLoading?: boolean;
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
  isConfirmLoading = false,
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
          disabled={confirmDisabled || isConfirmLoading}
          style={isConfirmLoading ? { opacity: 0.8, cursor: 'not-allowed' } : undefined}
        >
          {isConfirmLoading ? (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}>
              <Spinner size={SpinnerSize.small} styles={{ circle: { borderColor: '#fff transparent transparent transparent' } }} />
              <span>{confirmLabel}</span>
            </div>
          ) : (
            confirmLabel
          )}
        </button>
      </DialogFooter>
    </Dialog>
  );
};

export default ConfirmDialog;
