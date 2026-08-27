import * as React from "react";
import { Modal, ModalPrimaryButton, ModalSecondaryButton } from "@core/ui";
import styles from "../../styles/TicketForm.module.scss";
import type { TicketScopeResolutionState, TicketScopeStatus } from "../../contracts/ITicketContracts";

export interface ITicketConfirmSummary {
  summary: string;
  scopeStatus?: TicketScopeStatus;
  scopeResolutionState?: TicketScopeResolutionState;
  reportedProjectText?: string;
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
            <th>Trạng thái phạm vi</th>
            <td>{(summary.scopeResolutionState || (summary.scopeStatus === "InScope" ? "Matched" : summary.scopeStatus)) === "OutOfScope"
              ? "Ngoài phạm vi"
              : (summary.scopeResolutionState || (summary.scopeStatus === "InScope" ? "Matched" : summary.scopeStatus)) === "NeedsReview" ? "Cần chọn Dự án" : (summary.scopeResolutionState || (summary.scopeStatus === "InScope" ? "Matched" : summary.scopeStatus)) === "Corrected" ? "Đã hiệu chỉnh" : "Trong phạm vi"}</td>
          </tr>
          <tr>
            <th>Khách hàng</th>
            <td>{summary.customerName || "—"}</td>
          </tr>
          <tr>
            <th>Dự án</th>
            <td>{summary.projectName || "—"}</td>
          </tr>
          {summary.reportedProjectText && (
            <tr>
              <th>Dự án khách hàng báo</th>
              <td>{summary.reportedProjectText}</td>
            </tr>
          )}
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
              <th>Lý do ngoại lệ</th>
              <td className={styles.overrideReasonText}>{summary.overrideReason || "Ngoại lệ phạm vi được phê duyệt"}</td>
            </tr>
          )}
        </tbody>
      </table>

      {summary.recommendedTeam && (
        <p role="note" style={{ color: "#64748b", fontSize: "12px", marginTop: "12px", marginBottom: "4px" }}>
          Gợi ý sơ bộ — Phiếu chưa được phân công. Nhóm sẽ được tính lại khi thực hiện Phân bổ nhân sự.
        </p>
      )}
    </Modal>
  );
};
