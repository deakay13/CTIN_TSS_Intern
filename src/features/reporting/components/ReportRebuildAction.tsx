import { Icon, PrimaryButton, Spinner, SpinnerSize } from "@fluentui/react";
import * as React from "react";

import styles from "../pages/ReportDashboardPage.module.scss";

export interface IReportRebuildActionProps {
  readonly canCancel?: boolean;
  readonly canRebuild: boolean;
  onRebuild(): void;
  onCancel?(): void;
}

export const ReportRebuildAction: React.FC<IReportRebuildActionProps> = ({
  canCancel,
  canRebuild,
  onRebuild,
}) => (
  <div className={styles.action}>
    <PrimaryButton
      text={canCancel ? "Đang tính..." : "Tính báo cáo"}
      disabled={!canRebuild || Boolean(canCancel)}
      onRenderIcon={() => (
        canCancel ? (
          <Spinner size={SpinnerSize.xSmall} className={styles.buttonSpinner} />
        ) : (
          <Icon iconName="Refresh" />
        )
      )}
      onClick={onRebuild}
    />
  </div>
);

export default ReportRebuildAction;
