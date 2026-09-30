import * as React from "react";
import { Icon, Modal, IconButton } from "@fluentui/react";

import ActionButton from "@core/ui/buttons/ActionButton";
import InlineAlert, { type InlineAlertType } from "@core/ui/InlineAlert/InlineAlert";
import SidePanel from "@core/ui/SidePanel/SidePanel";

import type { IIntakeRequest } from "../../models/IIntakeRequest";
import { getIntakeNoteDisplay } from "../../helpers/intakeNotePresentation";
import {
  getIntakeRejectionReasonLabel,
  getIntakeStatusLabel,
  hasCreatedTicket,
  isActionableIntake,
} from "../../helpers/intakeStatus";
import { formatSupportContact, formatSupportText } from "@features/supportCore";
import { useIntakeAccess } from "../IntakeAccessContext";
import { IntakeDetailSkeleton } from "./IntakeDetailSkeleton";
import styles from "./IntakeDetailModal.module.scss";

import type { WebPartContext } from "@microsoft/sp-webpart-base";
import CatalogLookupRepository from "@features/supportCatalog/repositories/CatalogLookupRepository";
import type {
  IIntakeEmailReviewCommandResult,
  IIntakeEmailReviewRuntime,
} from "../../email";
import { IntakeEmailNeedsReviewActionSurface } from "../../email";

const renderRecipientValue = (recipients?: readonly string[]): React.ReactNode => {
  if (recipients === undefined) return <em style={{ color: "#a19f9d" }}>Chưa ghi nhận</em>;
  if (recipients.length === 0) return <em style={{ color: "#a19f9d" }}>Không có</em>;
  return recipients.join("; ");
};

export interface IIntakeDetailModalProps {
  isOpen: boolean;
  onClose(): void;
  context?: WebPartContext;
  item?: IIntakeRequest;
  allRequests?: readonly IIntakeRequest[];
  onSelectRequest?(item: IIntakeRequest): void;
  onCreateTicket?(item: IIntakeRequest): void;
  onOpenReject?(item: IIntakeRequest): void;
  onOpenEdit?(item: IIntakeRequest): void;
  onOpenReply?(item: IIntakeRequest): void;
  isLoading?: boolean;
  reviewRuntime?: IIntakeEmailReviewRuntime;
  onReviewCompleted?(result: IIntakeEmailReviewCommandResult): void;
}

