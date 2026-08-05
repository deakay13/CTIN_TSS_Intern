import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import { ActionButton } from "@core/ui/buttons";
import styles from "./TicketActionPanel.module.scss";

export interface ITicketTriageSuccessViewProps {
  ticketNumber: string;
  canAssign?: boolean;
  onClose(): void;
  onContinueToAssign(): void;
}

export const TicketTriageSuccessView: React.FC<ITicketTriageSuccessViewProps> = ({
  ticketNumber,
  canAssign = true,
  onClose,
  onContinueToAssign,
}) => {
  return (
    <div className={styles.successViewBox}>
      <div className={styles.successIconCircle}>
        <Icon iconName="CheckMark" />
      </div>

      <h4 className={styles.successTitle}>Phân loại Ticket thành công</h4>
      <p className={styles.successSubtitle}>
        Ticket <strong>{ticketNumber}</strong> đã được xác nhận phân loại thành công. Trạng thái hiện tại: <strong>Triage (Đã phân loại)</strong>.
      </p>

      <div className={styles.successActions}>
        <ActionButton
          iconName="Cancel"
          label="Đóng"
          onClick={onClose}
          variant="ghost"
        />
        {canAssign && (
          <ActionButton
            iconName="Contact"
            label="Tiếp tục phân công chuyên viên"
            onClick={onContinueToAssign}
            variant="full"
          />
        )}
      </div>
    </div>
  );
};
