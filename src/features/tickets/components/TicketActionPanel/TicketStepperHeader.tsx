import * as React from "react";
import styles from "../../styles/TicketActionPanel.module.scss";

export interface ITicketStepperHeaderProps {
  currentStep: 1 | 2;
  canNavigateToStep1?: boolean;
  onSelectStep?(step: 1 | 2): void;
  canNavigateToStep2?: boolean;
}

export const TicketStepperHeader: React.FC<ITicketStepperHeaderProps> = ({
  currentStep,
  canNavigateToStep1 = true,
  onSelectStep,
  canNavigateToStep2 = false,
}) => {
  return (
    <div className={styles.stepperContainer} role="navigation" aria-label="Tiến trình phân loại và phân công">
      <div
        className={`${styles.stepItem} ${currentStep === 1 ? styles.stepActive : styles.stepCompleted} ${!canNavigateToStep1 ? styles.stepDisabled : ""}`}
        onClick={() => { if (canNavigateToStep1) onSelectStep?.(1); }}
        tabIndex={canNavigateToStep1 ? 0 : -1}
        role="button"
        aria-disabled={!canNavigateToStep1}
      >
        <span className={styles.stepBadge}>1</span>
        <span className={styles.stepLabel}>1. Phân loại phiếu</span>
      </div>
      <div className={styles.stepDivider} aria-hidden="true" />
      <div
        className={`${styles.stepItem} ${currentStep === 2 ? styles.stepActive : ""} ${
          !canNavigateToStep2 ? styles.stepDisabled : ""
        }`}
        onClick={() => {
          if (canNavigateToStep2) onSelectStep?.(2);
        }}
        tabIndex={canNavigateToStep2 ? 0 : -1}
        role="button"
        aria-disabled={!canNavigateToStep2}
      >
        <span className={styles.stepBadge}>2</span>
        <span className={styles.stepLabel}>2. Phân bổ nhân sự</span>
      </div>
    </div>
  );
};
