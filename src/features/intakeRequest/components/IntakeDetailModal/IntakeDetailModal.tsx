import * as React from "react";
import { Icon } from "@fluentui/react";

import ActionButton from "@core/ui/buttons/ActionButton";
import InlineAlert, { type InlineAlertType } from "@core/ui/InlineAlert/InlineAlert";
import SidePanel from "@core/ui/SidePanel/SidePanel";

import type { IIntakeRequest } from "../../models/IIntakeRequest";
import styles from "./IntakeDetailModal.module.scss";

export interface IIntakeDetailModalProps {
  isOpen: boolean;
  onClose(): void;
  item?: IIntakeRequest;
  onCreateTicket?(item: IIntakeRequest): void;
  onOpenConvert?(item: IIntakeRequest): void;
  onOpenReject?(item: IIntakeRequest): void;
  onOpenEdit?(item: IIntakeRequest): void;
  onAcknowledge?(id: number): void;
}

export const IntakeDetailModal: React.FC<IIntakeDetailModalProps> = ({
  isOpen,
  onClose,
  item,
  onCreateTicket,
  onOpenConvert,
  onOpenReject,
  onOpenEdit,
  onAcknowledge,
}) => {
  if (!item) return null;

  const hasConvertBtn = !!onCreateTicket && item.status !== "New" && item.status !== "Confirmed" && item.status !== "Rejected";
  const hasRejectBtn = !!onOpenReject && item.status !== "New" && item.status !== "Confirmed" && item.status !== "Rejected" && item.status !== "Duplicate";
  const hasEditBtn = !!onOpenEdit && item.status === "InReview";
  const hasAcknowledgeBtn = item.status === "New" && !!onAcknowledge;

  const hasAnyFooterAction = hasConvertBtn || hasRejectBtn || hasEditBtn || hasAcknowledgeBtn;

  const footerActions = hasAnyFooterAction ? (
    <div className={styles.footerButtons}>
      {hasEditBtn && (
        <ActionButton
          iconName="Edit"
          label="Bổ sung"
          variant="ghost"
          onClick={() => {
            if (onOpenEdit) onOpenEdit(item);
          }}
        />
      )}

      {hasConvertBtn && (
        <ActionButton
          iconName="Ticket"
          label="Tạo Ticket"
          variant="full"
          onClick={() => {
            if (onCreateTicket) onCreateTicket(item);
            onClose();
          }}
        />
      )}

      {hasRejectBtn && (
        <ActionButton
          iconName="Delete"
          label="Từ chối"
          variant="ghost"
          onClick={() => {
            if (onOpenReject) onOpenReject(item);
            onClose();
          }}
        />
      )}

      {hasAcknowledgeBtn && (
        <ActionButton
          iconName="CheckMark"
          label="Xác nhận"
          variant="ghost"
          className={styles.acknowledgeBtn}
          onClick={() => {
            if (onAcknowledge) onAcknowledge(item.id);
            onClose();
          }}
        />
      )}
    </div>
  ) : undefined;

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
        {item.status === "Confirmed" && (
          <div className={styles.alertSection}>
            <InlineAlert
              type="success"
              message={`Yêu cầu này đã được chuyển đổi thành Phiếu HTKT chính thức [${
                item.convertedTicketId ||
                (item.confirmedTicketId ? `TK-2026-${String(item.confirmedTicketId).padStart(3, "0")}` : "TK-2026-001")
              }].`}
            />
          </div>
        )}

        {item.status === "Duplicate" && (
          <div className={styles.alertSection}>
            <InlineAlert
              type="warning"
              message={`Yêu cầu bị đánh dấu Trùng lặp với Phiếu gốc ${item.masterTicketNumber ? `[${item.masterTicketNumber}]` : ""}. Lý do: ${(item.rejectReason || item.rejectionReason || "Phiếu trùng").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim()}`}
            />
          </div>
        )}

        {item.status === "Rejected" && (
          <div className={styles.alertSection}>
            <InlineAlert
              type="error"
              message={`Yêu cầu đã bị từ chối tiếp nhận. Lý do: ${(item.rejectReason || item.rejectionReason || "Không tiếp nhận").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim()}`}
            />
          </div>
        )}

        {item.alerts && item.alerts.length > 0 && (
          <div className={styles.alertSection}>
            {item.alerts.map((alert, idx) => {
              const val = String(item.level || item.severityCode || item.severity || "").trim();
              let alertType: InlineAlertType = "warning";
              if (/critical|svrt-04|svrt4/i.test(val)) alertType = "error";
              else if (/high|svrt-03|svrt3/i.test(val)) alertType = "warning";
              else if (/medium|svrt-02|svrt2/i.test(val)) alertType = "info";
              else if (/low|svrt-01|svrt1/i.test(val)) alertType = "success";

              return <InlineAlert key={idx} type={alertType} message={alert} />;
            })}
          </div>
        )}

        <div className={styles.metaBox}>
          <div className={styles.metaItem}>
            <span className={styles.metaLabel}>Kênh tiếp nhận:</span>
            <span className={styles.metaValue}><strong>{item.source}</strong></span>
          </div>
          <div className={styles.metaItem}>
            <span className={styles.metaLabel}>Mức độ:</span>
            <span className={styles.metaValue}>{item.level || item.severity || "Medium"}</span>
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
        </div>

        <div className={styles.section}>
          <h4 className={styles.sectionTitle}>Nội dung yêu cầu tiếp nhận</h4>
          
          <div className={styles.fieldBlock}>
            <span className={styles.fieldSubLabel}>Tiêu đề (Subject):</span>
            <h3 className={styles.subject}>{item.subject}</h3>
          </div>

          <div className={styles.fieldBlock}>
            <span className={styles.fieldSubLabel}>Nội dung chi tiết gốc (BodyOriginal):</span>
            <div className={styles.contentBody}>
              {(item.content || item.bodyOriginal || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim() || "Chưa có nội dung ghi nhận."}
            </div>
          </div>
        </div>

        <div className={styles.section}>
          <h4 className={styles.sectionTitle}>Thông tin Hệ thống & Tích hợp (Metadata)</h4>
          <div className={styles.infoRow}>
            <Icon iconName="Tag" className={styles.icon} />
            <span>ID Tin nhắn / Email gốc (SourceMessageId): {item.sourceMessageId ? <code>{item.sourceMessageId}</code> : <em style={{ color: "#a19f9d" }}>Chưa có (N/A)</em>}</span>
          </div>
          <div className={styles.infoRow}>
            <Icon iconName="Fingerprint" className={styles.icon} />
            <span>Mã Băm Nội Dung (ContentHash): {item.contentHash ? <code>{item.contentHash}</code> : <em style={{ color: "#a19f9d" }}>Chưa tạo hash (N/A)</em>}</span>
          </div>
          <div className={styles.infoRow}>
            <Icon iconName="Org" className={styles.icon} />
            <span>Mã Khách Hàng Gợi Ý (SuggestedCustomerId): {item.suggestedCustomerId ? <strong>#{item.suggestedCustomerId}</strong> : <em style={{ color: "#a19f9d" }}>Chưa phân tích (N/A)</em>}</span>
          </div>
          <div className={styles.infoRow}>
            <Icon iconName="ProjectCollection" className={styles.icon} />
            <span>Mã Dự Án Gợi Ý (SuggestedProjectId): {item.suggestedProjectId ? <strong>#{item.suggestedProjectId}</strong> : <em style={{ color: "#a19f9d" }}>Chưa phân tích (N/A)</em>}</span>
          </div>
          <div className={styles.infoRow}>
            <Icon iconName="Devices3" className={styles.icon} />
            <span>Số Serial Thiết Bị (SuggestedSerial): {item.suggestedSerial ? <strong>{item.suggestedSerial}</strong> : <em style={{ color: "#a19f9d" }}>Chưa có (N/A)</em>}</span>
          </div>
          <div className={styles.infoRow}>
            <Icon iconName="Ticket" className={styles.icon} />
            <span>Mã Ticket Đã Chuyển Đổi (ConfirmedTicketId): {item.confirmedTicketId ? <strong>#{item.confirmedTicketId}</strong> : <em style={{ color: "#a19f9d" }}>Chưa chuyển đổi Ticket</em>}</span>
          </div>
          <div className={styles.infoRow}>
            <Icon iconName="Warning" className={styles.icon} />
            <span>ID Mức Ưu Tiên (SeverityId): {item.severityId ? <strong>#{item.severityId}</strong> : <em style={{ color: "#a19f9d" }}>Mặc định ({item.severity || "Medium"})</em>}</span>
          </div>
          <div className={styles.infoRow}>
            <Icon iconName="Link" className={styles.icon} />
            <span>Đường Dẫn Nguồn (SourceReferenceUrl): {item.sourceReferenceUrl ? <a href={item.sourceReferenceUrl} target="_blank" rel="noopener noreferrer">Mở liên kết gốc</a> : <em style={{ color: "#a19f9d" }}>Chưa có liên kết</em>}</span>
          </div>
          <div className={styles.infoRow}>
            <Icon iconName="Edit" className={styles.icon} />
            <span>Ghi Chú (Note): {(item.note || item.notes) ? (item.note || item.notes) : <em style={{ color: "#a19f9d" }}>Không có ghi chú</em>}</span>
          </div>
        </div>

        {(() => {
          const allAtts = item.attachments || [];
          const imageAtts = allAtts.filter(
            (att) => !!att.imageUrl || /\.(png|jpe?g|gif|webp|svg)$/i.test(att.fileName) || (att.fileType && att.fileType.startsWith("image/"))
          );
          const docAtts = allAtts.filter(
            (att) => !imageAtts.includes(att)
          );

          return (
            <>
              {/* Thư viện Hình ảnh Đính kèm - Luôn hiển thị */}
              <div className={styles.section}>
                <h4 className={styles.sectionTitle}>📷 Hình ảnh màn hình sự cố đính kèm ({imageAtts.length})</h4>
                {imageAtts.length > 0 ? (
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))", gap: "10px", marginTop: "8px" }}>
                    {imageAtts.map((att) => (
                      <div
                        key={att.id}
                        style={{
                          border: "1px solid #e1dfdd",
                          borderRadius: "8px",
                          overflow: "hidden",
                          background: "#faf9f8",
                          display: "flex",
                          flexDirection: "column",
                          alignItems: "center",
                          padding: "6px",
                          boxShadow: "0 1px 3px rgba(0,0,0,0.06)",
                        }}
                      >
                        <a href={att.imageUrl || att.fileUrl} target="_blank" rel="noopener noreferrer" style={{ display: "block", width: "100%", textAlign: "center" }}>
                          <img
                            src={att.imageUrl || att.fileUrl}
                            alt={att.fileName}
                            style={{
                              width: "100%",
                              height: "90px",
                              objectFit: "cover",
                              borderRadius: "4px",
                              border: "1px solid #f3f2f1",
                            }}
                            onError={(e) => {
                              (e.target as HTMLElement).style.display = "none";
                            }}
                          />
                        </a>
                        <span
                          title={att.fileName}
                          style={{
                            fontSize: "11px",
                            fontWeight: 600,
                            color: "#323130",
                            marginTop: "6px",
                            maxWidth: "100%",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {att.fileName}
                        </span>
                        <a
                          href={att.imageUrl || att.fileUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{ fontSize: "11px", color: "#0078d4", textDecoration: "none", marginTop: "2px" }}
                        >
                          Phóng to 🔍
                        </a>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div style={{ background: "#f8f9fa", border: "1px dashed #d2d0ce", borderRadius: "6px", padding: "12px", textAlign: "center", marginTop: "8px" }}>
                    <Icon iconName="FileImage" style={{ fontSize: "20px", color: "#a19f9d", marginBottom: "4px" }} />
                    <div style={{ fontSize: "12px", color: "#605e5c" }}>Chưa có ảnh chụp màn hình sự cố nào được đính kèm cho yêu cầu này.</div>
                  </div>
                )}
              </div>

              {/* Danh sách Tập tin Tài liệu Đính kèm - Luôn hiển thị */}
              <div className={styles.section}>
                <h4 className={styles.sectionTitle}>📎 Tập tin tài liệu đính kèm ({docAtts.length})</h4>
                {docAtts.length > 0 ? (
                  <ul className={styles.attachmentList}>
                    {docAtts.map((att) => {
                      const isPdf = /\.pdf$/i.test(att.fileName);
                      const isExcel = /\.(xlsx|xls|csv)$/i.test(att.fileName);
                      const isWord = /\.(docx|doc)$/i.test(att.fileName);
                      const iconName = isPdf ? "PDF" : isExcel ? "ExcelDocument" : isWord ? "WordDocument" : "Attach";

                      return (
                        <li key={att.id} className={styles.attachmentItem}>
                          <Icon iconName={iconName} className={styles.attIcon} />
                          <a href={att.fileUrl} target="_blank" rel="noopener noreferrer">
                            {att.fileName}
                          </a>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <div style={{ background: "#f8f9fa", border: "1px dashed #d2d0ce", borderRadius: "6px", padding: "12px", textAlign: "center", marginTop: "8px" }}>
                    <Icon iconName="Attach" style={{ fontSize: "20px", color: "#a19f9d", marginBottom: "4px" }} />
                    <div style={{ fontSize: "12px", color: "#605e5c" }}>Chưa có tập tin tài liệu đính kèm (.pdf, .docx, .xlsx...).</div>
                  </div>
                )}
              </div>
            </>
          );
        })()}
      </div>
    </SidePanel>
  );
};
