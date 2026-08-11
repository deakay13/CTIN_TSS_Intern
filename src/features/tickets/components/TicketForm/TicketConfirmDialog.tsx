import * as React from "react";
import { ActionButton } from "@core/ui/buttons";
import styles from "./TicketForm.module.scss";

export interface ITicketConfirmSummary {
  summary: string;
  customerName?: string;
  projectName?: string;
  severityLabel?: string;
  priorityLabel?: string;
  ticketTypeLabel?: string;
  slaName?: string;
  recommendedTeam?: string;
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
  if (!isOpen) return null;

  return (
    <div className={styles.dialogOverlay} role="dialog" aria-modal="true" aria-labelledby="confirm-dialog-title">
      <div className={styles.dialogCard}>
        <h3 id="confirm-dialog-title" className={styles.dialogTitle}>
          Xác nhận tạo phiếu yêu cầu hỗ trợ
        </h3>
        <p className={styles.dialogSubtitle}>
          Vui lòng kiểm tra lại thông tin phiếu trước khi chính thức gửi lên hệ thống:
        </p>

        <table className={styles.confirmTable}>
          <tbody>
            <tr>
              <th>Tiêu đề yêu cầu</th>
              <td><strong>{summary.summary}</strong></td>
            </tr>
            <tr>
              <th>Khách hàng</th>
              <td>{summary.customerName || "—"}</td>
            </tr>
            <tr>
              <th>Dự án</th>
              <td>{summary.projectName || "—"}</td>
            </tr>
            <tr>
              <th>Mức độ nghiêm trọng</th>
              <td>{summary.severityLabel || "—"}</td>
            </tr>
            <tr>
              <th>Mức ưu tiên</th>
              <td>{summary.priorityLabel || "—"}</td>
            </tr>
            <tr>
              <th>Loại phiếu</th>
              <td>{summary.ticketTypeLabel || "—"}</td>
            </tr>
            <tr>
              <th>SLA áp dụng</th>
              <td>{summary.slaName || "Chưa xác định"}</td>
            </tr>
            <tr>
              <th>Nhóm đề xuất</th>
              <td>{summary.recommendedTeam || "Chưa xác định"}</td>
            </tr>
            {summary.isOverride && (
              <tr>
                <th>Lý do Ngoại lệ (Override)</th>
                <td className={styles.overrideReasonText}>{summary.overrideReason || "Ngoại lệ phạm vi được phê duyệt"}</td>
              </tr>
            )}
          </tbody>
        </table>

        {summary.recommendedTeam && (
          <p role="note" style={{ color: "#616161", fontSize: 12 }}>
            Gợi ý sơ bộ — Ticket chưa được phân công. Nhóm sẽ được tính lại khi thực hiện Phân bổ nhân sự.
          </p>
        )}

        <div className={styles.dialogActions}>
          <ActionButton
            disabled={isSubmitting}
            iconName="Undo"
            label="Quay lại chỉnh sửa"
            onClick={onCancel}
            variant="ghost"
          />
          <ActionButton
            disabled={isSubmitting}
            iconName="Accept"
            label={isSubmitting ? "Đang tạo phiếu..." : "Xác nhận tạo phiếu"}
            loading={isSubmitting}
            onClick={onConfirm}
            size="medium"
            variant="full"
          />
        </div>
      </div>
    </div>
  );
};
