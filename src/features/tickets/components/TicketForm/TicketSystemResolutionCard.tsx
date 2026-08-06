import * as React from "react";
import { Icon } from "@fluentui/react";
import styles from "./TicketForm.module.scss";

export interface ITicketSystemResolutionValues {
  customerName?: string;
  projectName?: string;
  deviceName?: string;
  serialNumber?: string;
  slaName?: string;
  firstResponseTarget?: string;
  resolutionTarget?: string;
  recommendedTeam?: string;
  isProjectActive?: boolean;
  hasEnoughData: boolean;
  isResolvingSla?: boolean;
  slaResolutionError?: string;
}

export interface ITicketSystemResolutionCardProps {
  resolution: ITicketSystemResolutionValues;
}

export const TicketSystemResolutionCard: React.FC<ITicketSystemResolutionCardProps> = ({
  resolution,
}) => {
  if (!resolution.hasEnoughData) {
    return (
      <section className={styles.resolutionCardPlaceholder} aria-label="Thông tin kết quả đề xuất">
        <Icon iconName="Info" className={styles.placeholderIcon} />
        <div>
          <strong>Thông tin dịch vụ và điều phối đề xuất</strong>
          <p>
            SLA và nhóm xử lý đề xuất sẽ được tự động xác định sau khi chọn Khách hàng, Dự án, Mức độ nghiêm trọng và Loại phiếu.
          </p>
        </div>
      </section>
    );
  }

  if (resolution.isResolvingSla) {
    return <section className={styles.resolutionCardPlaceholder}>Đang kiểm tra mapping SLA Published từ SharePoint...</section>;
  }

  if (resolution.slaResolutionError) {
    return <section className={styles.resolutionCardPlaceholder} role="alert">Lỗi cấu hình SLA: {resolution.slaResolutionError}</section>;
  }

  return (
    <section className={styles.resolutionCard} aria-label="Thông tin dịch vụ và điều phối đề xuất">
      <div className={styles.resolutionCardHeader}>
        <Icon iconName="CheckList" className={styles.headerIcon} />
        <h3>Kết quả Hệ thống Xác định & Điều phối</h3>
      </div>
      <div className={styles.resolutionGrid}>
        <div className={styles.resolutionItem}>
          <span className={styles.itemLabel}>Khách hàng</span>
          <strong className={styles.itemValue}>{resolution.customerName || "—"}</strong>
        </div>
        <div className={styles.resolutionItem}>
          <span className={styles.itemLabel}>Dự án</span>
          <strong className={styles.itemValue}>{resolution.projectName || "—"}</strong>
        </div>
        <div className={styles.resolutionItem}>
          <span className={styles.itemLabel}>Thiết bị / SN</span>
          <strong className={styles.itemValue}>
            {resolution.deviceName || "—"}{resolution.serialNumber ? ` (${resolution.serialNumber})` : ""}
          </strong>
        </div>
        <div className={styles.resolutionItem}>
          <span className={styles.itemLabel}>SLA áp dụng</span>
          <strong className={`${styles.itemValue} ${styles.highlightValue}`}>
            {resolution.slaName || "Chưa xác định"}
          </strong>
        </div>
        <div className={styles.resolutionItem}>
          <span className={styles.itemLabel}>Phản hồi đầu tiên</span>
          <strong className={styles.itemValue}>{resolution.firstResponseTarget || "Chưa cấu hình"}</strong>
        </div>
        <div className={styles.resolutionItem}>
          <span className={styles.itemLabel}>Hoàn tất xử lý</span>
          <strong className={styles.itemValue}>{resolution.resolutionTarget || "Chưa cấu hình"}</strong>
        </div>
        <div className={styles.resolutionItem}>
          <span className={styles.itemLabel}>Nhóm xử lý đề xuất</span>
          <strong className={`${styles.itemValue} ${styles.teamValue}`}>
            {resolution.recommendedTeam || "Chưa xác định"}
          </strong>
        </div>
        <div className={styles.resolutionItem}>
          <span className={styles.itemLabel}>Trạng thái dịch vụ</span>
          <strong className={resolution.isProjectActive !== false ? styles.statusActive : styles.statusInactive}>
            {resolution.isProjectActive !== false ? "Đang hoạt động (Active)" : "Đã ngưng hoạt động (Inactive)"}
          </strong>
        </div>
      </div>
    </section>
  );
};
