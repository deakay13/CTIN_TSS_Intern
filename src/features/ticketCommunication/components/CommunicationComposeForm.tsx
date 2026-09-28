import * as React from "react";
import { DefaultButton, MessageBar, MessageBarType, PrimaryButton, TextField } from "@fluentui/react";

import type { ICommunicationUploadInput, ITicketCommunicationThread, IVendorCommunicationProfile } from "../contracts/TicketCommunicationContracts";
import styles from "../styles/TicketCommunication.module.scss";
import { useToast } from "@core/ui/Toast";

export interface ICommunicationComposeFormProps {
  readonly thread: ITicketCommunicationThread;
  readonly profile?: IVendorCommunicationProfile;
  readonly requesterEmail?: string;
  readonly sending: boolean;
  readonly notice?: string;
  readonly draft?: ICommunicationComposeDraft;
  readonly onDraftChange?: (draft: ICommunicationComposeDraft) => void;
  readonly onSend: (input: { readonly to: readonly string[]; readonly cc: readonly string[]; readonly subject: string; readonly bodyHtml: string; readonly attachments: readonly ICommunicationUploadInput[] }) => Promise<void>;
}

export interface ICommunicationComposeDraft {
  readonly to: string;
  readonly cc: string;
  readonly subject: string;
  readonly bodyHtml: string;
  readonly attachments: readonly ICommunicationUploadInput[];
}

const split = (value: string): string[] => value.split(/[;,\n]/).map((item) => item.trim()).filter(Boolean);

export const CommunicationComposeForm: React.FC<ICommunicationComposeFormProps> = ({
  thread, profile, requesterEmail, sending, notice, draft, onDraftChange, onSend,
}) => {
  const toast = useToast();
  const defaults = thread.audience === "Vendor" ? profile?.to.map((item) => item.address).join("; ") || "" : requesterEmail || "";
  const defaultCc = thread.audience === "Vendor" ? profile?.cc.map((item) => item.address).join("; ") || "" : "";
  const [to, setTo] = React.useState(defaults);
  const [cc, setCc] = React.useState(defaultCc);
  const [subject, setSubject] = React.useState("");
  const [body, setBody] = React.useState("");
  const [attachments, setAttachments] = React.useState<readonly ICommunicationUploadInput[]>([]);
  const [errors, setErrors] = React.useState<readonly string[]>([]);
  const [confirming, setConfirming] = React.useState(false);

  React.useEffect(() => {
    if (notice) toast.success(notice, { title: "Gửi email thành công" });
  }, [notice, toast]);

  React.useEffect(() => {
    setTo(draft?.to ?? defaults);
    setCc(draft?.cc ?? defaultCc);
    setSubject(draft?.subject ?? "");
    setBody(draft?.bodyHtml ?? "");
    setAttachments(draft?.attachments ?? []);
    setErrors([]);
    setConfirming(false);
  }, [defaultCc, defaults, draft?.attachments, draft?.bodyHtml, draft?.cc, draft?.subject, draft?.to, thread.id]);

  const saveDraft = (change: Partial<ICommunicationComposeDraft>): void => {
    onDraftChange?.({ to, cc, subject, bodyHtml: body, attachments, ...change });
  };

  const validate = (): boolean => {
    const next: string[] = [];
    if (!split(to).length) next.push("Cần nhập ít nhất một người nhận To.");
    if (!subject.trim()) next.push("Cần nhập tiêu đề email.");
    if (!body.trim()) next.push("Cần nhập nội dung email.");
    setErrors(next);
    return next.length === 0;
  };

  const selectFiles = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || []);
    const next = files.map((file, index) => ({
      attachmentKey: `upload-${Date.now()}-${index}`,
      fileName: file.name,
      contentType: file.type,
      size: file.size,
      content: file,
    }));
    setAttachments(next);
    saveDraft({ attachments: next });
  };

  const preview = () => { if (validate()) setConfirming(true); };
  const send = async () => {
    if (!validate()) return;
    await onSend({ to: split(to), cc: split(cc), subject: subject.trim(), bodyHtml: body, attachments });
    setSubject("");
    setBody("");
    setAttachments([]);
    onDraftChange?.({ to, cc, subject: "", bodyHtml: "", attachments: [] });
    setConfirming(false);
  };

  return (
    <section className={styles.compose} aria-label="Soạn email">
      <h4>Soạn email</h4>
      {errors.length > 0 && <MessageBar messageBarType={MessageBarType.error}><strong>Vui lòng kiểm tra:</strong><ul>{errors.map((error) => <li key={error}>{error}</li>)}</ul></MessageBar>}
      {notice && <MessageBar messageBarType={MessageBarType.success}>{notice}</MessageBar>}
      <TextField label="Từ" value={thread.senderMailbox} readOnly />
      <TextField label="Đến" value={to} onChange={(_, value) => { const next = value || ""; setTo(next); saveDraft({ to: next }); setConfirming(false); }} required description="Ngăn cách nhiều địa chỉ bằng dấu chấm phẩy." />
      <TextField label="CC" value={cc} onChange={(_, value) => { const next = value || ""; setCc(next); saveDraft({ cc: next }); setConfirming(false); }} />
      <TextField label="Reply-To" value={(profile?.replyTo || []).map((item) => item.address).join("; ") || thread.senderMailbox} readOnly />
      <TextField label="Mẫu email" value={profile?.templateKey || "Không dùng mẫu"} readOnly />
      <TextField label="Tiêu đề" value={subject} onChange={(_, value) => { const next = value || ""; setSubject(next); saveDraft({ subject: next }); setConfirming(false); }} required />
      <TextField label="Nội dung" value={body} onChange={(_, value) => { const next = value || ""; setBody(next); saveDraft({ bodyHtml: next }); setConfirming(false); }} multiline rows={5} required />
      <label className={styles.fileLabel}>Tệp đính kèm<input type="file" multiple onChange={selectFiles} disabled={sending} /></label>
      {attachments.length > 0 && <div className={styles.meta}>{attachments.map((item) => item.fileName).join(", ")}</div>}
      {confirming && (
        <div className={styles.confirmation} role="status">
          <strong>Xác nhận trước khi gửi</strong>
          <span>Luồng: {thread.audience === "Customer" ? "Khách hàng" : "Hãng"}</span>
          <span>Từ: {thread.senderMailbox}</span>
          <span>Đến: {split(to).join(", ")}</span>
          <span>Tiêu đề: {subject}</span>
        </div>
      )}
      <div className={styles.actions}>
        {!confirming && <PrimaryButton text="Xem trước" onClick={preview} disabled={sending} />}
        {confirming && <PrimaryButton text={sending ? "Đang gửi..." : "Xác nhận gửi"} onClick={() => void send()} disabled={sending} />}
        {confirming && <DefaultButton text="Quay lại chỉnh sửa" onClick={() => setConfirming(false)} disabled={sending} />}
      </div>
    </section>
  );
};
