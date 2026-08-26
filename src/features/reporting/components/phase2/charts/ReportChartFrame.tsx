import * as React from "react";
import styles from "../../../styles/ReportPhase2.module.scss";

export interface IReportChartFrameProps {
  readonly id: string;
  readonly title?: string;
  readonly description?: string;
  readonly accessibleSummary: string;
  readonly controls?: React.ReactNode;
  readonly children: React.ReactNode;
}

export const ReportChartFrame: React.FC<IReportChartFrameProps> = ({
  id,
  title,
  description,
  accessibleSummary,
  controls,
  children,
}) => {
  return (
    <section className={styles.chartSection} aria-labelledby={title ? `${id}-title` : undefined}>
      {(title || description || controls) && (
        <div className={styles.chartHeader}>
          <div>
            {title && (
              <h3 id={`${id}-title`} className={styles.chartTitle}>
                {title}
              </h3>
            )}
            {description && <p className={styles.chartDescription}>{description}</p>}
          </div>
          {controls && <div className={styles.chartControls}>{controls}</div>}
        </div>
      )}
      <div className={styles.chartAccessibleSummary} role="img" aria-label={accessibleSummary}>
        <div aria-hidden="true" className={styles.chartCanvas}>
          {children}
        </div>
      </div>
    </section>
  );
};
