import * as React from "react";
import { ActionButton } from "@core/ui/buttons";
import { DropdownField } from "@core/ui/fields";
import type { TicketStatus } from "@features/supportCore";
import { getAllowedTicketTransitions } from "@features/tickets";
import type { ITicket } from "../../models/ITicket";
import styles from "./TicketActionPanel.module.scss";

export interface ITicketStatusChangeFormProps {
  ticket: ITicket;
  onBack(): void;
  onChangeStatus?(ticketId: number | string, status: any): Promise<void> | void;
  onStatusChange?(ticketId: number | string, nextStatus: TicketStatus, note?: string): Promise<void> | void;
  onSuccess(message: string): void;
  onError(message: string): void;
}

export const TicketStatusChangeForm: React.FC<ITicketStatusChangeFormProps> = ({
  ticket,
  onBack,
  onChangeStatus,
  onStatusChange,
  onSuccess,
  onError,
}) => {
  const [nextStatus, setNextStatus] = React.useState<TicketStatus | "">("");
  const [statusNote, setStatusNote] = React.useState("");
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const allowedTransitions = getAllowedTicketTransitions(ticket.status as TicketStatus);

  const handleSubmit = async (): Promise<void> => {
    if (!nextStatus) return;
    setIsSubmitting(true);
    try {
      if (onStatusChange) {
        await onStatusChange(ticket.id, nextStatus as TicketStatus, statusNote);
      } else if (onChangeStatus) {
        await onChangeStatus(ticket.id, nextStatus as TicketStatus);
      }
      onSuccess("Cập nhật trạng thái thành công.");
    } catch (err) {
      onError(err instanceof Error ? err.message : "Không thể cập nhật trạng thái.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className={styles.formBox}>
      <h4>Cập nhật trạng thái</h4>
      <DropdownField
        disabled={isSubmitting}
        label="Trạng thái tiếp theo"
        onChange={(val) => setNextStatus(val as TicketStatus)}
        options={allowedTransitions.map((st) => ({ value: st, label: st }))}
        placeholder="Chọn trạng thái mới..."
        required
        value={nextStatus}
      />
      <div className={styles.fieldBlock}>
        <label className={styles.fieldLabel}>Ghi chú cập nhật</label>
        <input
          className={styles.textInput}
          disabled={isSubmitting}
          onChange={(e) => setStatusNote(e.target.value)}
          placeholder="Nhập ghi chú cho lượt chuyển trạng thái này..."
          type="text"
          value={statusNote}
        />
      </div>
      <div className={styles.stickyFooter}>
        <ActionButton iconName="Cancel" label="Quay lại" onClick={onBack} variant="ghost" />
        <ActionButton
          disabled={isSubmitting || !nextStatus}
          iconName="Sync"
          label={isSubmitting ? "Đang xử lý..." : "Cập nhật trạng thái"}
          loading={isSubmitting}
          onClick={() => void handleSubmit()}
          variant="full"
        />
      </div>
    </div>
  );
};
