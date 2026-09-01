import * as React from "react";
import { Icon } from "@fluentui/react";

import { buildRmaStatusBarModel, type IRmaStatusBarSource, type IRmaStatusBarStep } from "../domain/RmaStatusBarModel";
import styles from "../styles/Rma.module.scss";

export interface IRmaStatusBarProps { readonly source: IRmaStatusBarSource; }

const classFor = (step: IRmaStatusBarStep): string => [
  styles.statusStep,
  step.state === "completed" ? styles.statusStepCompleted : "",
  step.state === "current" ? styles.statusStepCurrent : "",
  step.state === "terminal" ? styles.statusStepTerminal : "",
].filter(Boolean).join(" ");

const Step: React.FC<{ step: IRmaStatusBarStep }> = ({ step }) => (
  <div className={classFor(step)} aria-current={step.state === "current" || step.state === "terminal" ? "step" : undefined}>
    <span className={styles.statusIcon} aria-hidden="true"><Icon iconName={step.iconName} /></span>
    <span className={styles.statusText}>
      <span>{step.label}</span>
      {step.date && <time className={styles.statusDate} dateTime={step.date}>{step.date.slice(0, 10)}</time>}
      {step.reason && <span className={styles.statusDate}>Lý do: {step.reason}</span>}
    </span>
  </div>
);

export const RmaStatusBar: React.FC<IRmaStatusBarProps> = ({ source }) => {
  const model = buildRmaStatusBarModel(source);
  const steps = model.terminal ? model.steps.concat(model.terminal) : model.steps;
  return (
    <div aria-label="Tiến độ RMA" role="list" className={styles.statusBar}>
      {steps.map((step) => <div role="listitem" key={step.key}><Step step={step} /></div>)}
    </div>
  );
};

