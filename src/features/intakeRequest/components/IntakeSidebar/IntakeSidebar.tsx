import * as React from "react";
import { Icon } from "@fluentui/react";
import InlineAlert from "@core/ui/InlineAlert/InlineAlert";
import type { IIntakeRequest } from "../../models/IIntakeRequest";
import { IntakeNotificationsModal } from "../IntakeNotificationsModal/IntakeNotificationsModal";
import styles from "./IntakeSidebar.module.scss";

export interface IIntakeSidebarProps {
  activeAlerts: readonly string[];
  activeNotifications?: readonly string[];
  unrepliedNotifications?: readonly string[];
  requests?: readonly IIntakeRequest[];
  maxVisibleAlerts?: number;
}

interface IChannelStat {
  name: string;
  count: number;
  percentage: number;
  color: string;
}

export const IntakeSidebar: React.FC<IIntakeSidebarProps> = ({
  activeAlerts,
  activeNotifications = [],
  unrepliedNotifications = [],
  requests = [],
  maxVisibleAlerts = 2,
}) => {
  const [modalConfig, setModalConfig] = React.useState<{
    isOpen: boolean; title: string; headerIcon: string; items: readonly string[]; kind: "alert" | "notification";
  }>({ isOpen: false, title: "", headerIcon: "Info", items: [], kind: "notification" });

  const channelStats: IChannelStat[] = React.useMemo(() => {
    if (!requests || requests.length === 0) {
      return [
        { name: "Email", count: 0, percentage: 0, color: "#2563eb" },
        { name: "Hotline", count: 0, percentage: 0, color: "#dc2626" },
        { name: "MS Teams", count: 0, percentage: 0, color: "#6264a7" },
        { name: "Zalo", count: 0, percentage: 0, color: "#0068ff" },
        { name: "Live Chat", count: 0, percentage: 0, color: "#059669" },
        { name: "Portal", count: 0, percentage: 0, color: "#ea580c" },
      ];
    }
    const total = requests.length;
    const countBy = (src: string) => requests.filter((r) => r.source === src || (src === "Hotline" && r.source === "Phone")).length;
    return [
      { name: "Email", count: countBy("Email"), percentage: Math.round((countBy("Email") / total) * 100) || 0, color: "#2563eb" },
      { name: "Hotline", count: countBy("Hotline"), percentage: Math.round((countBy("Hotline") / total) * 100) || 0, color: "#dc2626" },
      { name: "MS Teams", count: countBy("Teams"), percentage: Math.round((countBy("Teams") / total) * 100) || 0, color: "#6264a7" },
      { name: "Zalo", count: countBy("Zalo"), percentage: Math.round((countBy("Zalo") / total) * 100) || 0, color: "#0068ff" },
      { name: "Live Chat", count: countBy("Chat"), percentage: Math.round((countBy("Chat") / total) * 100) || 0, color: "#059669" },
      { name: "Portal", count: countBy("Portal"), percentage: Math.round((countBy("Portal") / total) * 100) || 0, color: "#ea580c" },
    ];
  }, [requests]);

  const renderSection = (title: string, icon: string, items: readonly string[], kind: "alert" | "notification", emptyText: string, alertType: "warning" | "info" | "error" = "warning") => {
    const displayed = items.slice(0, maxVisibleAlerts);
    return (
      <div className={styles.sidebarCard}>
        <div className={styles.cardHeader}>
          <div className={`${styles.headerIconWrapper} ${alertType === "error" ? styles.redWrapper : alertType === "info" ? styles.blueWrapper : styles.orangeWrapper}`}>
            <Icon iconName={icon} />
          </div>
          <div className={styles.headerTitleRow}>
            <h3 className={styles.cardTitle}>{title}</h3>
            <span className={styles.countBadge}>{items.length}</span>
          </div>
        </div>
        <div className={styles.cardBody}>
          {items.length > 0 ? (
            <div className={styles.alertsList}>
              {displayed.map((msg, idx) => (
                <InlineAlert key={idx} type={alertType} message={msg} />
              ))}
              {items.length > maxVisibleAlerts && (
                <button type="button" className={styles.toggleAlertsBtn} onClick={() => setModalConfig({ isOpen: true, title: `Tất cả ${title}`, headerIcon: icon, items, kind })}>
                  {`Xem tất cả ${items.length} thông báo... →`}
                </button>
              )}
            </div>
          ) : (
            <p className={styles.emptyAlert}>{emptyText}</p>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className={styles.sidebarContainer}>
      {renderSection("Cảnh báo Ưu tiên Khẩn cấp", "Warning", activeAlerts, "alert", "Hiện không có cảnh báo ưu tiên khẩn cấp nào.", "warning")}
      {renderSection("Thông báo Intake chờ bổ sung", "Ringer", activeNotifications, "notification", "Hiện không có thông báo Intake cần bổ sung thông tin nào.", "info")}
      {renderSection("Thông báo chưa phản hồi khách hàng", "MailAlert", unrepliedNotifications, "notification", "Hiện không có thông báo chưa phản hồi khách hàng nào.", "error")}

      {/* Phân bổ Kênh */}
      <div className={`${styles.sidebarCard} ${styles.stretchCard}`}>
        <div className={styles.cardHeader}>
          <div className={`${styles.headerIconWrapper} ${styles.purpleWrapper}`}>
            <Icon iconName="PieSingle" />
          </div>
          <h3 className={styles.cardTitle}>Phân bổ Kênh Tiếp nhận</h3>
        </div>
        <div className={styles.cardBody}>
          <div className={styles.statsList}>
            {channelStats.map((stat, idx) => (
              <div key={idx} className={styles.statItem}>
                <div className={styles.statLabelRow}>
                  <span className={styles.statName}>{stat.name}</span>
                  <span className={styles.statCount}>{stat.count} ({stat.percentage}%)</span>
                </div>
                <div className={styles.progressBarBg}>
                  <div className={styles.progressBarFill} style={{ width: `${stat.percentage}%`, backgroundColor: stat.color }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <IntakeNotificationsModal
        isOpen={modalConfig.isOpen}
        onClose={() => setModalConfig((prev) => ({ ...prev, isOpen: false }))}
        title={modalConfig.title}
        headerIcon={modalConfig.headerIcon}
        items={modalConfig.items}
        kind={modalConfig.kind}
      />
    </div>
  );
};
