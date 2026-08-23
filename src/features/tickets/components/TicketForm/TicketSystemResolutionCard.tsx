import * as React from "react";
import { Icon } from "@fluentui/react";
import { ActionButton } from "@core/ui/buttons";
import { InlineAlert } from "@core/ui/InlineAlert";
import type { ITicketRoutingRecommendation } from "../../contracts/ITicketDependencyGateways";
import styles from "../../styles/TicketForm.module.scss";

export interface ITicketSystemResolutionValues {
  customerName?: string;
  projectName?: string;
  deviceName?: string;
  serialNumber?: string;
  slaName?: string;
  firstResponseTarget?: string;
  resolutionTarget?: string;
  recommendedTeam?: string;
  routingRecommendation?: ITicketRoutingRecommendation;
  isProjectActive?: boolean;
  hasEnoughData: boolean;
  isResolvingSla?: boolean;
  slaResolutionError?: string;
  slaNotConfigured?: boolean;
  isResolvingRouting?: boolean;
  routingError?: string;
}

export interface ITicketSystemResolutionCardProps {
  resolution: ITicketSystemResolutionValues;
  onRetryRouting?(): void;
}

export const TicketSystemResolutionCard: React.FC<ITicketSystemResolutionCardProps> = ({
  resolution,
  onRetryRouting,
}) => {
  if (!resolution.hasEnoughData) {
    return (
      <section className={styles.resolutionCardPlaceholder} aria-label="Thông tin kết quả đề xuất">
        <Icon iconName="Info" className={styles.placeholderIcon} />
        <div>
          <strong>Thông tin dịch vụ và điều phối đề xuất</strong>
          <p>Chính sách dịch vụ và nhóm hỗ trợ đề xuất sẽ được xác định sau khi chọn Khách hàng, Dự án, mức độ nghiêm trọng và Loại phiếu.</p>
        </div>
      </section>
    );
  }

  if (resolution.isResolvingSla) {
    return <section className={styles.resolutionCardPlaceholder}>Đang kiểm tra SLA đã phát hành từ SharePoint...</section>;
  }

  if (resolution.slaResolutionError) {
    return <section className={styles.resolutionCardPlaceholder} role="alert">Lỗi cấu hình SLA: {resolution.slaResolutionError}</section>;
  }

  const recommendation = resolution.routingRecommendation;
  const suggested = recommendation?.suggestedTeam;

  return (
    <section className={styles.resolutionCard} aria-label="Thông tin dịch vụ và điều phối đề xuất">
      <div className={styles.resolutionCardHeader}>
        <Icon iconName="CheckList" className={styles.headerIcon} />
        <h3>Kết quả hệ thống xác định và điều phối</h3>
      </div>
      <div className={styles.resolutionGrid}>
        <ResolutionItem label="Khách hàng" value={resolution.customerName} />
        <ResolutionItem label="Dự án" value={resolution.projectName} />
        <ResolutionItem label="Thiết bị / SN" value={`${resolution.deviceName || "—"}${resolution.serialNumber ? ` (${resolution.serialNumber})` : ""}`} />
        <ResolutionItem label="SLA áp dụng" value={resolution.slaName || "Chưa xác định"} highlight />
        <ResolutionItem label="Phản hồi đầu tiên" value={resolution.firstResponseTarget || "Chưa cấu hình"} />
        <ResolutionItem label="Hoàn tất xử lý" value={resolution.resolutionTarget || "Chưa cấu hình"} />
        <div className={styles.resolutionItem}>
          <span className={styles.itemLabel}>Nhóm hỗ trợ đề xuất</span>
          {resolution.isResolvingRouting ? (
            <strong className={styles.itemValue}>Đang tính gợi ý ADM...</strong>
          ) : (
            <strong className={`${styles.itemValue} ${styles.teamValue}`}>
              {resolution.recommendedTeam || "Chưa có gợi ý"}
            </strong>
          )}
          {suggested && (
            <div style={{ marginTop: 6, fontSize: 12, color: "#616161" }}>
              Điểm {suggested.totalScore} · Ưu tiên {suggested.highestPriority}
              {suggested.matchReasons.length > 0 && (
                <ul style={{ margin: "4px 0 0", paddingLeft: 18 }}>
                  {suggested.matchReasons.map((reason) => <li key={reason}>{reason}</li>)}
                </ul>
              )}
            </div>
          )}
        </div>
        <div className={styles.resolutionItem}>
          <span className={styles.itemLabel}>Trạng thái dịch vụ</span>
          <strong className={resolution.isProjectActive !== false ? styles.statusActive : styles.statusInactive}>
            {resolution.isProjectActive !== false ? "Đang hoạt động" : "Đã ngừng hoạt động"}
          </strong>
        </div>
      </div>

      {resolution.slaNotConfigured && (
        <div style={{ marginTop: 12 }}>
          <InlineAlert
            type="warning"
            message="Dự án chưa cấu hình SLA cho mức độ nghiêm trọng đã chọn. Phiếu vẫn có thể được tạo và SLA sẽ được ghi nhận ở trạng thái Chưa cấu hình."
          />
        </div>
      )}

      <div style={{ marginTop: 12 }}>
        <InlineAlert type="info" message="Gợi ý sơ bộ — Phiếu chưa được phân công." />
      </div>
      {recommendation?.conflictReason && (
        <div style={{ marginTop: 8 }}><InlineAlert type="warning" message={recommendation.conflictReason} /></div>
      )}
      {resolution.routingError && (
        <div style={{ marginTop: 8 }}>
          <InlineAlert type="warning" message={`Không thể lấy gợi ý ADM: ${resolution.routingError}`} />
          {onRetryRouting && <ActionButton iconName="Refresh" label="Thử lại gợi ý" onClick={onRetryRouting} variant="ghost" />}
        </div>
      )}
    </section>
  );
};

const ResolutionItem: React.FC<{ label: string; value?: string; highlight?: boolean }> = ({ label, value, highlight }) => (
  <div className={styles.resolutionItem}>
    <span className={styles.itemLabel}>{label}</span>
    <strong className={`${styles.itemValue} ${highlight ? styles.highlightValue : ""}`}>{value || "—"}</strong>
  </div>
);
