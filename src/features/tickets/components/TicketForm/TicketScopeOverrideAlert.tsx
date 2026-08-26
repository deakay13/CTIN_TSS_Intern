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
  isOverride = false,
  overrideReason = "",
  overrideError,
  disabled = false,
  canOverrideScope = false,
  onChange,
}) => {
  if (!isProjectSelected || (!projectUnavailable && isProjectActive)) return null;

  return (
    <div className={styles.noticeMargin}>
      {projectUnavailable ? (
        <InlineAlert
          type="error"
          message="Không tìm thấy dự án đã chọn trong danh mục hỗ trợ. Vui lòng tải lại danh mục hoặc chọn lại dự án."
        />
      ) : !isOverride ? (
        <InlineAlert
          type="error"
          message="Dự án này hiện không còn hiệu lực hoặc không có dịch vụ hỗ trợ đang hoạt động. Bạn không thể tạo phiếu trong phạm vi này nếu không có quyền tạo ngoại lệ."
        />
      ) : (
        <InlineAlert
          type="warning"
          message="Dự án hiện không hoạt động. Bạn đang tiếp tục tạo phiếu theo quyền ngoại lệ."
        />
      )}

      {!projectUnavailable && canOverrideScope && (
        <div className={styles.overrideSection}>
          {!isOverride ? (
            <button
              type="button"
              className={styles.overrideButton}
              onClick={() => onChange("isOverride", true)}
            >
              Tạo phiếu ngoại lệ
            </button>
          ) : (
            <div className={styles.overrideInputBox}>
              <label className={styles.field}>
                <span className={styles.fieldLabel}>Lý do tạo ngoại lệ <b aria-hidden="true">*</b></span>
                <input
                  className={`${styles.textInput} ${overrideError ? styles.hasError : ""}`}
                  disabled={disabled}
                  onChange={(e) => onChange("overrideReason", e.target.value)}
                  placeholder="Nhập chi tiết lý do được phép tạo phiếu cho dự án ngừng hoạt động..."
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
