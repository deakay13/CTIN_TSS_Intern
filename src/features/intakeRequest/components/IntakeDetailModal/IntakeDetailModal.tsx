import * as React from "react";
import { Icon, Modal, IconButton } from "@fluentui/react";

import ActionButton from "@core/ui/buttons/ActionButton";
import InlineAlert, { type InlineAlertType } from "@core/ui/InlineAlert/InlineAlert";
import SidePanel from "@core/ui/SidePanel/SidePanel";

import type { IIntakeRequest } from "../../models/IIntakeRequest";
import { useIntakeAccess } from "../IntakeAccessContext";
import styles from "./IntakeDetailModal.module.scss";

import type { WebPartContext } from "@microsoft/sp-webpart-base";
import CatalogLookupRepository from "@features/supportCatalog/repositories/CatalogLookupRepository";

export interface IIntakeDetailModalProps {
  isOpen: boolean;
  onClose(): void;
  context?: WebPartContext;
  item?: IIntakeRequest;
  onCreateTicket?(item: IIntakeRequest): void;
  onOpenConvert?(item: IIntakeRequest): void;
  onOpenReject?(item: IIntakeRequest): void;
  onOpenEdit?(item: IIntakeRequest): void;
  onAcknowledge?(id: number): void;
  isLoading?: boolean;
}

