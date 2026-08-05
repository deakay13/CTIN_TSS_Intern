import * as React from "react";
import { InlineAlert } from "@core/ui/InlineAlert";
import styles from "./TicketForm.module.scss";

export interface ITicketScopeOverrideAlertProps {
  isProjectSelected: boolean;
  isProjectActive: boolean;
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
  isOverride = false,
  overrideReason = "",
  overrideError,
  disabled = false,
  canOverrideScope = true,
  onChange,
}) => {
  if (!isProjectSelected || isProjectActive) return null;

  return (
    <div className={styles.noticeMargin}>
      {!isOverride ? (
        <InlineAlert
          type="error"
          message="Dự án này hiện không còn hiệu lực hoặc không có dịch vụ hỗ trợ đang active. Bạn không thể tạo Ticket trong phạm vi này trừ khi có quyền tạo ngoại lệ."
        />
      ) : (
        <InlineAlert
          type="warning"
          message="Dự án hiện không active. Bạn đang tiếp tục tạo Ticket theo quyền ngoại lệ (Override)."
        />
      )}

      {canOverrideScope && (
        <div className={styles.overrideSection}>
          {!isOverride ? (
            <button
              type="button"
              className={styles.overrideButton}
              onClick={() => onChange("isOverride", true)}
            >
              Tạo Ticket ngoại lệ (Override)
            </button>
          ) : (
            <div className={styles.overrideInputBox}>
              <label className={styles.field}>
                <span className={styles.fieldLabel}>Lý do tạo ngoại lệ <b aria-hidden="true">*</b></span>
                <input
                  className={`${styles.textInput} ${overrideError ? styles.hasError : ""}`}
                  disabled={disabled}
                  onChange={(e) => onChange("overrideReason", e.target.value)}
                  placeholder="Nhập chi tiết lý do được phép tạo ticket cho dự án ngưng hoạt động..."
                  type="text"
                  value={overrideReason}
                />
                {overrideError && <span className={styles.fieldError}>{overrideError}</span>}
              </label>
              <button
                type="button"
                className={styles.cancelOverrideBtn}
                onClick={() => {
                  onChange("isOverride", false);
                  onChange("overrideReason", "");
                }}
              >
                Hủy tạo ngoại lệ
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
