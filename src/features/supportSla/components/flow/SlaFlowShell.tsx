import * as React from "react";
import { Icon } from "@fluentui/react";

import { ActionButton } from "@core/ui/buttons";
import { ConfirmDialog } from "@core/ui/fields";
import { SidePanel } from "@core/ui/SidePanel";

import styles from "../../styles/SlaFlowShell.module.scss";

export interface ISlaFlowStep {
  id: string;
  label: string;
}

export interface ISlaFlowShellProps {
  open: boolean;
  title: string;
  description: string;
  flowId: string;
  steps: readonly ISlaFlowStep[];
  currentStep: number;
  singlePage?: boolean;
  canContinue?: boolean;
  isDirty?: boolean;
  isSubmitting?: boolean;
  submitLabel?: string;
  onStepChange: (step: number) => void;
  onCancel: () => void;
  onSubmit: () => void;
  children: React.ReactNode;
}

export const SlaFlowShell: React.FC<ISlaFlowShellProps> = ({
  open,
  title,
  flowId,
  steps,
  currentStep,
  canContinue = true,
  isDirty = false,
  isSubmitting = false,
  submitLabel = "Lưu",
  onStepChange,
  onCancel,
  onSubmit,
  children,
  description,
  singlePage = false,
}) => {
  const [showDiscardConfirm, setShowDiscardConfirm] = React.useState(false);
  const isSinglePage = singlePage || steps.length <= 1;
  const lastStep = isSinglePage || currentStep === steps.length - 1;

  React.useEffect(() => {
    if (!open) setShowDiscardConfirm(false);
  }, [open]);

  const requestClose = React.useCallback((): void => {
    if (isDirty && !isSubmitting) {
      setShowDiscardConfirm(true);
      return;
    }
    if (!isSubmitting) onCancel();
  }, [isDirty, isSubmitting, onCancel]);

  const footer = (
    <div className={styles.footer}>
      <ActionButton
        disabled={isSubmitting}
        iconName="Cancel"
        label="Hủy"
        onClick={requestClose}
        variant="ghost"
      />
      <div className={styles.footerActions}>
        {!isSinglePage && currentStep > 0 && (
          <ActionButton
            disabled={isSubmitting}
            iconName="ChevronLeft"
            label="Quay lại"
            onClick={() => onStepChange(currentStep - 1)}
            variant="ghost"
          />
        )}
        {!isSinglePage && !lastStep && (
          <ActionButton
            disabled={!canContinue || isSubmitting}
            iconName="ChevronRight"
            label="Tiếp tục"
            onClick={() => onStepChange(currentStep + 1)}
            variant="full"
          />
        )}
        {(isSinglePage || lastStep) && (
          <ActionButton
            disabled={!canContinue}
            iconName="Save"
            label={submitLabel}
            loading={isSubmitting}
            onClick={onSubmit}
            variant="full"
          />
        )}
      </div>
    </div>
  );

  return (
    <>
      <SidePanel
        footer={footer}
        headerIcon="TaskManager"
        isBlocking={isDirty || isSubmitting}
        isOpen={open}
        onClose={requestClose}
        onCloseAttempt={requestClose}
        title={title}
        width="extra-wide"
      >
        {isSinglePage ? (
          <div className={styles.context}>
            <span>BIỂU MẪU MỘT TRANG</span>
            <p>{description}</p>
          </div>
        ) : (
          <>
            <div className={styles.context}>
              <span>{flowId}</span>
              <p>{description}</p>
            </div>
            <ol aria-label="Tiến trình" className={styles.stepper}>
              {steps.map((step, index) => (
                <li
                  aria-current={index === currentStep ? "step" : undefined}
                  data-active={index === currentStep}
                  data-complete={index < currentStep}
                  key={step.id}
                >
                  <button
                    disabled={index > currentStep || isSubmitting}
                    type="button"
                    onClick={() => onStepChange(index)}
                  >
                    <span>
                      {index < currentStep
                        ? <Icon iconName="CheckMark" aria-hidden="true" />
                        : index + 1}
                    </span>
                    {step.label}
                  </button>
                </li>
              ))}
            </ol>
          </>
        )}

        <div className={styles.body}>{children}</div>
      </SidePanel>

      <ConfirmDialog
        cancelDisabled={isSubmitting}
        confirmDisabled={isSubmitting}
        confirmLabel="Bỏ thay đổi"
        open={showDiscardConfirm}
        subText="Dữ liệu chưa lưu trong biểu mẫu sẽ bị mất."
        title="Đóng biểu mẫu?"
        onCancel={() => setShowDiscardConfirm(false)}
        onConfirm={() => {
          setShowDiscardConfirm(false);
          onCancel();
        }}
      />
    </>
  );
};

export default SlaFlowShell;