export const IntakeDetailModal: React.FC<IIntakeDetailModalProps> = ({
  isOpen,
  onClose,
  context,
  item,
  onCreateTicket,
  onOpenConvert,
  onOpenReject,
  onOpenEdit,
  onAcknowledge,
  isLoading,
}) => {
  const [previewImage, setPreviewImage] = React.useState<string | null>(null);
  const [mappedCustomer, setMappedCustomer] = React.useState<string>("");
  const [mappedProject, setMappedProject] = React.useState<string>("");
  const [mappedDevice, setMappedDevice] = React.useState<string>("");

  const { access } = useIntakeAccess();

  React.useEffect(() => {
    if (isOpen && item) {
      setMappedCustomer("");
      setMappedProject("");
      setMappedDevice("");

      if (context) {
        const lookupRepo = new CatalogLookupRepository(context);

        lookupRepo.getCustomerOptions().then((custs) => {
          if (custs && custs.length > 0) {
            const found = custs.find((c) => {
              if (item.suggestedCustomerId && (c.value === String(item.suggestedCustomerId) || c.code === String(item.suggestedCustomerId))) return true;
              if (item.senderEmail && c.email && c.email.toLowerCase().trim() === item.senderEmail.toLowerCase().trim()) return true;
              if (item.senderName && c.name && c.name.toLowerCase().trim() === item.senderName.toLowerCase().trim()) return true;
              return false;
            });
            if (found) {
              setMappedCustomer(found.label);
            } else if (item.suggestedCustomerId) {
              setMappedCustomer(`Khách hàng #${item.suggestedCustomerId}`);
            }
          } else if (item.suggestedCustomerId) {
            setMappedCustomer(`Khách hàng #${item.suggestedCustomerId}`);
          }
        }).catch(() => {
          if (item.suggestedCustomerId) setMappedCustomer(`Khách hàng #${item.suggestedCustomerId}`);
        });

        lookupRepo.getProjectOptions().then((projs) => {
          if (projs && projs.length > 0) {
            const found = projs.find((p) => {
              if (item.suggestedProjectId && (p.value === String(item.suggestedProjectId) || p.code === String(item.suggestedProjectId))) return true;
              return false;
            });
            if (found) {
              setMappedProject(found.label);
            } else if (item.suggestedProjectId) {
              setMappedProject(`Dự án #${item.suggestedProjectId}`);
            }
          } else if (item.suggestedProjectId) {
            setMappedProject(`Dự án #${item.suggestedProjectId}`);
          }
        }).catch(() => {
          if (item.suggestedProjectId) setMappedProject(`Dự án #${item.suggestedProjectId}`);
        });

        lookupRepo.getAssetOptions().then((assets) => {
          if (assets && assets.length > 0) {
            const found = assets.find((a) => {
              if (item.suggestedSerial && (a.serial === item.suggestedSerial || a.code === item.suggestedSerial || a.value === item.suggestedSerial)) return true;
              return false;
            });
            if (found) {
              setMappedDevice(found.label);
            } else if (item.suggestedSerial) {
              setMappedDevice(`Thiết bị (Serial: ${item.suggestedSerial})`);
            }
          } else if (item.suggestedSerial) {
            setMappedDevice(`Thiết bị (Serial: ${item.suggestedSerial})`);
          }
        }).catch(() => {
          if (item.suggestedSerial) setMappedDevice(`Thiết bị (Serial: ${item.suggestedSerial})`);
        });
      } else {
        if (item.suggestedCustomerId) setMappedCustomer(`Khách hàng #${item.suggestedCustomerId}`);
        if (item.suggestedProjectId) setMappedProject(`Dự án #${item.suggestedProjectId}`);
        if (item.suggestedSerial) setMappedDevice(`Serial ${item.suggestedSerial}`);
      }
    }
  }, [isOpen, item, context]);

  if (!item) return null;

  const hasConvertBtn = access.can('intake.convert') && !!onCreateTicket && item.status !== "New" && item.status !== "Confirmed" && item.status !== "Rejected";
  const hasRejectBtn = access.can('intake.reject') && !!onOpenReject && item.status !== "New" && item.status !== "Confirmed" && item.status !== "Rejected" && item.status !== "Duplicate";
  const hasEditBtn = access.can('intake.review') && !!onOpenEdit && item.status === "InReview";
  const hasAcknowledgeBtn = access.can('intake.confirm') && item.status === "New" && !!onAcknowledge;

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
            onClose();
          }}
        />
      )}

      {hasConvertBtn && (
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


        {item.status === "Duplicate" && (
          <div className={styles.alertSection}>
            <InlineAlert
              type="warning"
              message={`Yêu cầu bị đánh dấu Trùng lặp với Phiếu gốc ${item.convertedTicketId ? `[${item.convertedTicketId}]` : ""}. Lý do: ${(item.rejectionReason || "Phiếu trùng").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim()}`}
            />
          </div>
        )}

        {item.status === "Rejected" && (
          <div className={styles.alertSection}>
            <InlineAlert
              type="error"
              message={`Yêu cầu đã bị từ chối tiếp nhận. Lý do: ${(item.rejectionReason || "Không tiếp nhận").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim()}`}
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

        <div className={styles.metaBox}>
          <div className={styles.metaItem}>
            <span className={styles.metaLabel} style={{ display: "flex", alignItems: "center", gap: "6px" }}>
              <Icon iconName="NumberField" style={{ fontSize: 14, color: "#0078d4" }} /> MÃ PHIẾU:
            </span>
            <span className={styles.metaValue}><strong>{item.intakeCode || item.requestNumber || `INTAKE-${item.id}`}</strong></span>
          </div>
          <div className={styles.metaItem}>
            <span className={styles.metaLabel} style={{ display: "flex", alignItems: "center", gap: "6px" }}>
              <Icon iconName="PlugConnected" style={{ fontSize: 14, color: "#0078d4" }} /> KÊNH TIẾP NHẬN:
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
            <span>{item.senderName}</span>
          </div>
          {item.senderEmail && (
            <div className={styles.infoRow}>
              <Icon iconName="Mail" className={styles.icon} />
              <a href={`mailto:${item.senderEmail}`}>{item.senderEmail}</a>
            </div>
          )}
          {item.senderPhone && (
            <div className={styles.infoRow}>
              <Icon iconName="Phone" className={styles.icon} />
              <a href={`tel:${item.senderPhone}`}>{item.senderPhone}</a>
            </div>
          )}
        </div>

        {(mappedCustomer || mappedProject || mappedDevice) && (
          <div className={styles.section}>
            <h4 className={styles.sectionTitle}>Thông tin liên kết hệ thống (Tự động map)</h4>
            {mappedCustomer && (
              <div className={styles.infoRow}>
                <Icon iconName="Org" className={styles.icon} style={{ color: "#0078d4" }} />
                <span><strong>Khách hàng:</strong> {mappedCustomer}</span>
              </div>
            )}
            {mappedProject && (
              <div className={styles.infoRow}>
                <Icon iconName="ProjectCollection" className={styles.icon} style={{ color: "#0078d4" }} />
                <span><strong>Dự án:</strong> {mappedProject}</span>
              </div>
            )}
            {mappedDevice && (
              <div className={styles.infoRow}>
                <Icon iconName="Devices3" className={styles.icon} style={{ color: "#0078d4" }} />
                <span><strong>Thiết bị / Tài sản:</strong> {mappedDevice}</span>
              </div>
            )}
          </div>
        )}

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

          <div className={styles.fieldBlock} style={{ marginTop: 12 }}>
            <span className={styles.fieldSubLabel}>Ghi chú nội bộ (Note):</span>
            <div className={styles.contentBody} style={{ background: "#fff", borderStyle: "dashed" }}>
              {item.note ? item.note : <em style={{ color: "#a19f9d" }}>Không có ghi chú</em>}
            </div>
          </div>
        </div>

        <div className={styles.section}>
          <h4 className={styles.sectionTitle}>Thông tin Hệ thống (System Information)</h4>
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
        </div>

        <div className={styles.section}>
          <h4 className={styles.sectionTitle}>Tích hợp Metadata (Integration Metadata)</h4>
          <div className={styles.infoRow}>
            <Icon iconName="Tag" className={styles.icon} />
            <span>ID Tin nhắn / Email gốc (SourceMessageId): {item.sourceMessageId ? <code>{item.sourceMessageId}</code> : <em style={{ color: "#a19f9d" }}>Chưa có (N/A)</em>}</span>
          </div>
          <div className={styles.infoRow}>
            <Icon iconName="Fingerprint" className={styles.icon} />
            <span>Mã Băm Nội Dung (ContentHash): {item.contentHash ? <code>{item.contentHash}</code> : <em style={{ color: "#a19f9d" }}>Chưa tạo hash (N/A)</em>}</span>
          </div>
          <div className={styles.infoRow}>
            <Icon iconName="Link" className={styles.icon} />
            <span>Đường Dẫn Nguồn (SourceReferenceUrl): {item.sourceReferenceUrl ? <a href={item.sourceReferenceUrl} target="_blank" rel="noopener noreferrer">Mở liên kết gốc</a> : <em style={{ color: "#a19f9d" }}>Chưa có liên kết</em>}</span>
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
