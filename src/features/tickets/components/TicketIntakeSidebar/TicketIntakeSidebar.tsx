import * as React from "react";
import { Icon } from "@fluentui/react";
import InlineAlert from "@core/ui/InlineAlert/InlineAlert";
import type { IIntakeRequest } from "../../models/IIntakeRequest";
import styles from "./TicketIntakeSidebar.module.scss";

export interface ITicketIntakeSidebarProps {
  activeAlerts: readonly string[];
  activeNotifications?: readonly string[];
  requests?: readonly IIntakeRequest[];
  maxVisibleAlerts?: number;
}

interface IChannelStat {
  name: string;
  count: number;
  percentage: number;
  color: string;
}

export const TicketIntakeSidebar: React.FC<ITicketIntakeSidebarProps> = ({
  activeAlerts,
  activeNotifications = [
    "Lịch bảo trì máy chủ Gateway định kỳ vào 23:00 hôm nay.",
    "Hệ thống tự động đồng bộ 100% log tổng đài Hotline.",
  ],
  requests = [],
  maxVisibleAlerts = 3,
}) => {
  const [showAllAlerts, setShowAllAlerts] = React.useState(false);

  const displayedAlerts = showAllAlerts ? activeAlerts : activeAlerts.slice(0, maxVisibleAlerts);
  const remainingCount = activeAlerts.length - maxVisibleAlerts;

  // Tính toán động tỉ lệ Phân bổ Kênh Tiếp nhận từ dữ liệu danh sách phiếu
  const channelStats: IChannelStat[] = React.useMemo(() => {
    if (!requests || requests.length === 0) {
      return [
        { name: "Email", count: 14, percentage: 40, color: "#2563eb" },
        { name: "Hotline", count: 9, percentage: 25, color: "#dc2626" },
        { name: "MS Teams / Zalo", count: 7, percentage: 20, color: "#9333ea" },
        { name: "Live Chat / Portal", count: 4, percentage: 15, color: "#16a34a" },
      ];
    }

    const total = requests.length;
    const emailCount = requests.filter((r) => r.source === "Email").length;
    const hotlineCount = requests.filter((r) => r.source === "Hotline" || r.source === "Phone").length;
    const teamsZaloCount = requests.filter((r) => r.source === "Teams" || r.source === "Zalo").length;
    const chatPortalCount = requests.filter((r) => r.source === "Chat" || r.source === "Portal").length;

    return [
      { name: "Email", count: emailCount, percentage: Math.round((emailCount / total) * 100) || 0, color: "#2563eb" },
      { name: "Hotline", count: hotlineCount, percentage: Math.round((hotlineCount / total) * 100) || 0, color: "#dc2626" },
      { name: "MS Teams / Zalo", count: teamsZaloCount, percentage: Math.round((teamsZaloCount / total) * 100) || 0, color: "#9333ea" },
      { name: "Live Chat / Portal", count: chatPortalCount, percentage: Math.round((chatPortalCount / total) * 100) || 0, color: "#16a34a" },
    ];
  }, [requests]);

  return (
    <div className={styles.sidebarContainer}>
      {/* 1. Critical Escalation Card */}
      <div className={styles.sidebarCard}>
        <div className={styles.cardHeader}>
          <div className={`${styles.headerIconWrapper} ${styles.redWrapper}`}>
            <Icon iconName="ErrorBadge" />
          </div>
          <div className={styles.headerTitleRow}>
            <h3 className={styles.cardTitle}>Cảnh báo Khẩn cấp</h3>
            {activeAlerts.length > 0 && (
              <span className={styles.countBadge}>{activeAlerts.length}</span>
            )}
          </div>
        </div>

        <div className={styles.cardBody}>
          {activeAlerts.length > 0 ? (
            <div className={styles.alertsList}>
              {displayedAlerts.map((alert, idx) => {
                const isCritical = alert.toLowerCase().includes("khẩn cấp") || alert.toLowerCase().includes("sự cố");
                return (
                  <InlineAlert
                    key={idx}
                    type={isCritical ? "error" : "warning"}
                    message={alert}
                  />
                );
              })}

              {activeAlerts.length > maxVisibleAlerts && (
                <button
                  type="button"
                  className={styles.toggleAlertsBtn}
                  onClick={() => setShowAllAlerts((prev) => !prev)}
                >
                  {showAllAlerts
                    ? "Thu gọn cảnh báo"
                    : `Xem thêm ${remainingCount} cảnh báo khẩn cấp khác...`}
                </button>
              )}
            </div>
          ) : (
            <p className={styles.emptyAlert}>Hiện không có cảnh báo gián đoạn dịch vụ nào.</p>
          )}
        </div>
      </div>

      {/* 2. System / Informational Notifications Card */}
      {activeNotifications.length > 0 && (
        <div className={styles.sidebarCard}>
          <div className={styles.cardHeader}>
            <div className={`${styles.headerIconWrapper} ${styles.blueWrapper}`}>
              <Icon iconName="Info" />
            </div>
            <h3 className={styles.cardTitle}>Thông báo Vận hành</h3>
          </div>
          <div className={styles.cardBody}>
            <div className={styles.alertsList}>
              {activeNotifications.map((notif, idx) => (
                <InlineAlert key={idx} type="info" message={notif} />
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 3. Channel Distribution Card */}
      <div className={styles.sidebarCard}>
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
                  <div
                    className={styles.progressBarFill}
                    style={{ width: `${stat.percentage}%`, backgroundColor: stat.color }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
