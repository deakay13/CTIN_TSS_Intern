import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";

import ActionButton from "@core/ui/buttons/ActionButton";
import styles from "./MdmNavigation.module.scss";

export interface IMdmNextStepPromptProps {
  readonly step: 1 | 2;
  readonly recordLabel: string;
  readonly actionLabel: string;
  onContinue(): void;
  onDismiss(): void;
}

export const MdmNextStepPrompt: React.FC<IMdmNextStepPromptProps> = ({
  step,
  recordLabel,
  actionLabel,
  onContinue,
  onDismiss,
}) => (
  <section className={styles.nextStepPrompt} aria-live="polite">
    <Icon aria-hidden="true" iconName="CompletedSolid" className={styles.nextStepIcon} />
    <div className={styles.nextStepCopy}>
      <p className={styles.nextStepHeading}>Bước {step}/3 hoàn tất</p>
      <p className={styles.nextStepRecord}>{recordLabel}</p>
    </div>
    <div className={styles.nextStepActions}>
      <ActionButton
        variant="full"
        iconName="Forward"
        label={actionLabel}
        onClick={onContinue}
      />
      <ActionButton
        variant="ghost"
        iconName="Cancel"
        label="Bỏ qua"
        onClick={onDismiss}
      />
    </div>
  </section>
);
