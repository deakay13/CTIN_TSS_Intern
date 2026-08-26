import { Icon, PrimaryButton, Spinner, SpinnerSize } from "@fluentui/react";
import * as React from "react";
import styles from "../../styles/ReportPhase2.module.scss";

export interface IReportSectionHeaderProps {
  readonly title: string;
  readonly subtitle?: string;
  readonly titleId?: string;
  readonly onExport?: () => void;
  readonly isExporting?: boolean;
  readonly disabled?: boolean;
  readonly controls?: React.ReactNode;
}

export const ReportSectionHeader: React.FC<IReportSectionHeaderProps> = ({
  title,
  subtitle,
  titleId,
  onExport,
  isExporting,
  disabled,
  controls,
}) => {
  return (
    <div className={styles.sectionHeader}>
      <div className={styles.sectionHeaderTitle}>
        <h2 className={styles.heading} id={titleId}>
          {title}
        </h2>
        {subtitle && <p className={styles.subHeadingText}>{subtitle}</p>}
      </div>
      {(controls || onExport) && (
        <div className={styles.sectionHeaderControls}>
          {controls && <div className={styles.chartControl}>{controls}</div>}
          {onExport && (
            <PrimaryButton
              className={styles.primaryExportButton}
              disabled={isExporting || disabled}
              onClick={onExport}
              onRenderIcon={() => (
                isExporting ? (
                  <Spinner size={SpinnerSize.xSmall} className={styles.buttonSpinner} />
                ) : (
                  <Icon iconName="Download" />
                )
              )}
              text={isExporting ? "Đang xuất..." : "Xuất báo cáo"}
            />
          )}
        </div>
      )}
    </div>
  );
};

export default ReportSectionHeader;
