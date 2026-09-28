import * as React from "react";
import { Checkbox, Icon } from "@fluentui/react";
import ViewButton from "@core/ui/buttons/ViewButton";
import type { IIntakeRequest } from "../../models/IIntakeRequest";
import { getIntakeNoteDisplay } from "../../helpers/intakeNotePresentation";
import { getIntakeStatusLabel, hasCreatedTicket, isActionableIntake } from "../../helpers/intakeStatus";
import { getIntakeEmailClassificationReasonLabel } from "../../email/presentation/intakeEmailClassificationPresentation";
import styles from "./IntakeList.module.scss";

export interface IIntakeCardItemProps {
  item: IIntakeRequest;
  onOpenDetail(item: IIntakeRequest): void;
  selectable?: boolean;
  selected?: boolean;
  onSelectionChange?(item: IIntakeRequest, selected: boolean): void;
}

const SOURCE_ICON_MAP: Record<string, string> = {
  Email: "Mail", Hotline: "Phone", Phone: "Phone",
  Teams: "TeamsLogo", Zalo: "Message", Chat: "Chat", Portal: "Globe",
};

export const SEVERITY_CONFIG: Record<string, { label: string; bg: string; color: string; border: string; alertBg: string; alertBorder: string; alertColor: string }> = {
  Critical: { label: "CRITICAL", bg: "#fef2f2", color: "#dc2626", border: "#fca5a5", alertBg: "#fef2f2", alertBorder: "#dc2626", alertColor: "#991b1b" },
  High: { label: "HIGH", bg: "#fff7ed", color: "#ea580c", border: "#fdba74", alertBg: "#fff7ed", alertBorder: "#ea580c", alertColor: "#9a3412" },
  Medium: { label: "MEDIUM", bg: "#eff6ff", color: "#2563eb", border: "#93c5fd", alertBg: "#eff6ff", alertBorder: "#2563eb", alertColor: "#1e40af" },
  Low: { label: "LOW", bg: "#f0fdf4", color: "#16a34a", border: "#86efac", alertBg: "#f0fdf4", alertBorder: "#16a34a", alertColor: "#166534" },
};

type IntakeBadgeTone = "success" | "danger" | "warning";

const INTAKE_BADGE_STYLES: Record<IntakeBadgeTone, React.CSSProperties> = {
  success: { background: "#dff6dd", color: "#107c10", border: "1px solid #c1e4be" },
  danger: { background: "#fde7e9", color: "#a4262c", border: "1px solid #f6c0c6" },
  warning: { background: "#fff4ce", color: "#8a5300", border: "1px solid #fce8a6" },
};

const renderIntakeBadge = (
  label: React.ReactNode,
  tone: IntakeBadgeTone,
  title?: string,
  ariaLabel?: string,
): React.ReactElement => (
  <span
    className={styles.chip}
    style={{ ...INTAKE_BADGE_STYLES[tone], borderRadius: "12px", padding: "2px 8px", width: "auto" }}
    title={title}
    role="status"
    aria-label={ariaLabel}
  >
    {label}
  </span>
);

const SOURCE_GROUP_STYLE: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: "8px",
  flexWrap: "wrap",
  minWidth: 0,
};

const STATUS_ROW_STYLE: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "flex-end",
  flexWrap: "wrap",
  flex: "none",
  width: "100%",
  gap: "4px",
};

