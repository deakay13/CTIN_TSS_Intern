import * as React from "react";
import styles from "./ProjectHistoryWidget.module.scss";
import { HomeCell } from "../../ui/HomeCell/HomeCell";
import type { IHomeWidgetProps } from "../../../models/IHomeWidget";
import { Icon } from "@fluentui/react/lib/Icon";
import { Persona, PersonaSize } from "@fluentui/react/lib/Persona";
import { Panel, PanelType } from "@fluentui/react/lib/Panel";
import { useHomeDashboard } from "../../../context/HomeDashboardContext";

const formatDate = (dateStr: string) => {
  const d = new Date(dateStr);
  return d.toLocaleString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "2-digit",
    year: "numeric"
  });
};

const getDotColorForAction = (action: string) => {
  switch (action) {
    case "Khởi tạo dự án":
      return "#059669";
    case "Cập nhật thông tin dự án":
    case "Cập nhật tự động":
      return "#006aad";
    case "Bật theo dõi dự án":
    case "Chọn lại dự án theo dõi":
      return "#f59e0b";
    case "Tạo nhật ký công việc mới":
    case "Cập nhật nhật ký công việc":
      return "#8b5cf6";
    case "Xoá dự án":
      return "#dc2626";
    default:
      return "#9ca3af";
  }
};

export const ProjectHistoryWidget: React.FC<IHomeWidgetProps> = ({ size }) => {
  const {
    loading,
    projectsError,
    trackedProjects,
    selectedProjectId,
  } = useHomeDashboard();

  const [isMobile, setIsMobile] = React.useState(
    typeof window !== "undefined" ? window.matchMedia("(max-width: 768px)").matches : false
  );
  
  const [isPanelOpen, setIsPanelOpen] = React.useState(false);

  React.useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.matchMedia("(max-width: 768px)").matches);
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  React.useEffect(() => {
    const onOpenPanel = () => {
      // Chỉ mở panel nếu đang ở giao diện mobile
      if (window.matchMedia("(max-width: 768px)").matches) {
        setIsPanelOpen(true);
      }
    };
    window.addEventListener("openProjectHistoryPanel", onOpenPanel);
    return () => window.removeEventListener("openProjectHistoryPanel", onOpenPanel);
  }, []);

  const selectedProject = trackedProjects.find((p) => p.id === selectedProjectId);
  const histories = selectedProject?.histories || [];
  const sortedHistories = [...histories].sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
  );

  const innerContent = (
    <div className={styles.historyContainer}>
      {!selectedProject ? (
        <div className={styles.emptyStateContainer}>
          <Icon iconName="Inbox" className={styles.emptyHistoryIcon} />
          <p className={styles.emptyHistory}>Chọn một dự án để xem lịch sử.</p>
        </div>
      ) : sortedHistories.length === 0 ? (
        <div className={styles.emptyStateContainer}>
          <Icon iconName="Inbox" className={styles.emptyHistoryIcon} />
          <p className={styles.emptyHistory}>Chưa có lịch sử hoạt động</p>
        </div>
      ) : (
        <div style={{ position: "relative", padding: "12px 16px" }}>
          <div className={styles.timelineLine} />
          {sortedHistories.map((item, idx) => {
            const dotColor = getDotColorForAction(item.action);
            return (
              <div key={idx} className={styles.historyItemWrapper}>
                <div className={styles.timelineDot} style={{ backgroundColor: dotColor }} />
                <div className={styles.headerRow}>
                  <span className={styles.historyAction}>{item.action}</span>
                  <span className={styles.historyTime}>{formatDate(item.timestamp)}</span>
                </div>
                {item.details && (
                  <p className={styles.historyDetails}>{item.details}</p>
                )}
                {item.actorName && (
                  <div className={styles.actorRow}>
                    <Persona
                      text={item.actorName}
                      size={PersonaSize.size32}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );

  if (isMobile) {
    return (
      <div className={styles.hiddenOnMobile}>
        <Panel
          isOpen={isPanelOpen}
          onDismiss={() => setIsPanelOpen(false)}
          type={PanelType.custom}
          customWidth="100%"
          headerText="Lịch sử dự án"
          closeButtonAriaLabel="Đóng"
          isLightDismiss={true}
        >
          {loading ? (
            <div className={styles.emptyStateContainer}>
              <p className={styles.emptyHistory}>Đang tải...</p>
            </div>
          ) : projectsError ? (
            <div className={styles.emptyStateContainer}>
              <p className={styles.emptyHistory}>{projectsError}</p>
            </div>
          ) : (
            innerContent
          )}
        </Panel>
      </div>
    );
  }

  // Desktop
  return (
    <HomeCell
      title="Lịch sử dự án"
      iconName="History"
      size={size}
      isLoading={loading}
      errorMessage={projectsError}
    >
      {innerContent}
    </HomeCell>
  );
};
