import * as React from "react";
import { ActionButton } from "@core/ui/buttons";
import { ConfirmDialog } from "@core/ui/fields";
import type { ITicket } from "../../models/ITicket";
import { toTicketUserMessage } from "../../viewmodels/ticketUserMessage";
import styles from "../../styles/TicketActionPanel.module.scss";

export interface ITicketCloseFormProps {
  ticket: ITicket;
  onBack(): void;
  onCloseTicket?(ticketId: number | string, closureNote: string, expectedVersion?: string): Promise<void> | void;
  onSuccess(message: string): void;
  onError(message: string): void;
}

export const TicketCloseForm: React.FC<ITicketCloseFormProps> = ({
  ticket,
  onBack,
  onCloseTicket,
  onSuccess,
  onError,
}) => {
  const [closeNote, setCloseNote] = React.useState("");
  const [showConfirm, setShowConfirm] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const hasClosureResponse = Number.isInteger(ticket.closureFormResponseId) && (ticket.closureFormResponseId || 0) > 0;

  const handleSubmit = async (): Promise<void> => {
    if (!onCloseTicket) return;
    setIsSubmitting(true);
    try {
      await onCloseTicket(ticket.id, closeNote, ticket.version);
      onSuccess("Đã đóng phiếu yêu cầu.");
      setShowConfirm(false);
    } catch (err) {
      onError(toTicketUserMessage(err, "Không thể đóng phiếu yêu cầu."));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className={styles.formBox}>
      <h4>Đóng phiếu yêu cầu</h4>
      <div className={styles.fieldBlock}>
        <div className={styles.helperText}>
          {hasClosureResponse
            ? `Biểu mẫu đã lưu (phản hồi #${ticket.closureFormResponseId}) và sẽ được kiểm tra lại trước khi đóng.`
            : "Phiếu chưa có phản hồi biểu mẫu FRM hợp lệ. Hãy hoàn tất xử lý trước khi đóng phiếu."}
        </div>
        <label className={styles.fieldLabel}>Ghi chú / Bằng chứng đóng yêu cầu</label>
        <input
          className={styles.textInput}
          disabled={isSubmitting || !hasClosureResponse}
          onChange={(e) => setCloseNote(e.target.value)}
          placeholder="Nhập ghi chú đóng phiếu..."
          type="text"
          value={closeNote}
        />
      </div>
      <div className={styles.stickyFooter}>
        <ActionButton iconName="Cancel" label="Quay lại" onClick={onBack} variant="ghost" />
        <ActionButton
          disabled={isSubmitting || !hasClosureResponse}
          iconName="Lock"
          label="Xác nhận đóng phiếu"
          onClick={() => setShowConfirm(true)}
          variant="full"
        />
      </div>

      <ConfirmDialog
        open={showConfirm}
        title="Xác nhận đóng phiếu"
        subText={`Bạn có chắc muốn đóng phiếu yêu cầu ${ticket.ticketNumber || `#${ticket.id}`}? Hành động này sẽ chuyển phiếu sang trạng thái Đã đóng.`}
        onConfirm={() => void handleSubmit()}
        onCancel={() => setShowConfirm(false)}
      />
    </div>
  );
};
