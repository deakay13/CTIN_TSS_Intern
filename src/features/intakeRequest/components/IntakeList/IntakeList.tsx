import * as React from "react";
import { Icon } from "@fluentui/react";

import ViewButton from "@core/ui/buttons/ViewButton";
import { ErrorState } from "@core/ui/ErrorState/ErrorState";
import ListEmptyState from "@core/ui/list/ListEmptyState";
import type { IIntakeRequest } from "../../models/IIntakeRequest";
import styles from "./IntakeList.module.scss";

export interface IIntakeListProps {
  isLoading: boolean;
  error?: string;
  items: readonly IIntakeRequest[];
  isMobile?: boolean;
  onOpenDetail(item: IIntakeRequest): void;
  onAcknowledge?(id: number): void;
}

const SOURCE_ICON_MAP: Record<string, string> = {
  Email: "Mail",
  Hotline: "Phone",
  Phone: "Phone",
  Teams: "TeamsLogo",
  Zalo: "Message",
  Chat: "Chat",
  Portal: "Globe",
};

export const SEVERITY_CONFIG: Record<
  string,
  { label: string; bg: string; color: string; border: string; alertBg: string; alertBorder: string; alertColor: string }
> = {
  Critical: {
    label: "CRITICAL",
    bg: "#fef2f2",
    color: "#dc2626",
    border: "#fca5a5",
    alertBg: "#fef2f2",
    alertBorder: "#dc2626",
    alertColor: "#991b1b",
  },
  High: {
    label: "HIGH",
    bg: "#fff7ed",
    color: "#ea580c",
    border: "#fdba74",
    alertBg: "#fff7ed",
    alertBorder: "#ea580c",
    alertColor: "#9a3412",
  },
  Medium: {
    label: "MEDIUM",
    bg: "#eff6ff",
    color: "#2563eb",
    border: "#93c5fd",
    alertBg: "#eff6ff",
    alertBorder: "#2563eb",
    alertColor: "#1e40af",
  },
  Low: {
    label: "LOW",
    bg: "#f0fdf4",
    color: "#16a34a",
    border: "#86efac",
    alertBg: "#f0fdf4",
    alertBorder: "#16a34a",
    alertColor: "#166534",
  },
};

import { IntakeListSkeleton } from "./IntakeListSkeleton";

