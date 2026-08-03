import { DefaultButton, PrimaryButton } from "@fluentui/react";
import * as React from "react";

import styles from "../pages/ReportDashboardPage.module.scss";

export interface IReportRebuildActionProps {
  readonly canCancel: boolean;
  readonly canRebuild: boolean;
  onRebuild(): void;
  onCancel(): void;
}

export const ReportRebuildAction: React.FC<IReportRebuildActionProps> = ({
  canCancel,
  canRebuild,
  onRebuild,
  onCancel,
}) => (
  <div className={styles.action}>
    {canCancel ? (
      <DefaultButton text="Hủy tính toán" onClick={onCancel} />
    ) : (
      <PrimaryButton
        text="Tính lại báo cáo"
        iconProps={{ iconName: "Refresh" }}
        disabled={!canRebuild}
        onClick={onRebuild}
      />
    )}
  </div>
);

export default ReportRebuildAction;
