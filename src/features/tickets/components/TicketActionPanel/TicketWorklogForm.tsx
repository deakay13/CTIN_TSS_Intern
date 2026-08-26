import * as React from "react";
import { toTicketUserMessage } from "../../viewmodels/ticketUserMessage";

import { ActionButton } from "@core/ui/buttons";
import type { ITicket } from "../../models/ITicket";
import type { ITicketWorklogInput, IWorklogLink, IWorklogAttachmentInput } from "../../contracts/ITicketContracts";
import styles from "../../styles/TicketActionPanel.module.scss";
import {
  TICKET_ATTACHMENT_ACCEPT,
  validateTicketAttachment,
} from "../../services/policies/TicketAttachmentPolicy";

export interface ITicketWorklogFormProps {
  ticket: ITicket;
  onBack(): void;
  onSubmit(ticketId: number, input: ITicketWorklogInput, expectedVersion?: string): Promise<string | void> | string | void;
  onSuccess(message: string): void;
  onWarning(message: string): void;
  onError(message: string): void;
}

export const TicketWorklogForm: React.FC<ITicketWorklogFormProps> = ({
  ticket,
  onBack,
  onSubmit,
  onSuccess,
  onWarning,
  onError,
}) => {
  const [content, setContent] = React.useState("");
  const [duration, setDuration] = React.useState("");
  const [linkUrl, setLinkUrl] = React.useState("");
  const [linkLabel, setLinkLabel] = React.useState("");
  const [links, setLinks] = React.useState<readonly IWorklogLink[]>([]);
  const [attachments, setAttachments] = React.useState<readonly IWorklogAttachmentInput[]>([]);
  const [validationError, setValidationError] = React.useState<string | undefined>();
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const idempotencyKeyRef = React.useRef(`worklog:${ticket.id}:${Date.now()}`);

  const addLink = (): void => {
    const url = linkUrl.trim();
    if (!isAllowedWorklogUrl(url)) {
      setValidationError("Liên kết Worklog phải bắt đầu bằng http:// hoặc https://.");
      return;
    }
    setLinks((current) => [...current, { url, label: linkLabel.trim() || undefined }]);
    setLinkUrl("");
    setLinkLabel("");
    setValidationError(undefined);
  };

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
      const warning = await onSubmit(ticket.id, {
        content: content.trim(),
        durationMinutes,
        links,
        attachments,
        idempotencyKey: idempotencyKeyRef.current,
      }, ticket.version);
      if (warning) onWarning(`Đã ghi nhận nhật ký xử lý. ${warning}`);
      else onSuccess("Đã ghi nhận nhật ký xử lý.");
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
        <label className={styles.fieldLabel} htmlFor="ticket-worklog-file">Tệp đính kèm</label>
        <input
          accept={TICKET_ATTACHMENT_ACCEPT}
          disabled={isSubmitting}
          id="ticket-worklog-file"
          multiple
          onChange={(event) => {
            const selectedFiles = Array.from(event.target.files || []);
            const invalid = selectedFiles.filter((file) => Boolean(validateTicketAttachment({
              name: file.name,
              file,
              size: file.size,
              contentType: file.type,
            })));
            const selected = selectedFiles.filter((file) => !validateTicketAttachment({
              name: file.name,
              file,
              size: file.size,
              contentType: file.type,
            })).map((file) => ({
              name: file.name,
              file,
              size: file.size,
              contentType: file.type,
            }));
            if (invalid.length > 0) setValidationError(`${invalid.length} tệp không hợp lệ (tên, loại hoặc kích thước tối đa 10 MB).`);
            setAttachments((current) => [...current, ...selected]);
            event.currentTarget.value = "";
          }}
          type="file"
        />
        {attachments.length > 0 && <ul aria-label="Tệp Worklog đã chọn" style={{ margin: "8px 0 0", paddingLeft: 20 }}>
          {attachments.map((attachment, index) => <li key={`${attachment.name}-${attachment.size || 0}-${index}`}>
            {attachment.name} ({attachment.size || 0} bytes) <button type="button" disabled={isSubmitting} onClick={() => setAttachments((current) => current.filter((_, itemIndex) => itemIndex !== index))}>Bỏ</button>
          </li>)}
        </ul>}
      </div>
      <div className={styles.fieldBlock}>
        <label className={styles.fieldLabel} htmlFor="ticket-worklog-link">Liên kết tham chiếu</label>
        <div style={{ display: "grid", gap: 8 }}>
          <input className={styles.textInput} disabled={isSubmitting} id="ticket-worklog-link" onChange={(event) => setLinkUrl(event.target.value)} placeholder="https://..." value={linkUrl} />
          <input className={styles.textInput} disabled={isSubmitting} aria-label="Nhãn liên kết Worklog" onChange={(event) => setLinkLabel(event.target.value)} placeholder="Nhãn liên kết (không bắt buộc)" value={linkLabel} />
          <ActionButton disabled={isSubmitting || !linkUrl.trim()} iconName="Link" label="Thêm liên kết" onClick={addLink} size="small" variant="ghost" />
        </div>
        {links.length > 0 && <ul aria-label="Liên kết Worklog đã chọn" style={{ margin: "8px 0 0", paddingLeft: 20 }}>
          {links.map((link, index) => <li key={`${link.url}-${index}`}><a href={link.url} rel="noreferrer" target="_blank">{link.label || link.url}</a> <button type="button" disabled={isSubmitting} onClick={() => setLinks((current) => current.filter((_, itemIndex) => itemIndex !== index))}>Bỏ</button></li>)}
        </ul>}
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

function isAllowedWorklogUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return (parsed.protocol === "http:" || parsed.protocol === "https:") && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}
