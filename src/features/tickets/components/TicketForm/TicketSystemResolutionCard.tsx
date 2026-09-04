import * as React from "react";
import { Icon } from "@fluentui/react";
import { ActionButton } from "@core/ui/buttons";
import type { ITicketRoutingRecommendation } from "../../contracts/ITicketDependencyGateways";
import type { TicketScopeResolutionState, TicketScopeStatus } from "../../contracts/ITicketContracts";
import styles from "../../styles/TicketForm.module.scss";

export interface ITicketSystemResolutionValues {
  scopeStatus?: TicketScopeStatus;
  scopeResolutionState?: TicketScopeResolutionState;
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
  const scopeState = resolution.scopeResolutionState || (resolution.scopeStatus === "InScope" ? "Matched" : resolution.scopeStatus);
  if (!resolution.hasEnoughData) {
    const isOutOfScope = scopeState === "OutOfScope";
    return (
      <section className={styles.resolutionCardPlaceholder} aria-label="Thông tin kết quả đề xuất">
        <Icon iconName="Info" className={styles.placeholderIcon} />
        <div>
          <strong>Thông tin dịch vụ và điều phối đề xuất</strong>
          <p>{isOutOfScope
            ? "Số sê-ri ngoài phạm vi. SLA Out of scope sẽ được áp dụng sau khi hoàn tất các thông tin phân loại bắt buộc."
            : "Chính sách dịch vụ và nhóm hỗ trợ đề xuất sẽ được xác định sau khi chọn số sê-ri, Khách hàng, Dự án, mức độ nghiêm trọng và Loại phiếu."}</p>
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
  const isDefaultRule = suggested?.matchReasons?.some(
    (r) => r.toLowerCase().includes("mặc định") || r.toLowerCase().includes("dự phòng"),
  );
  const isCriticalSla = resolution.slaName?.toUpperCase().includes("CRITICAL");

  const cleanTargetText = (target?: string): string => {
    if (!target) return "Chưa cấu hình";
    return target.replace(/^Hạn\s+/i, "");
  };

  return (
    <section className={styles.resolutionCard} aria-label="Thông tin dịch vụ và điều phối đề xuất">
      {/* Header: Title + Service Status Badge */}
      <div className={styles.resolutionCardHeader}>
        <div className={styles.resolutionHeaderLeft}>
          <Icon iconName="CheckList" className={styles.headerIcon} />
          <h3>Kết quả hệ thống xác định và điều phối</h3>
        </div>
        <div
          className={`${styles.serviceStatusPill} ${
            resolution.isProjectActive !== false ? styles.serviceStatusActive : styles.serviceStatusInactive
          }`}
          data-testid="service-status-pill"
        >
          <span className={styles.statusDot} aria-hidden="true" />
          <span>{scopeState === "OutOfScope"
            ? "Ngoài phạm vi"
            : resolution.isProjectActive !== false ? "Đang hoạt động" : "Đã ngừng hoạt động"}</span>
        </div>
      </div>

      {/* 2-Panel Grid */}
      <div className={styles.resolutionPanels}>
        {/* Panel 1: Phạm vi Dịch vụ & Thiết bị */}
        <div className={styles.resolutionSubPanel}>
          <div className={styles.resolutionPanelTitle}>
            <Icon iconName="Org" />
            <span>Phạm vi & Thiết bị</span>
          </div>
          <div className={styles.resolutionItem}>
            <span className={styles.itemLabel}>Trạng thái phạm vi</span>
            <strong className={styles.itemValue} data-testid="scope-status-value">
              {scopeState === "OutOfScope"
                ? "Ngoài phạm vi"
                : scopeState === "NeedsReview" ? "Cần chọn lại Dự án" : scopeState === "Corrected" ? "Đã hiệu chỉnh" : "Trong phạm vi"}
            </strong>
          </div>
          <div className={styles.resolutionItem}>
            <span className={styles.itemLabel}>Khách hàng</span>
            <strong className={styles.itemValue}>{resolution.customerName || "—"}</strong>
          </div>
          <div className={styles.resolutionItem}>
            <span className={styles.itemLabel}>Dự án</span>
            <strong className={styles.itemValue}>{resolution.projectName || "—"}</strong>
          </div>
          <div className={styles.resolutionItem}>
            <span className={styles.itemLabel}>Thiết bị / Số Serial</span>
            <div className={styles.itemValue}>
              <span>{resolution.deviceName || "—"}</span>
              {resolution.serialNumber ? (
                <span className={styles.serialTag} title="Số Serial">{resolution.serialNumber}</span>
              ) : null}
            </div>
          </div>
        </div>

        {/* Panel 2: Cam kết SLA & Điều phối tự động */}
        <div className={styles.resolutionSubPanel}>
          <div className={styles.resolutionPanelTitle}>
            <Icon iconName="Clock" />
            <span>Cam kết SLA & Điều phối</span>
          </div>
          <div className={styles.resolutionItem}>
            <span className={styles.itemLabel}>SLA áp dụng</span>
            <div
              className={`${styles.slaBadge} ${
                !resolution.slaName
                  ? styles.slaBadgeDefault
                  : isCriticalSla
                  ? styles.slaBadgeCritical
                  : styles.slaBadgeNormal
              }`}
            >
              <Icon iconName="Shield" />
              <span>{resolution.slaName || "Chưa xác định"}</span>
            </div>
          </div>
          <div className={styles.resolutionItem}>
            <span className={styles.itemLabel}>Thời hạn xử lý</span>
            <div className={styles.timeTargetList}>
              <div className={styles.timeTargetRow}>
                <span className={styles.timeTargetLabel}>Phản hồi:</span>
                <span className={styles.timeTargetValue}>{cleanTargetText(resolution.firstResponseTarget)}</span>
              </div>
              <div className={styles.timeTargetRow}>
                <span className={styles.timeTargetLabel}>Hoàn tất:</span>
                <span className={styles.timeTargetValue}>{cleanTargetText(resolution.resolutionTarget)}</span>
              </div>
            </div>
          </div>
          <div className={styles.resolutionItem}>
            <span className={styles.itemLabel}>Nhóm hỗ trợ đề xuất (ADM)</span>
            {resolution.isResolvingRouting ? (
              <strong className={styles.itemValue}>Đang tính gợi ý ADM...</strong>
            ) : (
              <div className={styles.teamBadge}>
                <Icon iconName="People" />
                <span>{resolution.recommendedTeam || "Chưa có gợi ý"}</span>
              </div>
            )}
            {suggested && (
              <div className={styles.teamMeta}>
                <div className={styles.teamScoreBadges}>
                  <span className={styles.scoreMiniBadge}>
                    Điểm: <strong>{suggested.totalScore}</strong>
                  </span>
                  <span className={styles.scoreMiniBadge}>
                    Ưu tiên: <strong>{suggested.highestPriority}</strong>
                  </span>
                </div>
                {suggested.matchReasons && suggested.matchReasons.length > 0 && (
                  <div className={styles.matchReasonContainer}>
                    {suggested.matchReasons.map((reason) => {
                      const isDefault =
                        reason.toLowerCase().includes("mặc định") ||
                        reason.toLowerCase().includes("dự phòng");
                      return (
                        <div
                          key={reason}
                          className={isDefault ? styles.matchReasonDefaultTag : styles.matchReasonTag}
                        >
                          <Icon
                            iconName={isDefault ? "Info" : "CheckMark"}
                            className={isDefault ? styles.matchReasonDefaultIcon : styles.matchReasonIcon}
                          />
                          <span>{reason}</span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Unified Notice Bar */}
      {scopeState === "OutOfScope" ? (
        <div className={`${styles.unifiedNoticeBar} ${styles.noticeInfo}`}>
          <div className={styles.noticeContent}>
            <Icon iconName="Info" className={styles.noticeIcon} />
            <span>Số sê-ri không có trong danh mục. Ticket sẽ dùng SLA Out of scope; có thể gắn Khách hàng đã có trong danh mục, còn Dự án và Thiết bị bổ sung sau.</span>
          </div>
        </div>
      ) : resolution.routingError ? (
        <div className={`${styles.unifiedNoticeBar} ${styles.noticeError}`} role="alert">
          <div className={styles.noticeContent}>
            <Icon iconName="Warning" className={styles.noticeIcon} />
            <span>Không thể lấy gợi ý ADM: {resolution.routingError}</span>
          </div>
          {onRetryRouting && (
            <ActionButton iconName="Refresh" label="Thử lại gợi ý" onClick={onRetryRouting} variant="ghost" />
          )}
        </div>
      ) : resolution.slaNotConfigured ? (
        <div className={`${styles.unifiedNoticeBar} ${styles.noticeWarning}`}>
          <div className={styles.noticeContent}>
            <Icon iconName="Warning" className={styles.noticeIcon} />
            <span>Dự án chưa cấu hình SLA đã phát hành cho mức độ nghiêm trọng đã chọn. Không thể tạo và tự động phân loại phiếu cho đến khi cấu hình SLA hợp lệ.</span>
          </div>
        </div>
      ) : recommendation?.conflictReason ? (
        <div className={`${styles.unifiedNoticeBar} ${styles.noticeWarning}`}>
          <div className={styles.noticeContent}>
            <Icon iconName="Warning" className={styles.noticeIcon} />
            <span>{recommendation.conflictReason}</span>
          </div>
        </div>
      ) : isDefaultRule ? (
        <div className={`${styles.unifiedNoticeBar} ${styles.noticeAmber}`}>
          <div className={styles.noticeContent}>
            <Icon iconName="InfoSolid" className={styles.noticeIcon} />
            <span>Chưa khớp tiêu chí tự động cụ thể. Đề xuất Đội mặc định để quản trị viên điều phối thủ công.</span>
          </div>
        </div>
      ) : (
        <div className={`${styles.unifiedNoticeBar} ${styles.noticeInfo}`}>
          <div className={styles.noticeContent}>
            <Icon iconName="Info" className={styles.noticeIcon} />
            <span>Nhóm hỗ trợ trên là đề xuất tự động. Sau khi tạo phiếu, điều phối viên cần xác nhận nhóm và chọn người xử lý chính để hoàn tất phân công.</span>
          </div>
        </div>
      )}
    </section>
  );
};
