import * as React from "react";

import { ActionButton } from "@core/ui/buttons";
import { ConfirmDialog } from "@core/ui/fields";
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
  const [confirmAction, setConfirmAction] = React.useState<"approve" | "reject">();
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const request = ticket.slaSnapshot?.pauseRequest;

  const submit = async (): Promise<void> => {
    if (isSubmitting || !confirmAction || (confirmAction === "reject" && !note.trim())) return;
    setIsSubmitting(true);
    try {
      if (confirmAction === "approve") {
        if (!onApprove) throw new Error("Chưa cấu hình thao tác phê duyệt chuyển chờ.");
        await onApprove(ticket.id, note.trim() || undefined, ticket.version);
        onSuccess("Đã phê duyệt chuyển Ticket sang chờ.");
      } else {
        if (!onReject) throw new Error("Chưa cấu hình thao tác từ chối chuyển chờ.");
        await onReject(ticket.id, note.trim(), ticket.version);
        onSuccess("Đã từ chối yêu cầu chuyển Ticket sang chờ.");
      }
    } catch (error) {
      onError(toTicketUserMessage(error, "Không thể xử lý yêu cầu chuyển Ticket sang chờ."));
    } finally {
      setConfirmAction(undefined);
      setIsSubmitting(false);
    }
  };

  return (
    <div className={styles.formBox}>
      <h4>Duyệt chuyển sang chờ</h4>
      <div className={styles.dynamicFormBox}>
        <strong>Yêu cầu đang chờ Team Lead phê duyệt</strong>
        <div className={styles.helperText}>Ticket vẫn ở trạng thái Đang xử lý; SLA chỉ dừng sau khi phê duyệt.</div>
        <div className={styles.helperText}>Lý do: {getWaitingReasonLabel(request?.waitingReason || ticket.waitingReason || "")}</div>
        <div className={styles.helperText}>Người yêu cầu: {request?.requestedBy || "Không xác định"}</div>
        {request?.reason && <div className={styles.helperText}>Ghi chú yêu cầu: {request.reason}</div>}
      </div>
      <div className={styles.fieldBlock}>
        <label className={styles.fieldLabel}>
          Ghi chú phê duyệt / từ chối{confirmAction === "reject" ? <b aria-hidden="true"> *</b> : ""}
        </label>
        <input
          className={styles.textInput}
          disabled={isSubmitting}
          onChange={(event) => setNote(event.target.value)}
          placeholder="Nhập ghi chú xử lý yêu cầu..."
          type="text"
          value={note}
        />
      </div>
      <div className={styles.stickyFooter}>
        <ActionButton disabled={isSubmitting} iconName="Cancel" label="Quay lại" onClick={onBack} variant="ghost" />
        {onReject && <ActionButton disabled={isSubmitting || !note.trim()} iconName="Error" label="Từ chối" onClick={() => setConfirmAction("reject")} variant="ghost" />}
        {onApprove && <ActionButton disabled={isSubmitting} iconName="Completed" label="Phê duyệt" onClick={() => setConfirmAction("approve")} variant="full" />}
      </div>
      <ConfirmDialog
        open={Boolean(confirmAction)}
        title={confirmAction === "reject" ? "Xác nhận từ chối" : "Xác nhận phê duyệt"}
        subText={`Bạn có chắc muốn ${confirmAction === "reject" ? "từ chối" : "phê duyệt"} yêu cầu chuyển Ticket ${ticket.ticketNumber || `#${ticket.id}`} sang chờ?`}
        onConfirm={() => void submit()}
        onCancel={() => setConfirmAction(undefined)}
      />
    </div>
  );
};
