import * as React from "react";
import { Icon } from "@fluentui/react";
import type { IIntakeNotificationItem, IIntakeRequest } from "../../models/IIntakeRequest";
import styles from "./IntakeTaskCard.module.scss";

export interface IIntakeTaskCardProps {
  item: IIntakeNotificationItem;
  onOpenDetail?: (item: IIntakeRequest) => void;
  onOpenEdit?: (item: IIntakeRequest) => void;
  onOpenReply?: (item: IIntakeRequest) => void;
}

export const IntakeTaskCard: React.FC<IIntakeTaskCardProps> = ({
  item,
  onOpenDetail,
  onOpenEdit,
  onOpenReply,
}) => {
  const { intakeCode, source, subject, type, description, receivedAt, rawItem } = item;

  const typeClass =
    type === "urgent"
      ? styles.urgent
      : type === "incomplete"
      ? styles.incomplete
      : styles.unreplied;

  const descClass =
    type === "urgent"
      ? styles.descUrgent
      : type === "incomplete"
      ? styles.descIncomplete
      : styles.descUnreplied;

  const descIconName =
    type === "urgent" ? "Warning" : type === "incomplete" ? "Info" : "MailAlert";

  const formatRelativeTime = (dateStr?: string) => {
    if (!dateStr) return "";
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return "";
      const diffMinutes = Math.floor((Date.now() - d.getTime()) / (1000 * 60));
      if (diffMinutes < 1) return "Vừa xong";
      if (diffMinutes < 60) return `${diffMinutes} phút trước`;
      const diffHours = Math.floor(diffMinutes / 60);
      if (diffHours < 24) return `${diffHours} giờ trước`;
      return d.toLocaleDateString("vi-VN");
    } catch {
      return "";
    }
  };

  const handleSubjectKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onOpenDetail?.(rawItem);
    }
  };

  return (
    <div className={`${styles.taskCard} ${typeClass}`}>
      <div className={styles.headerRow}>
        <div className={styles.tagGroup}>
          <span className={styles.codeTag}>{intakeCode}</span>
          <span className={styles.sourceTag}>• {source}</span>
        </div>
        {receivedAt && <span className={styles.timeText}>{formatRelativeTime(receivedAt)}</span>}
      </div>

      <div
        className={styles.subjectText}
        onClick={() => onOpenDetail?.(rawItem)}
        onKeyDown={handleSubjectKeyDown}
        title={subject}
        role="button"
        tabIndex={0}
      >
        {subject}
      </div>

      <div className={`${styles.descRow} ${descClass}`}>
        <Icon iconName={descIconName} className={styles.descIcon} />
        <span>{description}</span>
      </div>

      <div className={styles.actionRow}>
        {type === "unreplied" && onOpenReply && (
          <button
            type="button"
            className={styles.primaryActionBtn}
            onClick={() => onOpenReply(rawItem)}
          >
            <Icon iconName="MailSend" />
            Phản hồi ngay
          </button>
        )}
        {type === "incomplete" && onOpenEdit && (
          <button
            type="button"
            className={styles.primaryActionBtn}
            onClick={() => onOpenEdit(rawItem)}
          >
            <Icon iconName="Edit" />
            Bổ sung
          </button>
        )}
        {type === "urgent" && onOpenDetail && (
          <button
            type="button"
            className={styles.primaryActionBtn}
            onClick={() => onOpenDetail(rawItem)}
          >
            <Icon iconName="LightningBolt" />
            Tiếp nhận ngay
          </button>
        )}
        {onOpenDetail && (
          <button
            type="button"
            className={styles.ghostActionBtn}
            onClick={() => onOpenDetail(rawItem)}
          >
            Chi tiết ↗
          </button>
        )}
      </div>
    </div>
  );
};

export default IntakeTaskCard;
