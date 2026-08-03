import * as React from "react";
import InlineAlert from "@core/ui/InlineAlert/InlineAlert";
import styles from "./TicketIntakeBanner.module.scss";

export interface ITicketIntakeBannerProps {
  totalNew: number;
  criticalCount: number;
  activeAlerts: readonly string[];
}

export const TicketIntakeBanner: React.FC<ITicketIntakeBannerProps> = ({
  totalNew,
  criticalCount,
  activeAlerts,
}) => {
  if (totalNew === 0 && criticalCount === 0 && activeAlerts.length === 0) {
    return null;
  }

  const alertType = criticalCount > 0 ? "warning" : "info";

  return (
    <div className={styles.bannerContainer}>
      <InlineAlert
        type={alertType}
        message={`Hệ thống vừa ghi nhận ${totalNew} yêu cầu tiếp nhận mới${
          criticalCount > 0 ? ` (${criticalCount} yêu cầu mức độ khẩn cấp/cao cần chú ý)` : ""
        }.`}
      />
      {activeAlerts.length > 0 && (
        <div className={styles.alertsList}>
          {activeAlerts.map((alert, index) => (
            <InlineAlert key={index} type="warning" message={alert} />
          ))}
        </div>
      )}
    </div>
  );
};