export const IntakeDetailModal: React.FC<IIntakeDetailModalProps> = ({
  isOpen,
  onClose,
  context,
  item,
  allRequests,
  onSelectRequest,
  onCreateTicket,
  onOpenReject,
  onOpenEdit,
  onOpenReply,
  isLoading,
  reviewRuntime,
  onReviewCompleted,
}) => {
  const [previewImage, setPreviewImage] = React.useState<string | null>(null);
  const [mappedCustomer, setMappedCustomer] = React.useState<string>("");
  const [mappedProject, setMappedProject] = React.useState<string>("");
  const [mappedDevice, setMappedDevice] = React.useState<string>("");
  const [showEmailHistory, setShowEmailHistory] = React.useState(false);

  const { access } = useIntakeAccess();

  React.useEffect(() => {
    if (isOpen && item) {
      setMappedCustomer("");
      setMappedCustomer("");
      setMappedProject("");
      setMappedDevice("");
      setShowEmailHistory(false);
      // OData mapper already maps full strings to item.suggestedCustomerId, item.suggestedProjectId, item.suggestedSerial
    }
  }, [isOpen, item, context]);

  if (!item) return null;

  const detailContent = formatSupportText(item.content || item.bodyOriginal);
  const canProcessIntake = isActionableIntake(item);
  const hasCreateTicketBtn = access.can('intake.convert') && !!onCreateTicket && canProcessIntake;
  const hasRejectBtn = access.can('intake.reject') && !!onOpenReject && canProcessIntake;
  const hasEditBtn = access.can('intake.review') && !!onOpenEdit && canProcessIntake;
  const hasReplyBtn = !!onOpenReply && hasCreatedTicket(item) && !item.isReplied;
  const displayNote = getIntakeNoteDisplay(item.note);
  const duplicateOfIntakeLabel = item.duplicateOfIntakeCode
    || (item.duplicateOfIntakeId ? `#${item.duplicateOfIntakeId}` : undefined);

  const masterIntake = (item.status === "Duplicate" && allRequests && allRequests.length > 0)
    ? allRequests.find((req) => (
        (item.duplicateOfIntakeId && req.id === item.duplicateOfIntakeId) ||
        (item.duplicateOfIntakeCode && (
          req.intakeCode === item.duplicateOfIntakeCode ||
          req.requestNumber === item.duplicateOfIntakeCode
        ))
      ))
    : undefined;

  const reasonText = getIntakeRejectionReasonLabel(item.rejectionReason) || "Yêu cầu trùng";
  let duplicateAlertMessage = "";
  if (item.status === "Duplicate") {
    if (masterIntake) {
      const code = masterIntake.intakeCode || masterIntake.requestNumber || duplicateOfIntakeLabel || String(masterIntake.id);
      const subject = masterIntake.subject ? ` — "${masterIntake.subject}"` : "";
      const sender = masterIntake.senderName ? ` (${masterIntake.senderName})` : "";
      duplicateAlertMessage = `Yêu cầu bị đánh dấu Trùng lặp với Yêu cầu gốc [${code}]${subject}${sender}. Lý do: ${reasonText}`;
    } else {
      const targetLabel = duplicateOfIntakeLabel 
        ? ` với Yêu cầu gốc [${duplicateOfIntakeLabel}]` 
        : (item.convertedTicketId ? ` với Phiếu gốc [${item.convertedTicketId}]` : "");
      duplicateAlertMessage = `Yêu cầu bị đánh dấu Trùng lặp${targetLabel}. Lý do: ${reasonText}`;
    }
  }

  const hasAnyFooterAction = hasCreateTicketBtn || hasRejectBtn || hasEditBtn || hasReplyBtn;

  const footerActions = hasAnyFooterAction ? (
    <div className={styles.footerButtons}>
      {hasEditBtn && (
        <ActionButton
          iconName="Edit"
          label="Bổ sung"
          variant="ghost"
          onClick={() => {
            if (onOpenEdit) onOpenEdit(item);
            onClose();
          }}
        />
      )}

      {hasCreateTicketBtn && (
        <ActionButton
          iconName={isLoading ? "Sync" : "Ticket"}
          label={isLoading ? "Đang tải..." : "Tạo Ticket"}
          variant="full"
          disabled={isLoading}
          onClick={() => {
            if (onCreateTicket) onCreateTicket(item);
            onClose();
          }}
        />
      )}

      {hasRejectBtn && (
        <ActionButton
          className={styles.rejectButton}
          iconName="Cancel"
          label="Từ chối"
          variant="ghost"
          onClick={() => {
            if (onOpenReject) onOpenReject(item);
            onClose();
          }}
        />
      )}

      {hasReplyBtn && (
        <ActionButton
          iconName="Mail"
          label="Gửi Phản hồi Email"
          variant="full"
          onClick={() => {
            if (onOpenReply) onOpenReply(item);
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
      width="wide"
      allowFullscreen={true}
      closeOnOverlayClick={false}
      footer={isLoading ? undefined : footerActions}
    >
      {isLoading ? (
        <IntakeDetailSkeleton />
      ) : (
        <div className={styles.detailContainer}>


        {item.status === "Duplicate" && (
          <div className={styles.alertSection}>
            <InlineAlert
              type="error"
              message={duplicateAlertMessage}
            />
            {masterIntake && onSelectRequest && (
              <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "-4px" }}>
                <button
                  type="button"
                  onClick={() => onSelectRequest(masterIntake)}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "4px",
                    background: "transparent",
                    border: "none",
                    color: "#0078d4",
                    cursor: "pointer",
                    fontSize: "12px",
                    fontWeight: 600,
                    padding: "2px 6px",
                    borderRadius: "4px",
                  }}
                >
                  <Icon iconName="OpenInNewWindow" style={{ fontSize: "12px" }} />
                  <span>Xem chi tiết Yêu cầu gốc [{masterIntake.intakeCode || masterIntake.requestNumber}]</span>
                </button>
              </div>
            )}
          </div>
        )}

        {item.status === "Rejected" && (
          <div className={styles.alertSection}>
            <InlineAlert
              type="error"
              message={`Yêu cầu đã bị từ chối tiếp nhận. Lý do: ${getIntakeRejectionReasonLabel(item.rejectionReason) || "Không tiếp nhận"}`}
            />
          </div>
        )}

        {item.alerts && item.alerts.filter(a => !a.includes("Ghi nhận yêu cầu qua")).length > 0 && (
          <div className={styles.alertSection}>
            {item.alerts.filter(a => !a.includes("Ghi nhận yêu cầu qua")).map((alert, idx) => {
              const val = String(item.level || item.severityCode || "").trim();
              let alertType: InlineAlertType = "warning";
              if (/critical|svrt-04|svrt4/i.test(val)) alertType = "error";
              else if (/high|svrt-03|svrt3/i.test(val)) alertType = "warning";
              else if (/medium|svrt-02|svrt2/i.test(val)) alertType = "info";
              else if (/low|svrt-01|svrt1/i.test(val)) alertType = "success";

              return <InlineAlert key={idx} type={alertType} message={alert} />;
            })}
          </div>
        )}

        {(!item.suggestedCustomerId || !item.suggestedProjectId || !item.suggestedSerial) && canProcessIntake && (
          <div className={styles.alertSection}>
            <InlineAlert 
              type="warning" 
              message="Hệ thống phát hiện thông tin Khách hàng, Dự án hoặc Thiết bị chưa được liên kết đầy đủ. Vui lòng bấm 'Bổ sung' để cập nhật thông tin trước khi tạo Ticket." 
            />
          </div>
        )}

        <div className={styles.metaBox}>
          <div className={styles.metaItem}>
            <span className={styles.metaLabel} style={{ display: "flex", alignItems: "center", gap: "6px" }}>
              <Icon iconName="NumberField" style={{ fontSize: 14, color: "#0078d4" }} /> MÃ PHIẾU:
            </span>
            <span className={styles.metaValue}>{item.intakeCode || item.requestNumber || `INTAKE-${item.id}`}</span>
          </div>
          <div className={styles.metaItem}>
            <span className={styles.metaLabel} style={{ display: "flex", alignItems: "center", gap: "6px" }}>
              <Icon iconName="PlugConnected" style={{ fontSize: 14, color: "#0078d4" }} /> KÊNH TIẾP NHẬN:
            </span>
            <span className={styles.metaValue}>{item.source}</span>
          </div>
          <div className={styles.metaItem}>
            <span className={styles.metaLabel} style={{ display: "flex", alignItems: "center", gap: "6px" }}>
              <Icon iconName="SkypeCircleCheck" style={{ fontSize: 14, color: "#0078d4" }} /> TRẠNG THÁI:
            </span>
            <span className={styles.metaValue}>{getIntakeStatusLabel(item)}</span>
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
              {hasCreatedTicket(item) ? <strong>{item.convertedTicketId || `TK-2026-${String(item.confirmedTicketId).padStart(3, "0")}`}</strong> : <em style={{ color: "#a19f9d" }}>Chưa chuyển đổi</em>}
            </span>
          </div>
        </div>

        {item.status === "NeedsReview" && (
          <IntakeEmailNeedsReviewActionSurface
            item={item}
            runtime={reviewRuntime}
            onCreateTicketFallback={
              access.can('intake.convert') && onCreateTicket
                ? (targetItem) => {
                    onCreateTicket(targetItem);
                    onClose();
                  }
                : undefined
            }
            onCompleted={onReviewCompleted}
          />
        )}

        <div className={styles.section}>
          <h4 className={styles.sectionTitle}>Thông tin người gửi</h4>
          <div className={styles.infoRow}>
            <Icon iconName="Mail" className={styles.icon} />
            <span><strong>Người gửi:</strong> {formatSupportContact(item.senderName, item.senderEmail)}</span>
          </div>
          <div className={styles.infoRow}>
            <Icon iconName="MailForward" className={styles.icon} />
            <span><strong>To:</strong> {renderRecipientValue(item.emailToRecipients)}</span>
          </div>
          <div className={styles.infoRow}>
            <Icon iconName="People" className={styles.icon} />
            <span><strong>Cc:</strong> {renderRecipientValue(item.emailCcRecipients)}</span>
          </div>
          {item.senderPhone && (
            <div className={styles.infoRow}>
              <Icon iconName="Phone" className={styles.icon} />
              <span>{item.senderPhone}</span>
            </div>
          )}
        </div>



        <div className={styles.section}>
          <h4 className={styles.sectionTitle}>Nội dung yêu cầu tiếp nhận</h4>
          
          <div className={styles.fieldBlock}>
            <span className={styles.fieldSubLabel}>Tiêu đề:</span>
            <h3 className={styles.subject}>{item.subject}</h3>
          </div>

          <div className={styles.fieldBlock}>
            <span className={styles.fieldSubLabel}>Nội dung email của Intake:</span>
            <div className={styles.contentBody}>
              {detailContent || "Chưa có nội dung ghi nhận."}
            </div>
          </div>

          <div className={styles.fieldBlock} style={{ marginTop: 12 }}>
            <span className={styles.fieldSubLabel}>Ghi chú nội bộ (Note):</span>
            <div className={styles.contentBody} style={{ background: "#fff", borderStyle: "dashed" }}>
              {displayNote ? displayNote : <em style={{ color: "#a19f9d" }}>Không có ghi chú</em>}
            </div>
          </div>

          {(() => {
            const messages = item.messages || [];
            const historyMessages = messages
              .filter((m) => !m.isPrimary)
              .slice()
              .sort((a, b) => a.sequenceNo - b.sequenceNo);
            if (historyMessages.length === 0) return null;

            return (
              <div className={styles.fieldBlock} style={{ marginTop: 12 }}>
                <button
                  type="button"
                  onClick={() => setShowEmailHistory((prev) => !prev)}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "6px",
                    background: "transparent",
                    border: "none",
                    padding: 0,
                    cursor: "pointer",
                    color: "#0078d4",
                    fontSize: "13px",
                    fontWeight: 600,
                  }}
                >
                  <Icon iconName={showEmailHistory ? "ChevronDown" : "ChevronRight"} style={{ fontSize: "11px" }} />
                  <span>Lịch sử email ({historyMessages.length} phản hồi trước đó)</span>
                </button>

                {showEmailHistory && (
                  <div style={{ display: "flex", flexDirection: "column", gap: "8px", marginTop: "8px" }}>
                    {historyMessages.map((message) => (
                      <div
                        key={message.id}
                        className={styles.contentBody}
                        style={{ background: "#faf9f8" }}
                      >
                        <div style={{ fontSize: "12px", color: "#605e5c", marginBottom: "4px" }}>
                          <strong>{message.senderName || message.senderEmail}</strong>
                          {" — "}
                          {new Date(message.receivedAt).toLocaleString("vi-VN")}
                        </div>
                        <div>{formatSupportText(message.bodyOriginal) || "Chưa có nội dung."}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })()}
        </div>

        <div className={styles.section}>
          <h4 className={styles.sectionTitle} style={{ textTransform: "uppercase" }}>Thông tin liên kết hệ thống</h4>
          <div className={styles.infoRow}>
            <Icon iconName="Org" className={styles.icon} />
            <span><strong>Khách hàng:</strong> {item.suggestedCustomerId ? item.suggestedCustomerId : <em style={{ color: "#a19f9d" }}>Chưa phân tích (N/A)</em>}</span>
          </div>
          <div className={styles.infoRow}>
            <Icon iconName="ProjectCollection" className={styles.icon} />
            <span><strong>Dự án:</strong> {item.suggestedProjectId ? item.suggestedProjectId : <em style={{ color: "#a19f9d" }}>Chưa phân tích (N/A)</em>}</span>
          </div>
          <div className={styles.infoRow}>
            <Icon iconName="Devices3" className={styles.icon} />
            <span><strong>Thiết bị:</strong> {item.suggestedDeviceId ? item.suggestedDeviceId : <em style={{ color: "#a19f9d" }}>Chưa có (N/A)</em>}</span>
          </div>
          <div className={styles.infoRow}>
            <Icon iconName="NumberField" className={styles.icon} />
            <span><strong>Số Serial:</strong> {item.suggestedSerial ? item.suggestedSerial : <em style={{ color: "#a19f9d" }}>Chưa có (N/A)</em>}</span>
          </div>
        </div>

        <div className={styles.section}>
          <h4 className={styles.sectionTitle}>Tích hợp Metadata</h4>
          <div className={styles.infoRow}>
            <Icon iconName="Tag" className={styles.icon} />
            <span>ID Tin nhắn / Email gốc: {item.sourceMessageId ? <code>{item.sourceMessageId}</code> : <em style={{ color: "#a19f9d" }}>Chưa có (N/A)</em>}</span>
          </div>

          <div className={styles.infoRow}>
            <Icon iconName="Link" className={styles.icon} />
            <span>Đường Dẫn Nguồn: {item.sourceReferenceUrl ? <a href={item.sourceReferenceUrl} target="_blank" rel="noopener noreferrer">Mở liên kết gốc</a> : <em style={{ color: "#a19f9d" }}>Chưa có liên kết</em>}</span>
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
            <div className={styles.section}>
              <h4 className={styles.sectionTitle} style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                <Icon iconName="Attach" style={{ fontSize: "14px", color: "#0078d4" }} />
                <span>Tệp &amp; Hình ảnh đính kèm ({allAtts.length})</span>
              </h4>

              {allAtts.length === 0 ? (
                <div className={styles.emptyAttachmentState}>
                  <Icon iconName="Attach" className={styles.emptyAttachmentIcon} />
                  <span>Chưa có tệp hay hình ảnh nào được đính kèm cho yêu cầu này.</span>
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: "12px", marginTop: "2px" }}>
                  {/* Nhóm Hình ảnh màn hình sự cố */}
                  {imageAtts.length > 0 && (
                    <div className={styles.attachmentSubGroup}>
                      {docAtts.length > 0 && (
                        <div className={styles.attachmentSubGroupTitle}>
                          <Icon iconName="Camera" style={{ color: "#0078d4" }} />
                          <span>Hình ảnh màn hình sự cố ({imageAtts.length})</span>
                        </div>
                      )}
                      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))", gap: "10px" }}>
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
                            <div 
                              onClick={() => setPreviewImage(att.imageUrl || att.fileUrl)} 
                              style={{ display: "block", width: "100%", textAlign: "center", cursor: "pointer" }}
                            >
                              <img
                                src={att.imageUrl || att.fileUrl}
                                alt={att.fileName}
                                style={{
                                  width: "100%",
                                  height: "90px",
                                  objectFit: "cover",
                                  borderBottom: "1px solid #edebe9",
                                  borderRadius: "4px",
                                }}
                                onError={(e) => {
                                  (e.target as HTMLElement).style.display = "none";
                                }}
                              />
                            </div>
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
                              style={{ fontSize: "11px", color: "#0078d4", textDecoration: "none", marginTop: "2px", display: "inline-flex", alignItems: "center", gap: "4px" }}
                            >
                              Phóng to <Icon iconName="ZoomIn" />
                            </a>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Nhóm Tập tin tài liệu */}
                  {docAtts.length > 0 && (
                    <div className={styles.attachmentSubGroup}>
                      {imageAtts.length > 0 && (
                        <div className={styles.attachmentSubGroupTitle}>
                          <Icon iconName="Document" style={{ color: "#0078d4" }} />
                          <span>Tập tin tài liệu ({docAtts.length})</span>
                        </div>
                      )}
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
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })()}
      </div>
    )}

      <Modal
        isOpen={!!previewImage}
        onDismiss={() => setPreviewImage(null)}
        isBlocking={false}
        styles={{
          main: {
            minWidth: 400,
            maxWidth: '90vw',
            maxHeight: '90vh',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 20,
            position: 'relative'
          }
        }}
      >
        <IconButton
          iconProps={{ iconName: 'Cancel' }}
          ariaLabel="Close popup modal"
          onClick={() => setPreviewImage(null)}
          styles={{
            root: { position: 'absolute', top: 5, right: 5, color: '#323130', zIndex: 2 },
            rootHovered: { color: 'red' }
          }}
        />
        {previewImage && (
          <img src={previewImage} alt="Preview" style={{ maxWidth: '100%', maxHeight: 'calc(90vh - 40px)', objectFit: 'contain' }} />
        )}
      </Modal>
    </SidePanel>
  );
};
