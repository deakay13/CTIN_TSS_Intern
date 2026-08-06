import * as React from "react";
import { ActionButton } from "@core/ui/buttons";
import type { ITicket } from "../../models/ITicket";
import styles from "./TicketActionPanel.module.scss";

export interface ITicketResolveFormProps {
  ticket: ITicket;
  onBack(): void;
  onResolve?(ticketId: number | string, summary: string, rootCauseCode?: string, expectedVersion?: string): Promise<void> | void;
  onSuccess(message: string): void;
  onError(message: string): void;
}

export const TicketResolveForm: React.FC<ITicketResolveFormProps> = ({
  ticket,
  onBack,
  onResolve,
  onSuccess,
  onError,
}) => {
  const [resolveSummary, setResolveSummary] = React.useState("");
  const [resolveRootCause, setResolveRootCause] = React.useState("");
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const handleSubmit = async (): Promise<void> => {
    if (!onResolve || !resolveSummary.trim()) return;
    setIsSubmitting(true);
    try {
      await onResolve(ticket.id, resolveSummary, resolveRootCause, ticket.version);
      onSuccess("Đã hoàn tất xử lý Ticket.");
    } catch (err) {
      onError(err instanceof Error ? err.message : "Không thể hoàn tất xử lý Ticket.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className={styles.formBox}>
      <h4>Hoàn tất xử lý</h4>
      <div className={styles.fieldBlock}>
        <label className={styles.fieldLabel}>
          Tóm tắt giải pháp khắc phục <b aria-hidden="true">*</b>
        </label>
        <input
          className={styles.textInput}
          disabled={isSubmitting}
          onChange={(e) => setResolveSummary(e.target.value)}
          placeholder="Nhập chi tiết phương án đã hoàn tất khắc phục..."
          type="text"
          value={resolveSummary}
        />
      </div>
      <div className={styles.fieldBlock}>
        <label className={styles.fieldLabel}>Mã nguyên nhân gốc (Root Cause Code)</label>
        <input
          className={styles.textInput}
          disabled={isSubmitting}
          onChange={(e) => setResolveRootCause(e.target.value)}
          placeholder="Ví dụ: HARDWARE_FAILURE, SOFTWARE_BUG..."
          type="text"
          value={resolveRootCause}
        />
      </div>
      <div className={styles.stickyFooter}>
        <ActionButton iconName="Cancel" label="Quay lại" onClick={onBack} variant="ghost" />
        <ActionButton
          disabled={isSubmitting || !resolveSummary.trim()}
          iconName="CheckMark"
          label={isSubmitting ? "Đang gửi..." : "Xác nhận hoàn tất"}
          loading={isSubmitting}
          onClick={() => void handleSubmit()}
          variant="full"
        />
      </div>
    </div>
  );
};
