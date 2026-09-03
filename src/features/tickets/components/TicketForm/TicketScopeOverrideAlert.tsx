import * as React from "react";
import { InlineAlert } from "@core/ui/InlineAlert";
import styles from "../../styles/TicketForm.module.scss";

export interface ITicketScopeOverrideAlertProps {
  isProjectSelected: boolean;
  isProjectActive: boolean;
  projectUnavailable?: boolean;
  isOverride?: boolean;
  overrideReason?: string;
  overrideError?: string;
  disabled?: boolean;
  canOverrideScope?: boolean;
  onChange(field: "isOverride" | "overrideReason", value: boolean | string): void;
}

export const TicketScopeOverrideAlert: React.FC<ITicketScopeOverrideAlertProps> = ({
  isProjectSelected,
  isProjectActive,
  projectUnavailable = false,
}) => {
  if (!isProjectSelected || (!projectUnavailable && isProjectActive)) return null;

  return (
    <div className={styles.noticeMargin}>
      <InlineAlert
        type={projectUnavailable ? "error" : "warning"}
        message={projectUnavailable
          ? "Không tìm thấy dự án đã chọn trong danh mục hỗ trợ. Vui lòng tải lại danh mục hoặc chọn lại dự án."
          : "Dự án đã hết hạn. Ticket sẽ áp dụng SLA Ngoài phạm vi."}
      />
    </div>
  );
};
