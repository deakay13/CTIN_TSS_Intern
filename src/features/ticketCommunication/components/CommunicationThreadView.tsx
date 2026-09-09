import * as React from "react";
import { DefaultButton, Icon, Link, MessageBar, MessageBarType, Spinner } from "@fluentui/react";

import type { ITicketCommunicationMessage, ITicketCommunicationThread } from "../contracts/TicketCommunicationContracts";
import styles from "../styles/TicketCommunication.module.scss";

export interface ICommunicationThreadViewProps {
  readonly thread?: ITicketCommunicationThread;
  readonly messages: readonly ITicketCommunicationMessage[];
  readonly loading: boolean;
  readonly error?: string;
  readonly onRetry: () => void;
  readonly canRetryMessage?: boolean;
  readonly retryingMessageKey?: string;
  readonly onRetryMessage?: (messageKey: string) => void;
  readonly reconcilableMessageKeys?: readonly string[];
  readonly reconcilingMessageKey?: string;
  readonly onReconcileMessage?: (messageKey: string) => void;
}

export const CommunicationThreadView: React.FC<ICommunicationThreadViewProps> = ({
  thread, messages, loading, error, onRetry, canRetryMessage, retryingMessageKey, onRetryMessage,
  reconcilableMessageKeys = [], reconcilingMessageKey, onReconcileMessage,
}) => {
  if (!thread) return <div className={styles.emptyState}>Chọn hoặc mở một luồng để xem lịch sử email.</div>;
  if (loading) return <Spinner label="Đang tải lịch sử email..." />;
  if (error) return <MessageBar messageBarType={MessageBarType.error} actions={<Link onClick={onRetry}>Thử lại</Link>}>{error}</MessageBar>;
  if (!messages.length) return <div className={styles.emptyState}>Luồng chưa có email. Bạn có thể soạn email đầu tiên ở bên dưới.</div>;
  return (
    <div className={styles.messageList} role="feed" aria-label="Lịch sử email">
      {messages.map((message) => (
        <article className={styles.messageCard} key={message.messageKey} aria-label={`${message.direction === "Inbound" ? "Email nhận" : "Email gửi"}: ${message.subject}`}>
          <div className={styles.messageHeader}>
            <strong><Icon iconName={message.direction === "Inbound" ? "Inbox" : "Send"} aria-hidden="true" /> {message.subject}</strong>
            <span>{message.direction === "Inbound" ? "Email nhận" : "Email gửi"} · {message.deliveryStatus}</span>
          </div>
          <div className={styles.meta}>Từ: {message.fromAddress}</div>
          <div className={styles.meta}>Đến: {message.to.map((item) => item.address).join(", ")}</div>
          {message.cc.length > 0 && <div className={styles.meta}>CC: {message.cc.map((item) => item.address).join(", ")}</div>}
          <time className={styles.meta} dateTime={message.occurredAt}>{new Date(message.occurredAt).toLocaleString("vi-VN")}</time>
          <p className={styles.bodyPreview}>{message.bodyPreview || "Không có nội dung xem trước."}</p>
          {message.archiveStatus === "Failed" && <MessageBar messageBarType={MessageBarType.warning}>Một phần nội dung lưu trữ chưa sẵn sàng.</MessageBar>}
          {onReconcileMessage && reconcilableMessageKeys.indexOf(message.messageKey) >= 0 && (
            <div className={styles.actions}>
              <DefaultButton
                className={styles.reconcileButton}
                text={reconcilingMessageKey === message.messageKey ? "Đang kiểm tra..." : "Kiểm tra kết quả gửi"}
                iconProps={{ iconName: "Search" }}
                ariaLabel={`Kiểm tra kết quả gửi: ${message.subject}`}
                aria-busy={reconcilingMessageKey === message.messageKey}
                disabled={Boolean(reconcilingMessageKey || retryingMessageKey)}
                onClick={() => onReconcileMessage(message.messageKey)}
              />
            </div>
          )}
          {canRetryMessage && onRetryMessage && message.direction === "Outbound" && (message.deliveryStatus === "Failed" || message.deliveryStatus === "DeadLetter") && (
            <DefaultButton
              text={retryingMessageKey === message.messageKey ? "Đang gửi lại..." : "Gửi lại email"}
              iconProps={{ iconName: "Refresh" }}
              ariaLabel={`Gửi lại email: ${message.subject}`}
              disabled={Boolean(retryingMessageKey || reconcilingMessageKey)}
              onClick={() => onRetryMessage(message.messageKey)}
            />
          )}
          {message.attachments.length > 0 && (
            <ul className={styles.attachmentList} aria-label="Tệp đính kèm">
              {message.attachments.map((file) => <li key={file.attachmentKey}>{file.url ? <Link href={file.url} target="_blank" rel="noopener noreferrer">{file.fileName}</Link> : `${file.fileName} · chưa sẵn sàng`}</li>)}
            </ul>
          )}
        </article>
      ))}
    </div>
  );
};
