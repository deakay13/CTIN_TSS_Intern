import * as React from "react";

import { ActionButton } from "@core/ui/buttons";
import type { ITicketWorklogInput, IWorklogLink, IWorklogAttachmentInput } from "../../contracts/ITicketContracts";
import { toTicketUserMessage } from "../../viewmodels/ticketUserMessage";
import styles from "../../styles/TicketActionPanel.module.scss";
import {
  TICKET_ATTACHMENT_ACCEPT,
  validateTicketAttachment,
} from "../../services/policies/TicketAttachmentPolicy";

export interface ITicketWorklogCorrectionFormProps {
  initialContent: string;
  initialDurationMinutes: number;
  initialLinks?: readonly IWorklogLink[];
  onCancel(): void;
  onSubmit(input: ITicketWorklogInput, reason: string): Promise<string | void> | string | void;
}

export const TicketWorklogCorrectionForm: React.FC<ITicketWorklogCorrectionFormProps> = ({
  initialContent,
  initialDurationMinutes,
  initialLinks = [],
  onCancel,
  onSubmit,
}) => {
  const [content, setContent] = React.useState(initialContent);
  const [duration, setDuration] = React.useState(String(initialDurationMinutes));
  const [reason, setReason] = React.useState("");
  const [linkUrl, setLinkUrl] = React.useState("");
  const [linkLabel, setLinkLabel] = React.useState("");
  const [links, setLinks] = React.useState<readonly IWorklogLink[]>(initialLinks);
  const [attachments, setAttachments] = React.useState<readonly IWorklogAttachmentInput[]>([]);
  const [error, setError] = React.useState<string>();
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const idempotencyKeyRef = React.useRef(`worklog-correction:${Date.now()}`);

  const submit = async (): Promise<void> => {
    const durationMinutes = Number(duration);
    if (!content.trim() || !Number.isFinite(durationMinutes) || durationMinutes < 0 || !reason.trim()) {
      setError("Nội dung, thời lượng và lý do correction là bắt buộc.");
      return;
    }
    setError(undefined);
    setIsSubmitting(true);
    try {
      const warning = await onSubmit({
        content: content.trim(),
        durationMinutes,
        links,
        attachments,
        idempotencyKey: idempotencyKeyRef.current,
      }, reason.trim());
      if (warning) setError(warning);
    } catch (submitError) {
      setError(toTicketUserMessage(submitError, "Không thể correction Worklog."));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className={styles.formBox} style={{ marginTop: 12 }}>
      <h4>Correction Worklog</h4>
      <div className={styles.fieldBlock}>
        <label className={styles.fieldLabel} htmlFor="ticket-worklog-correction-content">Nội dung</label>
        <textarea className={styles.textArea} disabled={isSubmitting} id="ticket-worklog-correction-content" onChange={(event) => setContent(event.target.value)} rows={4} value={content} />
      </div>
      <div className={styles.fieldBlock}>
        <label className={styles.fieldLabel} htmlFor="ticket-worklog-correction-duration">Thời lượng (phút)</label>
        <input className={styles.textInput} disabled={isSubmitting} id="ticket-worklog-correction-duration" min={0} onChange={(event) => setDuration(event.target.value)} type="number" value={duration} />
      </div>
      <div className={styles.fieldBlock}>
        <label className={styles.fieldLabel} htmlFor="ticket-worklog-correction-reason">Lý do correction <b aria-hidden="true">*</b></label>
        <textarea className={styles.textArea} disabled={isSubmitting} id="ticket-worklog-correction-reason" onChange={(event) => setReason(event.target.value)} rows={3} value={reason} />
      </div>
      <div className={styles.fieldBlock}>
        <label className={styles.fieldLabel} htmlFor="ticket-worklog-correction-file">Tệp đính kèm</label>
        <input
          accept={TICKET_ATTACHMENT_ACCEPT}
          disabled={isSubmitting}
          id="ticket-worklog-correction-file"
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
            })).map((file) => ({ name: file.name, file, size: file.size, contentType: file.type }));
            if (invalid.length > 0) setError(`${invalid.length} tệp không hợp lệ (tên, loại hoặc kích thước tối đa 10 MB).`);
            setAttachments((current) => [...current, ...selected]);
            event.currentTarget.value = "";
          }}
          type="file"
        />
        {attachments.length > 0 && <ul style={{ margin: "8px 0 0", paddingLeft: 20 }}>{attachments.map((attachment, index) => <li key={`${attachment.name}-${index}`}>{attachment.name} <button type="button" disabled={isSubmitting} onClick={() => setAttachments((current) => current.filter((_, itemIndex) => itemIndex !== index))}>Bỏ</button></li>)}</ul>}
      </div>
      <div className={styles.fieldBlock}>
        <label className={styles.fieldLabel} htmlFor="ticket-worklog-correction-link">Liên kết tham chiếu</label>
        <div style={{ display: "grid", gap: 8 }}>
          <input className={styles.textInput} disabled={isSubmitting} id="ticket-worklog-correction-link" onChange={(event) => setLinkUrl(event.target.value)} placeholder="https://..." value={linkUrl} />
          <input className={styles.textInput} disabled={isSubmitting} aria-label="Nhãn liên kết correction" onChange={(event) => setLinkLabel(event.target.value)} placeholder="Nhãn liên kết (không bắt buộc)" value={linkLabel} />
          <ActionButton disabled={isSubmitting || !linkUrl.trim()} iconName="Link" label="Thêm" onClick={() => { if (isAllowedWorklogUrl(linkUrl.trim())) { setLinks((current) => [...current, { url: linkUrl.trim(), label: linkLabel.trim() || undefined }]); setLinkUrl(""); setLinkLabel(""); setError(undefined); } else setError("Liên kết phải là địa chỉ http:// hoặc https:// hợp lệ."); }} size="small" variant="ghost" />
        </div>
        {links.length > 0 && <ul style={{ margin: "8px 0 0", paddingLeft: 20 }}>{links.map((link, index) => <li key={`${link.url}-${index}`}><a href={link.url} rel="noreferrer" target="_blank">{link.url}</a></li>)}</ul>}
      </div>
      {error && <p className={styles.validationError} role="alert">{error}</p>}
      <div className={styles.stickyFooter}>
        <ActionButton disabled={isSubmitting} iconName="Cancel" label="Hủy" onClick={onCancel} variant="ghost" />
        <ActionButton disabled={isSubmitting} iconName="Save" label={isSubmitting ? "Đang lưu..." : "Lưu correction"} loading={isSubmitting} onClick={() => void submit()} variant="full" />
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