export const IntakeCardItem: React.FC<IIntakeCardItemProps> = ({ item, onOpenDetail, selectable, selected, onSelectionChange }) => {
  const iconName = SOURCE_ICON_MAP[item.source] || "Message";
  const displayNote = getIntakeNoteDisplay(item.note);
  const ticketCreated = hasCreatedTicket(item);
  const actionable = isActionableIntake(item);
  const classificationReasonLabel = getIntakeEmailClassificationReasonLabel(item.classificationReason);
  const val = String(item.level || item.severityCode || "").trim();
  const hasMissingSystemInfo = actionable && (!item.suggestedCustomerId || !item.suggestedProjectId || !item.suggestedDeviceId || !item.suggestedSerial);
  const hasWorkflowStatus = actionable || ticketCreated || item.status === "Rejected" || item.status === "Duplicate" || item.status === "NeedsReview" || item.status === "Routed";
  const hasAttentionFlags = (ticketCreated && !item.isReplied) || hasMissingSystemInfo;
  let severityInfo = SEVERITY_CONFIG.Medium;
  if (/P1|critical|svrt-04|svrt4/i.test(val)) severityInfo = SEVERITY_CONFIG.Critical;
  else if (/P2|high|svrt-03|svrt3/i.test(val)) severityInfo = SEVERITY_CONFIG.High;
  else if (/P3|medium|svrt-02|svrt2/i.test(val)) severityInfo = SEVERITY_CONFIG.Medium;
  else if (/P4|low|svrt-01|svrt1/i.test(val)) severityInfo = SEVERITY_CONFIG.Low;

  return (
    <article className={styles.card} data-intake-id={item.id}>
      <div className={styles.cardHeader}>
        <div style={SOURCE_GROUP_STYLE}>
          {selectable && (
            <Checkbox
              checked={selected}
              styles={{ checkbox: { borderRadius: "50%" } }}
              ariaLabel={`Chọn ${item.requestNumber}`}
              onChange={(_, checked) => onSelectionChange?.(item, checked === true)}
            />
          )}
          <div className={styles.sourceBadge}>
            <Icon iconName={iconName} className={styles.sourceIcon} />
            <span>{item.source}</span>
          </div>
        </div>
        {(hasWorkflowStatus || hasAttentionFlags) && (
          <div className={styles.headerBadges}>
            <div style={STATUS_ROW_STYLE}>
              {actionable && renderIntakeBadge(getIntakeStatusLabel(item), "success")}
              {ticketCreated && renderIntakeBadge("Đã tạo", "success")}
              {(item.status === "Rejected" || item.status === "Duplicate") && renderIntakeBadge(
                item.status === "Duplicate" ? "Trùng lặp" : "Từ chối",
                "danger",
              )}
              {/* INT-EMAIL-02: NeedsReview – visible badge for intake employee */}
              {item.status === "NeedsReview" && renderIntakeBadge(
                <>
                  <Icon iconName="Info" style={{ marginRight: "3px", fontSize: "10px" }} />
                  Chờ xem xét
                </>,
                "warning",
                `Lý do: ${classificationReasonLabel}`,
                "Chờ xem xét: yêu cầu cần xem xét thủ công",
              )}
              {item.status === "Routed" && renderIntakeBadge("Đã chuyển Ticket", "success")}
              {ticketCreated && !item.isReplied && renderIntakeBadge(
                "Chưa phản hồi",
                "danger",
                "Cần gửi Email phản hồi cho khách hàng",
              )}
              {hasMissingSystemInfo && renderIntakeBadge(
                "Thiếu thông tin",
                "warning",
                "Cần bổ sung Khách hàng, Dự án, Thiết bị hoặc Số Serial",
              )}
            </div>
          </div>
        )}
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

          <div className={styles.linkedInfo}>
            <span className={styles.metaSectionLabel}>Liên kết hệ thống</span>
            {(item.suggestedCustomerId || item.suggestedProjectId || item.suggestedDeviceId || item.suggestedSerial || ticketCreated || item.sourceMessageId) ? (
              <div className={styles.metaChipsRow}>
                {ticketCreated && (
                  <span className={`${styles.chip} ${styles.chipTicket}`} title="Mã Ticket chuyển đổi">
                    <Icon iconName="Ticket" /> Ticket: {item.convertedTicketId || (item.confirmedTicketId ? `TK-2026-${String(item.confirmedTicketId).padStart(3, "0")}` : "Đã tạo")}
                  </span>
                )}
                {item.suggestedCustomerId && (
                  <span className={`${styles.chip} ${styles.chipCustomer}`} title="Khách hàng gợi ý">
                    <Icon iconName="Org" /> KH: {item.suggestedCustomerId}
                  </span>
                )}
                {item.suggestedProjectId && (
                  <span className={`${styles.chip} ${styles.chipProject}`} title="Dự án gợi ý">
                    <Icon iconName="ProjectCollection" /> Dự án: {item.suggestedProjectId}
                  </span>
                )}
                {item.suggestedDeviceId && (
                  <span className={`${styles.chip} ${styles.chipDevice}`} title="Thiết bị gợi ý">
                    <Icon iconName="Devices3" /> TB: {item.suggestedDeviceId}
                  </span>
                )}
                {item.suggestedSerial && (
                  <span className={`${styles.chip} ${styles.chipSerial}`} title="Số Serial gợi ý">
                    <Icon iconName="NumberField" /> SN: {item.suggestedSerial}
                  </span>
                )}
                {item.sourceMessageId && (
                  <span className={`${styles.chip} ${styles.chipMsg}`} title={`MsgID: ${item.sourceMessageId}`}>
                    <Icon iconName="Tag" /> Msg: {item.sourceMessageId.replace(/^<|>$/g, "").split("@")[0].slice(-10)}
                  </span>
                )}
              </div>
            ) : (
              <em style={{ color: "#a19f9d", fontSize: "11px" }}>Chưa có liên kết</em>
            )}
          </div>

          {displayNote && (
            <div className={styles.noteBox}>
              <strong>Ghi chú:</strong> {displayNote}
            </div>
          )}

          {/* INT-EMAIL-02: Classification reason – visible for NeedsReview items only */}
          {item.status === "NeedsReview" && item.classificationReason && (
            <div
              className={styles.noteBox}
              role="status"
              aria-label={`Lý do chờ xem xét: ${classificationReasonLabel}`}
            >
              <Icon iconName="Warning" style={{ marginRight: "4px", color: "#b25400", fontSize: "12px" }} />
              <strong>Lý do xem xét:</strong> {classificationReasonLabel}
            </div>
          )}
        </div>

        {item.alerts && item.alerts.length > 0 && (
          <div className={styles.cardAlerts} style={{ backgroundColor: severityInfo.alertBg, borderLeftColor: severityInfo.alertBorder, color: severityInfo.alertColor }}>
            <Icon iconName={item.level === "Critical" ? "ErrorBadge" : "Warning"} className={styles.alertIcon} style={{ color: severityInfo.alertBorder }} />
            <span>{item.alerts[0].startsWith("Ghi nhận") ? "Cảnh báo tiếp nhận" : item.alerts[0]}</span>
          </div>
        )}
      </div>

      <div className={styles.cardFooter}>
        <ViewButton variant="full" label="Xem" onClick={() => onOpenDetail(item)} />
      </div>
    </article>
  );
};
