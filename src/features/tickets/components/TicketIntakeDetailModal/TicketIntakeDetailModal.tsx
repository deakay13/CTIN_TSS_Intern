import * as React from "react";
import { Icon } from "@fluentui/react";

import ActionButton from "@core/ui/buttons/ActionButton";
import InlineAlert from "@core/ui/InlineAlert/InlineAlert";
import SidePanel from "@core/ui/SidePanel/SidePanel";

import type { IIntakeRequest } from "../../models/IIntakeRequest";
import styles from "./TicketIntakeDetailModal.module.scss";

export interface ITicketIntakeDetailModalProps {
  isOpen: boolean;
  onClose(): void;
  item?: IIntakeRequest;
  onCreateTicket?(item: IIntakeRequest): void;
  onOpenConvert?(item: IIntakeRequest): void;
  onOpenReject?(item: IIntakeRequest): void;
  onAcknowledge?(id: number): void;
}

export const TicketIntakeDetailModal: React.FC<ITicketIntakeDetailModalProps> = ({
  isOpen,
  onClose,
  item,
  onCreateTicket,
  onOpenConvert,
  onOpenReject,
  onAcknowledge,
}) => {
  if (!item) return null;

  const footerActions = (
    <div className={styles.footerButtons}>
      {onOpenConvert && item.status !== "Converted" && item.status !== "Rejected" && (
        <ActionButton
          iconName="Ticket"
          label="Chuyển đổi Ticket"
          variant="full"
          onClick={() => {
            onOpenConvert(item);
            onClose();
          }}
        />
      )}

      {onCreateTicket && !onOpenConvert && (
        <ActionButton
          iconName="Add"
          label="Tạo phiếu"
          variant="full"
          onClick={() => {
            onCreateTicket(item);
            onClose();
          }}
        />
      )}

      {onOpenReject && item.status !== "Converted" && item.status !== "Rejected" && (
        <ActionButton
          iconName="Delete"
          label="Từ chối / Trùng lặp"
          variant="ghost"
          onClick={() => {
            onOpenReject(item);
            onClose();
          }}
        />
      )}

      {item.status === "New" && onAcknowledge && (
        <ActionButton
          iconName="CheckMark"
          label="Xác nhận phiếu"
          variant="ghost"
          className={styles.acknowledgeBtn}
          onClick={() => {
            onAcknowledge(item.id);
            onClose();
          }}
        />
      )}
    </div>
  );

  return (
    <SidePanel
      isOpen={isOpen}
      onClose={onClose}
      title={`Chi tiết Yêu cầu ${item.requestNumber}`}
      headerIcon="Message"
      width="medium"
      footer={footerActions}
    >
      <div className={styles.detailContainer}>
        {item.status === "Converted" && (
          <div className={styles.alertSection}>
            <InlineAlert
              type="success"
              message={`Yêu cầu này đã được chuyển đổi thành Phiếu HTKT chính thức (${item.convertedTicketId || "TK-2026-xxx"}).`}
            />
          </div>
        )}

        {item.status === "Rejected" && (
          <div className={styles.alertSection}>
            <InlineAlert
              type="error"
              message={`Yêu cầu đã bị từ chối / đánh dấu trùng lặp. Lý do: ${item.rejectReason || "Không tiếp nhận"}`}
            />
          </div>
        )}

        {item.alerts && item.alerts.length > 0 && (
          <div className={styles.alertSection}>
            {item.alerts.map((alert, idx) => (
              <InlineAlert key={idx} type="warning" message={alert} />
            ))}
          </div>
        )}

        <div className={styles.metaBox}>
          <div className={styles.metaItem}>
            <span className={styles.metaLabel}>Kênh tiếp nhận:</span>
            <span className={styles.metaValue}><strong>{item.source}</strong></span>
          </div>
          <div className={styles.metaItem}>
            <span className={styles.metaLabel}>Mức độ:</span>
            <span className={styles.metaValue}>{item.severity || "Medium"}</span>
          </div>
          <div className={styles.metaItem}>
            <span className={styles.metaLabel}>Thời gian gửi:</span>
            <span className={styles.metaValue}>{new Date(item.receivedAt).toLocaleString("vi-VN")}</span>
          </div>
          <div className={styles.metaItem}>
            <span className={styles.metaLabel}>Trạng thái:</span>
            <span className={styles.metaValue}><strong>{item.status}</strong></span>
          </div>
        </div>

        <div className={styles.section}>
          <h4 className={styles.sectionTitle}>Thông tin người gửi</h4>
          <div className={styles.infoRow}>
            <Icon iconName="Contact" className={styles.icon} />
            <span>{item.senderName}</span>
          </div>
          <div className={styles.infoRow}>
            <Icon iconName="Mail" className={styles.icon} />
            <a href={`mailto:${item.senderEmail}`}>{item.senderEmail}</a>
          </div>
          {item.senderPhone && (
            <div className={styles.infoRow}>
              <Icon iconName="Phone" className={styles.icon} />
              <a href={`tel:${item.senderPhone}`}>{item.senderPhone}</a>
            </div>
          )}
        </div>

        <div className={styles.section}>
          <h4 className={styles.sectionTitle}>Nội dung yêu cầu</h4>
          <h3 className={styles.subject}>{item.subject}</h3>
          <div className={styles.contentBody}>{item.content}</div>
        </div>

        {item.attachments && item.attachments.length > 0 && (
          <div className={styles.section}>
            <h4 className={styles.sectionTitle}>Tệp đính kèm ({item.attachments.length})</h4>
            <ul className={styles.attachmentList}>
              {item.attachments.map((att) => (
                <li key={att.id} className={styles.attachmentItem}>
                  <Icon iconName="Attach" className={styles.attIcon} />
                  <a href={att.fileUrl} target="_blank" rel="noopener noreferrer">
                    {att.fileName}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </SidePanel>
  );
};