export const IntakeList: React.FC<IIntakeListProps> = ({
  isLoading,
  error,
  items,
  isMobile,
  onOpenDetail,
}) => {
  if (isLoading) return <IntakeListSkeleton isMobile={isMobile} />;
  if (error) return <ErrorState message={error} />;
  if (items.length === 0) return <ListEmptyState description="Chưa ghi nhận yêu cầu hỗ trợ nào phù hợp với bộ lọc." />;

  return (
    <div className={styles.container}>
      <div className={`${styles.listGrid} ${isMobile ? styles.mobileGrid : ""}`}>
        {items.map((item) => {
          const iconName = SOURCE_ICON_MAP[item.source] || "Message";
          const val = String(item.level || item.severityCode || "").trim();
          let severityInfo = SEVERITY_CONFIG.Medium;
          if (/P1|critical|svrt-04|svrt4/i.test(val)) severityInfo = SEVERITY_CONFIG.Critical;
          else if (/P2|high|svrt-03|svrt3/i.test(val)) severityInfo = SEVERITY_CONFIG.High;
          else if (/P3|medium|svrt-02|svrt2/i.test(val)) severityInfo = SEVERITY_CONFIG.Medium;
          else if (/P4|low|svrt-01|svrt1/i.test(val)) severityInfo = SEVERITY_CONFIG.Low;

          return (
            <article key={item.id} className={styles.card} data-intake-id={item.id}>
              <div className={styles.cardHeader}>
                <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                  <div className={styles.sourceBadge}>
                    <Icon iconName={iconName} className={styles.sourceIcon} />
                    <span>{item.source}</span>
                  </div>
                  {item.status === "New" && (
                    <span style={{ padding: "2px 8px", background: "#fdf6e3", color: "#8a6d3b", fontSize: "11px", fontWeight: 600, borderRadius: "12px", border: "1px solid #faebcc", whiteSpace: "nowrap" }}>Mới</span>
                  )}
                  {item.status === "InReview" && (
                    <span style={{ padding: "2px 8px", background: "#e1f0fe", color: "#005a9e", fontSize: "11px", fontWeight: 600, borderRadius: "12px", border: "1px solid #c7e0f4", whiteSpace: "nowrap" }}>Chờ xử lý</span>
                  )}
                  {item.status === "Confirmed" && (
                    <span style={{ padding: "2px 8px", background: "#dff6dd", color: "#107c10", fontSize: "11px", fontWeight: 600, borderRadius: "12px", border: "1px solid #c1e4be", whiteSpace: "nowrap" }}>Đã tạo</span>
                  )}
                  {item.status === "Confirmed" && !item.isReplied && (
                    <span style={{ padding: "2px 8px", background: "#fde7e9", color: "#a4262c", fontSize: "11px", fontWeight: 600, borderRadius: "12px", border: "1px solid #f6c0c6", whiteSpace: "nowrap" }} title="Cần gửi Email phản hồi cho khách hàng">Chưa phản hồi</span>
                  )}
                  {(item.status === "Rejected" || item.status === "Duplicate") && (
                    <span style={{ padding: "2px 8px", background: "#fde7e9", color: "#a4262c", fontSize: "11px", fontWeight: 600, borderRadius: "12px", border: "1px solid #f6c0c6", whiteSpace: "nowrap" }}>{item.status === "Duplicate" ? "Trùng lặp" : "Từ chối"}</span>
                  )}
                  {item.status !== "Rejected" && item.status !== "Duplicate" && item.status !== "Confirmed" && (!item.suggestedCustomerId || !item.suggestedProjectId || !item.suggestedDeviceId || !item.suggestedSerial) && (
                    <span style={{ padding: "2px 8px", background: "#fff4ce", color: "#d29200", fontSize: "11px", fontWeight: 600, borderRadius: "12px", border: "1px solid #fce8a6", whiteSpace: "nowrap" }} title="Cần bổ sung Khách hàng, Dự án, Thiết bị hoặc Số Serial">Thiếu thông tin</span>
                  )}
                </div>
              </div>

              <div className={styles.cardMainContent}>
                <div className={styles.cardBody}>
                  <h3 className={styles.subject}>{item.subject}</h3>
                  <p className={styles.contentSnippet}>
                    {item.content.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim()}
                  </p>
                </div>

                <div className={styles.cardMeta}>
                  <div className={styles.senderInfo}>
                    <Icon iconName="Contact" className={styles.metaIcon} />
                    <span>{item.senderName}{item.senderEmail ? ` (${item.senderEmail})` : ""}{item.senderPhone ? ` - SĐT: ${item.senderPhone}` : ""}</span>
                  </div>
                  <div className={styles.timeInfo}>
                    <Icon iconName="Clock" className={styles.metaIcon} />
                    <span>{new Date(item.receivedAt).toLocaleString("vi-VN")}</span>
                  </div>

                  {(item.suggestedCustomerId || item.suggestedProjectId || item.suggestedDeviceId || item.suggestedSerial || item.confirmedTicketId || item.sourceMessageId) && (
                    <div className={styles.metaChipsRow}>
                      {item.confirmedTicketId && (
                        <span className={`${styles.chip} ${styles.chipTicket}`} title="Mã Ticket chuyển đổi">
                          <Icon iconName="Ticket" /> {item.convertedTicketId || `TK-2026-${String(item.confirmedTicketId).padStart(3, "0")}`}
                        </span>
                      )}
                      {item.suggestedCustomerId && (
                        <span className={`${styles.chip} ${styles.chipCustomer}`} title="Khách hàng gợi ý">
                          <Icon iconName="Org" /> KH #{item.suggestedCustomerId}
                        </span>
                      )}
                      {item.suggestedProjectId && (
                        <span className={`${styles.chip} ${styles.chipProject}`} title="Dự án gợi ý">
                          <Icon iconName="ProjectCollection" /> Dự án #{item.suggestedProjectId}
                        </span>
                      )}
                      {item.suggestedDeviceId && (
                        <span className={`${styles.chip} ${styles.chipDevice}`} title="Thiết bị gợi ý">
                          <Icon iconName="Devices3" /> TB #{item.suggestedDeviceId}
                        </span>
                      )}
                      {item.suggestedSerial && (
                        <span className={`${styles.chip} ${styles.chipSerial}`} title="Số Serial gợi ý">
                          <Icon iconName="NumberField" /> SN #{item.suggestedSerial}
                        </span>
                      )}
                      {item.sourceMessageId && (
                        <span className={`${styles.chip} ${styles.chipMsg}`} title={`MsgID: ${item.sourceMessageId}`}>
                          <Icon iconName="Tag" /> Msg #{item.sourceMessageId.replace(/^<|>$/g, "").split("@")[0].slice(-10)}
                        </span>
                      )}
                    </div>
                  )}

                  {item.note && (
                    <div className={styles.noteBox}>
                      <strong>Ghi chú:</strong> {String(item.note).replace(/<[^>]*>/g, " ").replace(/&nbsp;/gi, " ").replace(/\s+/g, " ").trim()}
                    </div>
                  )}
                </div>

                {item.alerts && item.alerts.length > 0 && (
                  <div
                    className={styles.cardAlerts}
                    style={{
                      backgroundColor: severityInfo.alertBg,
                      borderLeftColor: severityInfo.alertBorder,
                      color: severityInfo.alertColor,
                    }}
                  >
                    <Icon
                      iconName={item.level === "Critical" ? "ErrorBadge" : "Warning"}
                      className={styles.alertIcon}
                      style={{ color: severityInfo.alertBorder }}
                    />
                    <span>{item.alerts[0].startsWith("Ghi nhận") ? "Cảnh báo tiếp nhận" : item.alerts[0]}</span>
                  </div>
                )}
              </div>

              <div className={styles.cardFooter}>
                <span className={styles.requestNum}>{item.requestNumber}</span>
                <ViewButton
                  variant="full"
                  label="Xem"
                  onClick={() => onOpenDetail(item)}
                />
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
};
