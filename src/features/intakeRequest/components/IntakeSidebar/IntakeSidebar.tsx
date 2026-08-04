import * as React from "react";
import { Icon } from "@fluentui/react";
import InlineAlert from "@core/ui/InlineAlert/InlineAlert";
import type { IIntakeRequest } from "../../models/IIntakeRequest";
import { IntakeNotificationsModal } from "../IntakeNotificationsModal/IntakeNotificationsModal";
import styles from "./IntakeSidebar.module.scss";

export interface IIntakeSidebarProps {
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

export const IntakeSidebar: React.FC<IIntakeSidebarProps> = ({
  activeAlerts,
  activeNotifications = [
    "Thông báo: Tổng đài Hotline 1900-xxxx hỗ trợ 24/7 đang vận hành ổn định.",
    "Lịch bảo trì: Nâng cấp đường truyền Leased Line Datacenter vào 23:00 hôm nay.",
    "Quy trình nghiệp vụ: Đã cập nhật biểu mẫu RMA đổi trả thiết bị viễn thông Cisco/Fortinet.",
    "Tích hợp hệ thống: Kênh MS Teams Bot & Zalo OA đã hoàn tất đồng bộ với bộ phận HTKT.",
    "Cảnh báo hạ tầng: Nhắc nhở gia hạn chứng thư SSL máy chủ Gateway trước ngày 10/08/2026.",
  ],
  requests = [],
  maxVisibleAlerts = 2,
}) => {
  const [modalConfig, setModalConfig] = React.useState<{
    isOpen: boolean;
    title: string;
    headerIcon: string;
    items: readonly string[];
    kind: "alert" | "notification";
  }>({
    isOpen: false,
    title: "",
    headerIcon: "Info",
    items: [],
    kind: "notification",
  });

  const displayedAlerts = activeAlerts.slice(0, maxVisibleAlerts);
  const displayedNotifications = activeNotifications.slice(0, maxVisibleAlerts);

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

  const openAlertsModal = () => {
    setModalConfig({
      isOpen: true,
      title: "Danh Sách Cảnh Báo Khẩn Cấp",
      headerIcon: "ErrorBadge",
      items: activeAlerts,
      kind: "alert",
    });
  };

  const openNotificationsModal = () => {
    setModalConfig({
      isOpen: true,
      title: "Danh Sách Thông Báo Vận Hành",
      headerIcon: "Info",
      items: activeNotifications,
      kind: "notification",
    });
  };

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
                  onClick={openAlertsModal}
                >
                  {`Xem tất cả ${activeAlerts.length} cảnh báo... →`}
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
            <div className={styles.headerTitleRow}>
              <h3 className={styles.cardTitle}>Thông báo Vận hành</h3>
              <span className={styles.blueCountBadge}>{activeNotifications.length}</span>
            </div>
          </div>
          <div className={styles.cardBody}>
            <div className={styles.alertsList}>
              {displayedNotifications.map((notif, idx) => (
                <InlineAlert key={idx} type="info" message={notif} />
              ))}

              {activeNotifications.length > maxVisibleAlerts && (
                <button
                  type="button"
                  className={styles.toggleAlertsBtn}
                  onClick={openNotificationsModal}
                >
                  {`Xem tất cả ${activeNotifications.length} thông báo... →`}
                </button>
              )}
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

      {/* Popup Modal Xem Tất Cả Thông Báo Có Phân Trang & Tìm Kiếm */}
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
