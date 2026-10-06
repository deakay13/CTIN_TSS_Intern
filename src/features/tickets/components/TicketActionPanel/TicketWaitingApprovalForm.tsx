import * as React from "react";

import { ActionButton } from "@core/ui/buttons";
import type { ITicket } from "../../models/ITicket";
import { getWaitingReasonLabel } from "../ticketStatusPresentation";
import { toTicketUserMessage } from "../../viewmodels/ticketUserMessage";
import styles from "../../styles/TicketActionPanel.module.scss";

export interface ITicketWaitingApprovalFormProps {
  ticket: ITicket;
  onBack(): void;
  onApprove?(ticketId: number, note?: string, expectedVersion?: string): Promise<void> | void;
  onReject?(ticketId: number, note: string, expectedVersion?: string): Promise<void> | void;
  onSuccess(message: string): void;
  onError(message: string): void;
}

export const TicketWaitingApprovalForm: React.FC<ITicketWaitingApprovalFormProps> = ({
  ticket,
  onBack,
  onApprove,
  onReject,
  onSuccess,
  onError,
}) => {
  const [note, setNote] = React.useState("");
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const request = ticket.slaSnapshot?.pauseRequest;

  const submit = async (action: "approve" | "reject"): Promise<void> => {
    if (isSubmitting || (action === "reject" && !note.trim())) return;
    setIsSubmitting(true);
    try {
      if (action === "approve") {
        if (!onApprove) throw new Error("Chưa cấu hình thao tác phê duyệt chuyển chờ.");
        await onApprove(ticket.id, note.trim() || undefined, ticket.version);
        onSuccess("Đã đồng ý tạm dừng phiếu.");
      } else {
        if (!onReject) throw new Error("Chưa cấu hình thao tác từ chối chuyển chờ.");
        await onReject(ticket.id, note.trim(), ticket.version);
        onSuccess("Đã từ chối yêu cầu tạm dừng phiếu.");
      }
    } catch (error) {
      onError(toTicketUserMessage(error, "Không thể xử lý yêu cầu tạm dừng phiếu."));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className={styles.formBox}>
      <h4>Tạm dừng phiếu</h4>
      <div className={styles.fieldBlock}>
        <label className={styles.fieldLabel}>Ghi chú xử lý (bắt buộc khi từ chối)</label>
        <input
          className={styles.textInput}
          disabled={isSubmitting}
          onChange={(event) => setNote(event.target.value)}
          placeholder="Nhập ghi chú xử lý yêu cầu..."
          type="text"
          value={note}
        />
      </div>
      <div className={styles.dynamicFormBox}>
        <strong>Yêu cầu phê duyệt</strong>
        <div className={styles.approvalRequestRow}>
          <div className={styles.approvalRequestInfo}>
            <div className={styles.approvalRequestField}>
              <span className={styles.approvalRequestLabel}>Lý do tạm dừng</span>
              <strong>{getWaitingReasonLabel(request?.waitingReason || ticket.waitingReason || "") || "Không xác định"}</strong>
            </div>
            <div className={styles.approvalRequestField}>
              <span className={styles.approvalRequestLabel}>Người yêu cầu</span>
              <strong>{request?.requestedBy || "Không xác định"}</strong>
            </div>
            {request?.reason && (
              <div className={styles.approvalRequestField}>
                <span className={styles.approvalRequestLabel}>Ghi chú yêu cầu</span>
                <strong>{request.reason}</strong>
              </div>
            )}
          </div>
          <div className={styles.approvalRequestActions}>
            {onReject && <ActionButton className={styles.pauseRejectButton} disabled={isSubmitting || !note.trim()} iconName="Cancel" label="Từ chối" loading={isSubmitting} onClick={() => void submit("reject")} variant="ghost" />}
            {onApprove && <ActionButton disabled={isSubmitting} iconName="Completed" label="Đồng ý" loading={isSubmitting} onClick={() => void submit("approve")} variant="full" />}
          </div>
        </div>
      </div>
      <div className={styles.stickyFooter}>
        <ActionButton disabled={isSubmitting} iconName="Cancel" label="Quay lại" onClick={onBack} variant="ghost" />
      </div>
    </div>
  );
};
