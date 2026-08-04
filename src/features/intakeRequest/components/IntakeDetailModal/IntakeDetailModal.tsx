import * as React from "react";
import { Icon } from "@fluentui/react";

import ActionButton from "@core/ui/buttons/ActionButton";
import InlineAlert from "@core/ui/InlineAlert/InlineAlert";
import SidePanel from "@core/ui/SidePanel/SidePanel";

import type { IIntakeRequest } from "../../models/IIntakeRequest";
import styles from "./IntakeDetailModal.module.scss";

import { PowerAutomateEmailService } from "@core/services/PowerAutomateEmailService";

export interface IIntakeDetailModalProps {
  isOpen: boolean;
  onClose(): void;
  item?: IIntakeRequest;
  onCreateTicket?(item: IIntakeRequest): void;
  onOpenConvert?(item: IIntakeRequest): void;
  onOpenReject?(item: IIntakeRequest): void;
  onAcknowledge?(id: number): void;
}

export const IntakeDetailModal: React.FC<IIntakeDetailModalProps> = ({
  isOpen,
  onClose,
  item,
  onCreateTicket,
  onOpenConvert,
  onOpenReject,
  onAcknowledge,
}) => {
  const [isSendingMail, setIsSendingMail] = React.useState(false);
  const [mailStatusMsg, setMailStatusMsg] = React.useState<{ type: "success" | "error"; text: string }>();

  if (!item) return null;

  const handleSendTestMail = async () => {
    if (!item) return;
    setIsSendingMail(true);
    setMailStatusMsg(undefined);
    try {
      const ok = await PowerAutomateEmailService.sendDirectEmail({
        receiver: {
          email: item.senderEmail || "support@ctin.com.vn",
          name: item.senderName,
        },
        subject: `[CTIN-TSS] Tiếp nhận Yêu cầu ${item.requestNumber}: ${item.subject}`,
        emailContent: `
          <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; padding: 16px; border: 1px solid #e1dfdd; border-radius: 8px;">
            <h3 style="color: #0078d4; margin-top: 0;">Kính gửi ${item.senderName},</h3>
            <p>Hệ thống hỗ trợ kỹ thuật CTIN-TSS đã ghi nhận thành công yêu cầu hỗ trợ của Quý khách:</p>
            <table style="border-collapse: collapse; width: 100%; margin: 12px 0;">
              <tr><td style="padding: 6px; border: 1px solid #ddd; background: #f9f9f9;">Mã Yêu cầu:</td><td style="padding: 6px; border: 1px solid #ddd;"><strong>${item.requestNumber}</strong></td></tr>
              <tr><td style="padding: 6px; border: 1px solid #ddd; background: #f9f9f9;">Tiêu đề:</td><td style="padding: 6px; border: 1px solid #ddd;">${item.subject}</td></tr>
              <tr><td style="padding: 6px; border: 1px solid #ddd; background: #f9f9f9;">Thời gian gửi:</td><td style="padding: 6px; border: 1px solid #ddd;">${new Date(item.receivedAt).toLocaleString("vi-VN")}</td></tr>
            </table>
            <p>Kỹ thuật viên sẽ kiểm tra và phản hồi trong thời gian sớm nhất theo cam kết SLA.</p>
            <br/>
            <p style="font-size: 12px; color: #666;">Trân trọng,<br/><strong>Bộ phận Vận hành & HTKT CTIN-TSS</strong></p>
          </div>
        `,
      });
      if (ok) {
        setMailStatusMsg({ type: "success", text: `Đã gửi mail tự động thành công tới ${item.senderEmail || "người gửi"}!` });
      } else {
        setMailStatusMsg({ type: "error", text: "Gửi mail thất bại. Vui lòng kiểm tra lại kết nối Webhook." });
      }
    } catch (err) {
      setMailStatusMsg({ type: "error", text: err instanceof Error ? err.message : "Lỗi gửi mail." });
    } finally {
      setIsSendingMail(false);
    }
  };

  const footerActions = (
    <div className={styles.footerButtons}>
      <ActionButton
        iconName="Mail"
        label={isSendingMail ? "Đang gửi mail..." : "Gửi Mail Thử"}
        variant="ghost"
        onClick={() => void handleSendTestMail()}
        disabled={isSendingMail}
      />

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
        {mailStatusMsg && (
          <div className={styles.alertSection}>
            <InlineAlert
              type={mailStatusMsg.type}
              message={mailStatusMsg.text}
            />
          </div>
        )}

        {item.status === "Converted" && (
          <div className={styles.alertSection}>
            <InlineAlert
              type="success"
              message={`Yêu cầu này đã được chuyển đổi thành Phiếu HTKT chính thức (${item.convertedTicketId || "TK-2026-xxx"}).`}
            />
          </div>
        )}

        {item.status === "Duplicate" && (
          <div className={styles.alertSection}>
            <InlineAlert
              type="warning"
              message={`Yêu cầu bị đánh dấu Trùng lặp với Phiếu gốc ${item.masterTicketNumber ? `[${item.masterTicketNumber}]` : ""}. Lý do: ${item.rejectReason || "Phiếu trùng"}`}
            />
          </div>
        )}

        {item.status === "Rejected" && (
          <div className={styles.alertSection}>
            <InlineAlert
              type="error"
              message={`Yêu cầu đã bị từ chối tiếp nhận. Lý do: ${item.rejectReason || "Không tiếp nhận"}`}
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
