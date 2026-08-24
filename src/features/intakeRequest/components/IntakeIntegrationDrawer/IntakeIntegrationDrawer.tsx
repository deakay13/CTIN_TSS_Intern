import * as React from "react";
import { Icon } from "@fluentui/react";

import ActionButton from "@core/ui/buttons/ActionButton";
import InlineAlert from "@core/ui/InlineAlert/InlineAlert";
import { PageState } from "@core/ui/page/PageState";
import SidePanel from "@core/ui/SidePanel/SidePanel";
import DataTable, { Column } from "@core/ui/table/DataTable";

import type { IIntakeIntegrationLog } from "../../models/IIntakeRequest";
import styles from "./IntakeIntegrationDrawer.module.scss";

export interface IIntakeIntegrationDrawerProps {
  isOpen: boolean;
  onClose(): void;
  logs: readonly IIntakeIntegrationLog[];
  isLoading?: boolean;
  onRetrySync(channelId: number): Promise<void>;
}

export const IntakeIntegrationDrawer: React.FC<IIntakeIntegrationDrawerProps> = ({
  isOpen,
  onClose,
  logs,
  isLoading = false,
  onRetrySync,
}) => {
  const [retryingId, setRetryingId] = React.useState<number | null>(null);

  const handleRetry = async (id: number) => {
    setRetryingId(id);
    try {
      await onRetrySync(id);
    } finally {
      setRetryingId(null);
    }
  };

  const columns: Column<IIntakeIntegrationLog>[] = React.useMemo(
    () => [
      {
        id: "channelName",
        title: "Tên Kênh Tích Hợp & Endpoint API",
        width: "280px",
        render: (item) => (
          <div className={styles.channelCol}>
            <span className={styles.channelTitle}>{item.channelName}</span>
            <span className={styles.endpointText}>{item.endpoint}</span>
          </div>
        ),
      },
      {
        id: "status",
        title: "Trạng thái",
        width: "120px",
        render: (item) => {
          const isError = item.status === "Error";
          return (
            <span className={`${styles.statusBadge} ${isError ? styles.errorBadge : styles.successBadge}`}>
              <Icon iconName={isError ? "ErrorBadge" : "CheckMark"} />
              {isError ? "Lỗi kết nối" : "Ổn định"}
            </span>
          );
        },
      },
      {
        id: "lastSyncTime",
        title: "Thời gian Sync gần nhất",
        width: "160px",
        render: (item) => (
          <span className={styles.timeText}>
            {new Date(item.lastSyncTime).toLocaleString("vi-VN")}
          </span>
        ),
      },
      {
        id: "recordsProcessed",
        title: "Số bản ghi",
        width: "100px",
        align: "center",
        render: (item) => <strong>{item.recordsProcessed}</strong>,
      },
      {
        id: "actions",
        title: "Thao tác",
        width: "120px",
        align: "center",
        render: (item) => (
          <ActionButton
            iconName="Refresh"
            label={retryingId === item.id ? "Đang thử..." : "Thử lại"}
            variant="ghost"
            onClick={() => void handleRetry(item.id)}
            disabled={retryingId === item.id}
          />
        ),
      },
    ],
    [retryingId],
  );

  const errorLogs = logs.filter((l) => l.status === "Error");

  return (
    <SidePanel
      isOpen={isOpen}
      onClose={onClose}
      title="Nhật Ký Tích Hợp & Kết Nối Kênh Viễn Thông"
      headerIcon="PlugConnected"
      width="wide"
      allowFullscreen={true}
    >
      <div className={styles.drawerContainer}>
        {errorLogs.length > 0 && (
          <div className={styles.errorAlertSection}>
            {errorLogs.map((log) => (
              <InlineAlert
                key={log.id}
                type="error"
                message={`Cảnh báo Kênh [${log.channelName}]: ${log.errorMessage}`}
              />
            ))}
          </div>
        )}

        <div className={styles.summaryBar}>
          <div className={styles.summaryCard}>
            <span className={styles.sumLabel}>Tổng số Kênh tích hợp:</span>
            <strong>{logs.length} kênh</strong>
          </div>
          <div className={styles.summaryCard}>
            <span className={styles.sumLabel}>Kênh hoạt động tốt:</span>
            <strong className={styles.greenText}>{logs.filter((l) => l.status === "Success").length} kênh</strong>
          </div>
          <div className={styles.summaryCard}>
            <span className={styles.sumLabel}>Kênh có lỗi kết nối:</span>
            <strong className={styles.redText}>{errorLogs.length} kênh</strong>
          </div>
        </div>

        {isLoading ? (
          <PageState kind="loading" message="Đang tải nhật ký kết nối API..." />
        ) : (
          <div className={styles.tableWrapper}>
            <DataTable
              items={[...logs]}
              columns={columns}
              emptyTitle="Không có dữ liệu nhật ký"
              emptyDescription="Chưa ghi nhận log tích hợp kết nối nào."
            />
          </div>
        )}
      </div>
    </SidePanel>
  );
};
