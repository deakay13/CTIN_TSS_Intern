import * as React from "react";
import { ActionButton } from "@core/ui/buttons";
import { ConfirmDialog } from "@core/ui/fields";
import type { ITicketResolutionContent } from "../../contracts/ITicketContracts";
import type { ITicket } from "../../models/ITicket";
import { toTicketUserMessage } from "../../viewmodels/ticketUserMessage";
import { TicketResolutionContentFields } from "./TicketResolutionContentFields";
import styles from "../../styles/TicketActionPanel.module.scss";

export interface ITicketResolutionContentFormProps {
  ticket: ITicket;
  onBack(): void;
  onSubmit(ticketId: number, content: ITicketResolutionContent, expectedVersion?: string): Promise<void> | void;
  onSuccess(message: string): void;
  onError(message: string): void;
}

export const TicketResolutionContentForm: React.FC<ITicketResolutionContentFormProps> = ({ ticket, onBack, onSubmit, onSuccess, onError }) => {
  const [content, setContent] = React.useState<ITicketResolutionContent>({
    rootCause: ticket.rootCause,
    workaround: ticket.workaround,
    resolution: ticket.resolution,
  });
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [isConfirmOpen, setIsConfirmOpen] = React.useState(false);
  const changed = (content.rootCause || "").trim() !== (ticket.rootCause || "").trim()
    || (content.workaround || "").trim() !== (ticket.workaround || "").trim()
    || (content.resolution || "").trim() !== (ticket.resolution || "").trim();

  const submit = async (): Promise<void> => {
    if (!changed) return;
    setIsSubmitting(true);
    try {
      await onSubmit(ticket.id, content, ticket.version);
      setIsConfirmOpen(false);
      onSuccess("Đã cập nhật nội dung xử lý.");
    } catch (error) {
      onError(toTicketUserMessage(error, "Không thể cập nhật nội dung xử lý."));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className={styles.formBox}>
      <div className={styles.formHeader}>
        <h4>Cập nhật nội dung xử lý</h4>
        {!changed && <div role="status" className={styles.helperText}>Thay đổi ít nhất một trường để lưu.</div>}
      </div>
      <TicketResolutionContentFields value={content} mode="process" disabled={isSubmitting} onChange={setContent} />
      <div className={styles.stickyFooter}>
        <ActionButton iconName="Cancel" label="Quay lại" onClick={onBack} variant="ghost" />
        <ActionButton disabled={!changed || isSubmitting} iconName="Save" label={isSubmitting ? "Đang lưu..." : "Lưu nội dung"} loading={isSubmitting} onClick={() => setIsConfirmOpen(true)} variant="full" />
      </div>
      <ConfirmDialog
        open={isConfirmOpen}
        title="Xác nhận cập nhật nội dung xử lý"
        subText={`Lưu nội dung xử lý cho Ticket ${ticket.ticketNumber || `#${ticket.id}`}?`}
        onConfirm={() => void submit()}
        onCancel={() => setIsConfirmOpen(false)}
      />
    </div>
  );
};
