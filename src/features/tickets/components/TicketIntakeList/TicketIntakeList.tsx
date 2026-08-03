import * as React from "react";
import { Icon } from "@fluentui/react";

import ViewButton from "@core/ui/buttons/ViewButton";
import { PageState } from "@core/ui/page/PageState";

import type { IIntakeRequest } from "../../models/IIntakeRequest";
import styles from "./TicketIntakeList.module.scss";

export interface ITicketIntakeListProps {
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

export const TicketIntakeList: React.FC<ITicketIntakeListProps> = ({
  isLoading,
  error,
  items,
  isMobile,
  onOpenDetail,
}) => {
  if (isLoading) return <PageState kind="loading" message="Đang tải dữ liệu tiếp nhận..." />;
  if (error) return <PageState kind="error" message={error} />;
  if (items.length === 0) return <PageState kind="empty" message="Chưa ghi nhận yêu cầu hỗ trợ nào phù hợp với bộ lọc." />;

  return (
    <div className={styles.container}>
      <div className={`${styles.listGrid} ${isMobile ? styles.mobileGrid : ""}`}>
        {items.map((item) => {
          const iconName = SOURCE_ICON_MAP[item.source] || "Message";
          const severityInfo = SEVERITY_CONFIG[item.severity || "Medium"] || SEVERITY_CONFIG.Medium;

          return (
            <article key={item.id} className={styles.card} data-intake-id={item.id}>
              <div className={styles.cardHeader}>
                <div className={styles.sourceBadge}>
                  <Icon iconName={iconName} className={styles.sourceIcon} />
                  <span>{item.source}</span>
                </div>
                <span
                  className={styles.severityTag}
                  style={{
                    backgroundColor: severityInfo.bg,
                    color: severityInfo.color,
                    borderColor: severityInfo.border,
                  }}
                >
                  {item.severity || "Medium"}
                </span>
              </div>

              <div className={styles.cardBody}>
                <h3 className={styles.subject}>{item.subject}</h3>
                <p className={styles.contentSnippet}>{item.content}</p>
              </div>

              <div className={styles.cardMeta}>
                <div className={styles.senderInfo}>
                  <Icon iconName="Contact" className={styles.metaIcon} />
                  <span>{item.senderName} ({item.senderEmail})</span>
                </div>
                <div className={styles.timeInfo}>
                  <Icon iconName="Clock" className={styles.metaIcon} />
                  <span>{new Date(item.receivedAt).toLocaleString("vi-VN")}</span>
                </div>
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
                    iconName={item.severity === "Critical" ? "ErrorBadge" : "Warning"}
                    className={styles.alertIcon}
                    style={{ color: severityInfo.alertBorder }}
                  />
                  <span>{item.alerts[0]}</span>
                </div>
              )}

              <div className={styles.cardFooter}>
                <span className={styles.requestNum}>{item.requestNumber}</span>
                <ViewButton
                  variant="full"
                  label="Xem thông tin"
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
