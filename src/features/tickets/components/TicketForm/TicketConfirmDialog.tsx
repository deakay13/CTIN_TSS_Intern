import * as React from "react";
import { Modal, ModalPrimaryButton, ModalSecondaryButton } from "@core/ui";
import styles from "../../styles/TicketForm.module.scss";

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
      <p style={{ margin: "0 0 16px 0", fontSize: "13px", color: "#475569", lineHeight: "18px" }}>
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
          {summary.isOverride && (
            <tr>
              <th>Lý do ngoại lệ</th>
              <td className={styles.overrideReasonText}>{summary.overrideReason || "Ngoại lệ phạm vi được phê duyệt"}</td>
            </tr>
          )}
        </tbody>
      </table>
    </Modal>
  );
};
