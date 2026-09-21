import * as React from "react";
import { Icon } from "@fluentui/react";
import { Modal, ModalPrimaryButton, ModalSecondaryButton } from "@core/ui";
import styles from "../../styles/TicketForm.module.scss";
import type { TicketScopeResolutionState, TicketScopeStatus } from "../../contracts/ITicketContracts";

export interface ITicketConfirmSummary {
  summary: string;
  scopeStatus?: TicketScopeStatus;
  scopeResolutionState?: TicketScopeResolutionState;
  customerName?: string;
  projectName?: string;
  deviceName?: string;
  serialNumber?: string;
  requesterName?: string;
  requesterEmail?: string;
  channelLabel?: string;
  severityLabel?: string;
  priorityLabel?: string;
  ticketTypeLabel?: string;
  slaName?: string;
  firstResponseTarget?: string;
  resolutionTarget?: string;
  recommendedTeam?: string;
  attachmentsCount?: number;
  isOverride?: boolean;
  overrideReason?: string;
}

export interface ITicketConfirmDialogProps {
  isOpen: boolean;
  isSubmitting?: boolean;
  summary: ITicketConfirmSummary;
  onCancel(): void;
  onConfirm(): void;
}

export const TicketConfirmDialog: React.FC<ITicketConfirmDialogProps> = ({
  isOpen,
  isSubmitting = false,
  summary,
  onCancel,
  onConfirm,
}) => {
  const scopeState =
    summary.scopeResolutionState ||
    (summary.scopeStatus === "InScope" ? "Matched" : summary.scopeStatus);

  const renderScopeBadge = (): React.ReactNode => {
    switch (scopeState) {
      case "OutOfScope":
        return (
          <span className={`${styles.confirmBadge} ${styles.scopeBadgeOutOfScope}`}>
            <Icon iconName="Warning" />
            <span>Ngoài phạm vi</span>
          </span>
        );
      case "NeedsReview":
        return (
          <span className={`${styles.confirmBadge} ${styles.scopeBadgeNeedsReview}`}>
            <Icon iconName="Info" />
            <span>Cần chọn Dự án</span>
          </span>
        );
      case "Corrected":
        return (
          <span className={`${styles.confirmBadge} ${styles.scopeBadgeCorrected}`}>
            <Icon iconName="CheckMark" />
            <span>Đã hiệu chỉnh</span>
          </span>
        );
      default:
        return (
          <span className={`${styles.confirmBadge} ${styles.scopeBadgeInScope}`}>
            <Icon iconName="CheckMark" />
            <span>Trong phạm vi</span>
          </span>
        );
    }
  };

  const requesterDisplay = React.useMemo(() => {
    if (summary.requesterName && summary.requesterEmail) {
      return `${summary.requesterName} (${summary.requesterEmail})`;
    }
    return summary.requesterEmail || summary.requesterName || "—";
  }, [summary.requesterName, summary.requesterEmail]);

  const deviceDisplay = React.useMemo(() => {
    const parts: string[] = [];
    if (summary.deviceName) parts.push(summary.deviceName);
    if (summary.serialNumber) parts.push(`S/N: ${summary.serialNumber}`);
    return parts.length > 0 ? parts.join(" • ") : "Chưa chọn thiết bị";
  }, [summary.deviceName, summary.serialNumber]);

  const cleanTargetText = (target?: string): string => {
    if (!target) return "—";
    return target.replace(/^Hạn\s+/i, "");
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onCancel}
      title="Xác nhận tạo phiếu yêu cầu hỗ trợ"
      headerIcon="Ticket"
      size="medium"
      footer={
        <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", width: "100%" }}>
          <ModalSecondaryButton disabled={isSubmitting} onClick={onCancel}>
            Quay lại chỉnh sửa
          </ModalSecondaryButton>
          <ModalPrimaryButton
            disabled={isSubmitting}
            loading={isSubmitting}
            onClick={onConfirm}
          >
            {isSubmitting ? "Đang tạo phiếu..." : "Xác nhận tạo phiếu"}
          </ModalPrimaryButton>
        </div>
      }
    >
      <p style={{ margin: "0 0 12px 0", fontSize: "13px", color: "#475569", lineHeight: "18px" }}>
        Vui lòng kiểm tra lại thông tin phiếu trước khi chính thức gửi lên hệ thống:
      </p>

      <div className={styles.confirmContainer}>
        {/* Khối 1: Thông tin yêu cầu & Người báo */}
        <div className={styles.confirmSection}>
          <div className={styles.confirmSectionHeader}>
            <Icon iconName="ContactCard" />
            <span>Thông tin yêu cầu & Người báo</span>
          </div>
          <div className={styles.confirmGrid}>
            <div className={`${styles.confirmItem} ${styles.confirmGridFull}`}>
              <span className={styles.confirmItemLabel}>Tiêu đề yêu cầu</span>
              <span className={styles.confirmItemValue}>{summary.summary}</span>
            </div>

            <div className={styles.confirmItem}>
              <span className={styles.confirmItemLabel}>Người yêu cầu</span>
              <span className={styles.confirmItemValue}>{requesterDisplay}</span>
            </div>

            <div className={styles.confirmItem}>
              <span className={styles.confirmItemLabel}>Kênh tiếp nhận</span>
              <span className={styles.confirmItemValue}>
                {summary.channelLabel || "—"}
                {Boolean(summary.attachmentsCount && summary.attachmentsCount > 0) && (
                  <span className={styles.confirmTag}>
                    {summary.attachmentsCount} tệp đính kèm
                  </span>
                )}
              </span>
            </div>

            <div className={styles.confirmItem}>
              <span className={styles.confirmItemLabel}>Khách hàng</span>
              <span className={styles.confirmItemValue}>{summary.customerName || "—"}</span>
            </div>

            <div className={styles.confirmItem}>
              <span className={styles.confirmItemLabel}>Dự án</span>
              <span className={styles.confirmItemValue}>{summary.projectName || "—"}</span>
            </div>
          </div>
        </div>

        {/* Khối 2: Thiết bị & Phạm vi dịch vụ */}
        <div className={styles.confirmSection}>
          <div className={styles.confirmSectionHeader}>
            <Icon iconName="Devices" />
            <span>Thiết bị & Phạm vi dịch vụ</span>
          </div>
          <div className={styles.confirmGrid}>
            <div className={styles.confirmItem}>
              <span className={styles.confirmItemLabel}>Trạng thái phạm vi</span>
              <div style={{ marginTop: 2 }}>{renderScopeBadge()}</div>
            </div>

            <div className={styles.confirmItem}>
              <span className={styles.confirmItemLabel}>Thiết bị & Số sê-ri</span>
              <span className={styles.confirmItemValue}>{deviceDisplay}</span>
            </div>

            {summary.isOverride && (
              <div className={`${styles.confirmItem} ${styles.confirmGridFull}`}>
                <div className={styles.confirmOverrideBox}>
                  <Icon iconName="Warning" />
                  <div>
                    <strong>Ngoại lệ phạm vi:</strong> {summary.overrideReason || "Ngoại lệ phạm vi được phê duyệt"}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Khối 3: Phân loại kỹ thuật & Cam kết SLA */}
        <div className={styles.confirmSection}>
          <div className={styles.confirmSectionHeader}>
            <Icon iconName="CheckList" />
            <span>Phân loại kỹ thuật & Cam kết SLA</span>
          </div>
          <div className={styles.confirmGrid}>
            <div className={styles.confirmItem}>
              <span className={styles.confirmItemLabel}>Phân loại sự vụ</span>
              <span className={styles.confirmItemValue}>
                {summary.ticketTypeLabel || "—"}
                {summary.priorityLabel ? <span className={styles.confirmTag}>{summary.priorityLabel}</span> : null}
                {summary.severityLabel ? <span className={styles.confirmTag}>{summary.severityLabel}</span> : null}
              </span>
            </div>

            <div className={styles.confirmItem}>
              <span className={styles.confirmItemLabel}>Đội ngũ đề xuất</span>
              <span className={styles.confirmItemValue}>{summary.recommendedTeam || "Chưa xác định"}</span>
            </div>

            <div className={`${styles.confirmItem} ${styles.confirmGridFull}`}>
              <span className={styles.confirmItemLabel}>Chính sách SLA & Cam kết thời hạn</span>
              <div className={styles.confirmSlaCard}>
                <span className={styles.confirmItemValue}>
                  {summary.slaName || "Chưa xác định"}
                </span>
                {summary.firstResponseTarget && (
                  <span className={styles.confirmSlaTargetPill}>
                    <Icon iconName="Clock" />
                    <span>Phản hồi: <strong>{cleanTargetText(summary.firstResponseTarget)}</strong></span>
                  </span>
                )}
                {summary.resolutionTarget && (
                  <span className={styles.confirmSlaTargetPill}>
                    <Icon iconName="Clock" />
                    <span>Xử lý: <strong>{cleanTargetText(summary.resolutionTarget)}</strong></span>
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {summary.recommendedTeam && (
        <p role="note" className={styles.confirmTeamNote}>
          Gợi ý sơ bộ — Phiếu chưa được phân công. Nhóm sẽ được tính lại khi thực hiện Phân bổ nhân sự.
        </p>
      )}
    </Modal>
  );
};

