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
  const displayedUnreplied = unrepliedNotifications.slice(0, maxVisibleAlerts);

  // Tính toán động tỉ lệ Phân bổ Kênh Tiếp nhận từ dữ liệu danh sách phiếu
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
    const emailCount = requests.filter((r) => r.source === "Email").length;
    const hotlineCount = requests.filter((r) => r.source === "Hotline" || r.source === "Phone").length;
    const teamsCount = requests.filter((r) => r.source === "Teams").length;
    const zaloCount = requests.filter((r) => r.source === "Zalo").length;
    const chatCount = requests.filter((r) => r.source === "Chat").length;
    const portalCount = requests.filter((r) => r.source === "Portal").length;

    return [
      { name: "Email", count: emailCount, percentage: Math.round((emailCount / total) * 100) || 0, color: "#2563eb" },
      { name: "Hotline", count: hotlineCount, percentage: Math.round((hotlineCount / total) * 100) || 0, color: "#dc2626" },
      { name: "MS Teams", count: teamsCount, percentage: Math.round((teamsCount / total) * 100) || 0, color: "#6264a7" },
      { name: "Zalo", count: zaloCount, percentage: Math.round((zaloCount / total) * 100) || 0, color: "#0068ff" },
      { name: "Live Chat", count: chatCount, percentage: Math.round((chatCount / total) * 100) || 0, color: "#059669" },
      { name: "Portal", count: portalCount, percentage: Math.round((portalCount / total) * 100) || 0, color: "#ea580c" },
    ];
  }, [requests]);

  const openAlertsModal = () => {
    setModalConfig({
      isOpen: true,
      title: "Danh Sách Thông Báo Cho Intake Mới Nhận",
      headerIcon: "ErrorBadge",
      items: activeAlerts,
      kind: "alert",
    });
  };

  const openNotificationsModal = () => {
    setModalConfig({
      isOpen: true,
      title: "Danh Sách Thông Báo Intake Cần Bổ Sung Thông Tin",
      headerIcon: "Info",
      items: activeNotifications,
      kind: "notification",
    });
  };

  const openUnrepliedModal = () => {
    setModalConfig({
      isOpen: true,
      title: "Danh Sách Thông Báo Chưa Phản Hồi Khách Hàng",
      headerIcon: "MailAlert",
      items: unrepliedNotifications,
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
            <h3 className={styles.cardTitle}>Thông báo cho Intake mới nhận</h3>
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
                  {`Xem tất cả ${activeAlerts.length} thông báo... →`}
                </button>
              )}
            </div>
          ) : (
            <p className={styles.emptyAlert}>Hiện không có thông báo cho Intake mới nhận nào.</p>
          )}
        </div>
      </div>

      {/* 2. System / Informational Notifications Card */}
      <div className={styles.sidebarCard}>
        <div className={styles.cardHeader}>
          <div className={`${styles.headerIconWrapper} ${styles.blueWrapper}`}>
            <Icon iconName="Info" />
          </div>
          <div className={styles.headerTitleRow}>
            <h3 className={styles.cardTitle}>Thông báo Intake cần bổ sung thông tin</h3>
            <span className={styles.blueCountBadge}>{activeNotifications.length}</span>
          </div>
        </div>
        <div className={styles.cardBody}>
          {activeNotifications.length > 0 ? (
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
          ) : (
            <p className={styles.emptyAlert}>Hiện không có thông báo Intake cần bổ sung thông tin nào.</p>
          )}
        </div>
      </div>

      {/* 2.5 Unreplied Notifications Card */}
      <div className={styles.sidebarCard}>
        <div className={styles.cardHeader}>
          <div className={`${styles.headerIconWrapper} ${styles.redWrapper}`}>
            <Icon iconName="MailAlert" />
          </div>
          <div className={styles.headerTitleRow}>
            <h3 className={styles.cardTitle}>Thông báo chưa phản hồi khách hàng</h3>
            <span className={styles.countBadge}>{unrepliedNotifications.length}</span>
          </div>
        </div>
        <div className={styles.cardBody}>
          {unrepliedNotifications.length > 0 ? (
            <div className={styles.alertsList}>
              {displayedUnreplied.map((notif, idx) => (
                <InlineAlert key={idx} type="error" message={notif} />
              ))}

              {unrepliedNotifications.length > maxVisibleAlerts && (
                <button
                  type="button"
                  className={styles.toggleAlertsBtn}
                  onClick={openUnrepliedModal}
                >
                  {`Xem tất cả ${unrepliedNotifications.length} thông báo... →`}
                </button>
              )}
            </div>
          ) : (
            <p className={styles.emptyAlert}>Hiện không có thông báo chưa phản hồi khách hàng nào.</p>
          )}
        </div>
      </div>

      {/* 3. Channel Distribution Card */}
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
