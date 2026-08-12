import * as React from "react";
import { toTicketUserMessage } from "../../viewmodels/ticketUserMessage";

import { ActionButton } from "@core/ui/buttons";
import type { ITicket } from "../../models/ITicket";
import styles from "./TicketActionPanel.module.scss";

export interface ITicketWorklogFormProps {
  ticket: ITicket;
  onBack(): void;
  onSubmit(ticketId: number, content: string, durationMinutes: number, expectedVersion?: string): Promise<void> | void;
  onSuccess(message: string): void;
  onError(message: string): void;
}

export const TicketWorklogForm: React.FC<ITicketWorklogFormProps> = ({
  ticket,
  onBack,
  onSubmit,
  onSuccess,
  onError,
}) => {
  const [content, setContent] = React.useState("");
  const [duration, setDuration] = React.useState("");
  const [validationError, setValidationError] = React.useState<string | undefined>();
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const handleSubmit = async (): Promise<void> => {
    const durationMinutes = Number(duration);
    if (!content.trim()) {
      setValidationError("Vui lòng nhập nội dung nhật ký xử lý.");
      return;
    }
    if (!Number.isFinite(durationMinutes) || durationMinutes < 0) {
      setValidationError("Thời lượng xử lý phải là số phút hợp lệ.");
      return;
    }

    setValidationError(undefined);
    setIsSubmitting(true);
    try {
      await onSubmit(ticket.id, content.trim(), durationMinutes, ticket.version);
      onSuccess("Đã ghi nhận nhật ký xử lý.");
    } catch (error) {
      onError(toTicketUserMessage(error, "Không thể ghi nhận nhật ký xử lý."));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className={styles.formBox}>
      <h4>Ghi nhận nhật ký xử lý</h4>
      <div className={styles.fieldBlock}>
        <label className={styles.fieldLabel} htmlFor="ticket-worklog-content">
          Nội dung xử lý <b aria-hidden="true">*</b>
        </label>
        <textarea
          className={styles.textArea}
          disabled={isSubmitting}
          id="ticket-worklog-content"
          onChange={(event) => setContent(event.target.value)}
          placeholder="Nhập công việc đã thực hiện..."
          rows={5}
          value={content}
        />
      </div>
      <div className={styles.fieldBlock}>
        <label className={styles.fieldLabel} htmlFor="ticket-worklog-duration">
          Thời lượng (phút) <b aria-hidden="true">*</b>
        </label>
        <input
          className={styles.textInput}
          disabled={isSubmitting}
          id="ticket-worklog-duration"
          min={0}
          onChange={(event) => setDuration(event.target.value)}
          placeholder="Ví dụ: 30"
          type="number"
          value={duration}
        />
      </div>
      {validationError && <p className={styles.validationError} role="alert">{validationError}</p>}
      <div className={styles.stickyFooter}>
        <ActionButton disabled={isSubmitting} iconName="Cancel" label="Quay lại" onClick={onBack} variant="ghost" />
        <ActionButton
          disabled={isSubmitting}
          iconName="AddNotes"
          label={isSubmitting ? "Đang lưu..." : "Ghi nhận nhật ký xử lý"}
          loading={isSubmitting}
          onClick={() => void handleSubmit()}
          variant="full"
        />
      </div>
    </div>
  );
};
