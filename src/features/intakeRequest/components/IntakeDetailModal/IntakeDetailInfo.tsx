import * as React from "react";
import { Icon } from "@fluentui/react";
import type { IIntakeRequest } from "../../models/IIntakeRequest";
import styles from "./IntakeDetailModal.module.scss";

export interface IIntakeDetailInfoProps {
  item: IIntakeRequest;
  onPreviewImage?: (url: string) => void;
}

export const IntakeDetailInfo: React.FC<IIntakeDetailInfoProps> = ({ item }) => {
  return (
    <div className={styles.detailContainer}>
      <div className={styles.metaBox}>
        <div className={styles.metaItem}>
          <span className={styles.metaLabel} style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            <Icon iconName="Telemarketer" style={{ fontSize: 14, color: "#0078d4" }} /> KÊNH TIẾP NHẬN:
          </span>
          <span className={styles.metaValue}><strong>{item.source}</strong></span>
        </div>
        <div className={styles.metaItem}>
          <span className={styles.metaLabel} style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            <Icon iconName="SkypeCircleCheck" style={{ fontSize: 14, color: "#0078d4" }} /> TRẠNG THÁI:
          </span>
          <span className={styles.metaValue}><strong>{item.status}</strong></span>
        </div>
        <div className={`${styles.metaItem} ${styles.metaItemFull}`}>
          <span className={styles.metaLabel} style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            <Icon iconName="Clock" style={{ fontSize: 14, color: "#0078d4" }} /> THỜI GIAN TIẾP NHẬN:
          </span>
          <span className={styles.metaValue}>{new Date(item.receivedAt).toLocaleString("vi-VN")}</span>
        </div>
        <div className={`${styles.metaItem} ${styles.metaItemFull}`}>
          <span className={styles.metaLabel} style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            <Icon iconName="Ticket" style={{ fontSize: 14, color: "#0078d4" }} /> MÃ TICKET ĐÃ CHUYỂN ĐỔI:
          </span>
          <span className={styles.metaValue}>
            {item.confirmedTicketId ? <strong>{item.convertedTicketId || `TK-2026-${String(item.confirmedTicketId).padStart(3, "0")}`}</strong> : <em style={{ color: "#a19f9d" }}>Chưa chuyển đổi</em>}
          </span>
        </div>
      </div>

      <div className={styles.section}>
        <h4 className={styles.sectionTitle}>Thông tin người gửi</h4>
        <div className={styles.infoRow}>
          <Icon iconName="Contact" className={styles.icon} />
          <span>
            {item.senderName && item.senderName.includes("@")
              ? item.senderName.split("@")[0].trim()
              : item.senderName}
          </span>
        </div>
        {item.senderEmail && (
          <div className={styles.infoRow}>
            <Icon iconName="Mail" className={styles.icon} />
            <a href={`mailto:${item.senderEmail}`}>{item.senderEmail}</a>
          </div>
        )}
        <div className={styles.infoRow}>
          <Icon iconName="Phone" className={styles.icon} />
          {item.senderPhone ? (
            <a href={`tel:${item.senderPhone}`}>{item.senderPhone}</a>
          ) : (
            <em style={{ color: "#a19f9d" }}>Chưa có số điện thoại</em>
          )}
        </div>
      </div>

      <div className={styles.section}>
        <h4 className={styles.sectionTitle}>Nội dung yêu cầu tiếp nhận</h4>
        <div className={styles.fieldBlock}>
          <span className={styles.fieldSubLabel}>Tiêu đề:</span>
          <h3 className={styles.subject}>{item.subject}</h3>
        </div>
        <div className={styles.fieldBlock}>
          <span className={styles.fieldSubLabel}>Nội dung chi tiết:</span>
          <div className={styles.contentBody}>{item.content || item.bodyOriginal}</div>
        </div>
      </div>

      {item.attachments && item.attachments.length > 0 && (
        <div className={styles.section}>
          <h4 className={styles.sectionTitle}>Tệp đính kèm ({item.attachments.length})</h4>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
            {item.attachments.map((att, idx) => (
              <div key={idx} style={{ display: "flex", alignItems: "center", gap: "6px", background: "#f3f2f1", padding: "4px 8px", borderRadius: "4px", fontSize: "12px" }}>
                <Icon iconName="Attach" />
                <a href={att.fileUrl} target="_blank" rel="noopener noreferrer">{att.fileName}</a>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
