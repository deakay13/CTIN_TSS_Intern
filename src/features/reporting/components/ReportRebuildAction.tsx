import { PrimaryButton } from "@fluentui/react";
import * as React from "react";

import styles from "../styles/ReportDashboardPage.module.scss";

export interface IReportRebuildActionProps {
  readonly canRebuild: boolean;
  readonly isLoading?: boolean;
  onRebuild(): void;
}

export const ReportRebuildAction: React.FC<IReportRebuildActionProps> = ({
  canRebuild,
  isLoading = false,
  onRebuild,
}) => (
  <div className={styles.action}>
    <PrimaryButton
      text="Tính lại"
      iconProps={{
        iconName: "Refresh",
        ...(isLoading ? { className: styles.buttonSpinner } : {}),
      }}
      disabled={!canRebuild}
      onClick={onRebuild}
    />
  </div>
);

export default ReportRebuildAction;
