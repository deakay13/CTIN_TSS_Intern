import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import { InlineAlert } from "@core/ui/InlineAlert";
import styles from "../../styles/TicketActionPanel.module.scss";

export type SlaCheckStatus = "loading" | "valid" | "mismatch" | "invalid" | "notConfigured";

export interface ITicketSlaCheckCardProps {
  status: SlaCheckStatus;
  slaName?: string;
  firstResponseTarget?: string;
  resolutionTarget?: string;
  sourceProjectCode?: string;
  isOverrideSla?: boolean;
  overrideSlaReason?: string;
  canOverrideSla?: boolean;
  invalidMessage?: string;
  disabled?: boolean;
  onOverrideSlaChange?(field: "isOverrideSla" | "overrideSlaReason", value: boolean | string): void;
}

export const TicketSlaCheckCard: React.FC<ITicketSlaCheckCardProps> = ({
  status,
  slaName,
  firstResponseTarget,
  resolutionTarget,
  sourceProjectCode,
  isOverrideSla = false,
  overrideSlaReason = "",
  canOverrideSla = false,
  invalidMessage,
  disabled = false,
  onOverrideSlaChange,
}) => {
  return (
    <div className={styles.triageStepCard}>
      <h5>3. Kiểm tra Dịch vụ & SLA</h5>

      {status === "loading" && (
        <div className={styles.loadingBox}>
          <Icon iconName="Spinner" className={styles.spinIcon} />
          <span>Đang kiểm tra dịch vụ và SLA...</span>
        </div>
      )}

      {status === "valid" && (
        <div className={styles.serviceBadgeValid}>
          <div className={styles.badgeHeader}>
            <Icon iconName="CompletedSolid" /> Gói dịch vụ SLA đang hiệu lực
          </div>
          <p className={styles.badgeSub}>Gói hỗ trợ theo hợp đồng {sourceProjectCode || "—"} ({slaName || "—"})</p>
          <div className={styles.slaTimes}>
            <span><Icon iconName="Timer" /> Phản hồi đầu tiên: <strong>{firstResponseTarget || "—"}</strong></span>
            <span><Icon iconName="Wrench" /> Xử lý hoàn tất: <strong>{resolutionTarget || "—"}</strong></span>
          </div>
        </div>
      )}

      {status === "mismatch" && (
        <div className={styles.serviceBadgeWarning}>
          <InlineAlert
            type="warning"
            message="SLA hiện tại khác với bản lưu SLA lúc khởi tạo phiếu. Hệ thống sẽ áp dụng cấu hình SLA hợp đồng mới nhất."
          />
          <div className={styles.slaTimes} style={{ marginTop: "10px" }}>
            <span><Icon iconName="Timer" /> Phản hồi đầu tiên mới: <strong>{firstResponseTarget || "—"}</strong></span>
            <span><Icon iconName="Wrench" /> Xử lý hoàn tất mới: <strong>{resolutionTarget || "—"}</strong></span>
          </div>
        </div>
      )}

      {status === "notConfigured" && (
        <div className={styles.serviceBadgeWarning}>
          <InlineAlert
            type="warning"
            message="Dự án chưa cấu hình SLA đang hiệu lực cho mức độ nghiêm trọng đã chọn. Không thể xác nhận phân loại cho đến khi có mapping Project + Mức độ nghiêm trọng hợp lệ."
          />
        </div>
      )}

      {status === "invalid" && (
        <div className={styles.serviceBadgeError}>
          {!isOverrideSla ? (
            <InlineAlert
              type="error"
              message={invalidMessage || "Không tìm thấy dịch vụ hỗ trợ đang hiệu lực cho Khách hàng và Dự án này. Bạn không thể tiếp tục ngoại trừ trường hợp có quyền tạo ngoại lệ SLA."}
            />
          ) : (
            <InlineAlert
              type="warning"
              message="Đã bật tiếp tục theo quyền ngoại lệ SLA."
            />
          )}

          {canOverrideSla && onOverrideSlaChange && (
            <div className={styles.overrideBox}>
              {!isOverrideSla ? (
                <button
                  type="button"
                  className={styles.overrideBtn}
                  onClick={() => onOverrideSlaChange("isOverrideSla", true)}
                >
                  Tiếp tục với quyền ngoại lệ SLA
                </button>
              ) : (
                <div className={styles.overrideInputGroup}>
                  <label className={styles.fieldLabel}>Lý do tiếp tục ngoại lệ SLA <b aria-hidden="true">*</b></label>
                  <input
                    className={styles.textInput}
                    disabled={disabled}
                    onChange={(e) => onOverrideSlaChange("overrideSlaReason", e.target.value)}
                    placeholder="Nhập chi tiết lý do được phép bỏ qua kiểm tra SLA..."
                    type="text"
                    value={overrideSlaReason}
                  />
                  <button
                    type="button"
                    className={styles.cancelLinkBtn}
                    onClick={() => {
                      onOverrideSlaChange("isOverrideSla", false);
                      onOverrideSlaChange("overrideSlaReason", "");
                    }}
                  >
                    Hủy ngoại lệ SLA
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
