import { Icon, PrimaryButton, Spinner, SpinnerSize } from "@fluentui/react";
import * as React from "react";
import styles from "./ReportPhase2.module.scss";

export interface IReportSectionHeaderProps {
  readonly title: string;
  readonly titleId?: string;
  readonly onExport?: () => void;
  readonly isExporting?: boolean;
  readonly disabled?: boolean;
}

export const ReportSectionHeader: React.FC<IReportSectionHeaderProps> = ({
  title,
  titleId,
  onExport,
  isExporting,
  disabled,
}) => {
  return (
    <div className={styles.sectionHeader}>
      <h2 className={styles.heading} id={titleId}>
        {title}
      </h2>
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
  );
};

export default ReportSectionHeader;
