import * as React from "react";
import { toTicketUserMessage } from "../../viewmodels/ticketUserMessage";

import { ActionButton } from "@core/ui/buttons";
import { ConfirmDialog } from "@core/ui/fields";
import type { ITicket } from "../../models/ITicket";
import styles from "./TicketActionPanel.module.scss";

export interface ITicketReasonActionFormProps {
  ticket: ITicket;
  title: string;
  submitLabel: string;
  placeholder: string;
  reasonRequired?: boolean;
  onBack(): void;
  onSubmit(ticketId: number, reason: string, expectedVersion?: string): Promise<void> | void;
  onSuccess(message: string): void;
  onError(message: string): void;
}

export const TicketReasonActionForm: React.FC<ITicketReasonActionFormProps> = ({
  ticket,
  title,
  submitLabel,
  placeholder,
  reasonRequired = true,
  onBack,
  onSubmit,
  onSuccess,
  onError,
}) => {
  const [reason, setReason] = React.useState("");
  const [isConfirmOpen, setIsConfirmOpen] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const handleSubmit = async (): Promise<void> => {
    if (reasonRequired && !reason.trim()) return;
    setIsSubmitting(true);
    try {
      await onSubmit(ticket.id, reason.trim(), ticket.version);
      setIsConfirmOpen(false);
      onSuccess(`${submitLabel} thành công.`);
    } catch (error) {
      onError(toTicketUserMessage(error, `Không thể ${submitLabel.toLowerCase()}.`));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className={styles.formBox}>
      <h4>{title}</h4>
      <div className={styles.fieldBlock}>
        <label className={styles.fieldLabel}>
          Lý do / Ghi chú{reasonRequired ? <b aria-hidden="true"> *</b> : ""}
        </label>
        <input
          className={styles.textInput}
          disabled={isSubmitting}
          onChange={(event) => setReason(event.target.value)}
          placeholder={placeholder}
          type="text"
          value={reason}
        />
      </div>
      <div className={styles.stickyFooter}>
        <ActionButton disabled={isSubmitting} iconName="Cancel" label="Quay lại" onClick={onBack} variant="ghost" />
        <ActionButton
          disabled={isSubmitting || (reasonRequired && !reason.trim())}
          iconName="Completed"
          label={isSubmitting ? "Đang xử lý..." : submitLabel}
          loading={isSubmitting}
          onClick={() => setIsConfirmOpen(true)}
          variant="full"
        />
      </div>
      <ConfirmDialog
        open={isConfirmOpen}
        title={`Xác nhận ${submitLabel.toLowerCase()}`}
        subText={`Bạn có chắc muốn ${submitLabel.toLowerCase()} Ticket ${ticket.ticketNumber || `#${ticket.id}`}?`}
        onConfirm={() => void handleSubmit()}
        onCancel={() => setIsConfirmOpen(false)}
      />
    </div>
  );
};
