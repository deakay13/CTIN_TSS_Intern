import * as React from "react";
import type { IFlowStep } from "../../viewmodels/form/useApprovalFlow";
import styles from "./ApprovalFlowStepper.module.scss";

interface ApprovalFlowStepperProps {
  steps: IFlowStep[];
  /** Show skeleton placeholders while approver names are loading */
  loadingApprovers?: boolean;
}

const CheckIcon: React.FC = () => (
  <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
    <path
      d="M11.5 3.5L5.5 10L2.5 7"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const SubInfoSkeleton: React.FC = () => (
  <div className={styles.skeletonGroup}>
    <div className={styles.skeletonLine} />
  </div>
);

export const ApprovalFlowStepper: React.FC<ApprovalFlowStepperProps> = ({
  steps,
  loadingApprovers = false,
}) => {
  return (
    <div className={styles.stepper}>
      {steps.map((step, idx) => {
        const isLast = idx === steps.length - 1;
        const nextStep = steps[idx + 1];
        const nextActive =
          nextStep?.state === "completed" || nextStep?.state === "current";

        // Build connector class for the ::after pseudo-element
        const stepClasses = [styles.step, styles[step.state]];
        if (!isLast) {
          stepClasses.push(
            nextActive ? styles.hasActiveConnector : styles.hasConnector,
          );
        }

        return (
          <div
            key={idx}
            className={stepClasses.join(" ")}
          >
            <div className={styles.circle}>
              {step.state === "completed" ? (
                <CheckIcon />
              ) : (
                <span>{idx + 1}</span>
              )}
            </div>

            {/* ── Label + Info ── */}
            <div className={styles.stepContent}>
              <div className={styles.stepLabel}>{step.label}</div>
              {step.info && (
                <div className={styles.stepInfo}>{step.info}</div>
              )}
              {loadingApprovers && step.state !== "completed" && !step.subInfo ? (
                <SubInfoSkeleton />
              ) : (
                step.subInfo && (
                  <div className={styles.stepSubInfo}>
                    {step.subInfo.split("\n").map((line, i) => (
                      <div key={i}>{line}</div>
                    ))}
                  </div>
                )
              )}
              {step.date && (
                <div className={styles.stepDate}>{step.date}</div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};

export default ApprovalFlowStepper;
