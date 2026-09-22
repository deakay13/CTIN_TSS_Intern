import * as React from "react";
import { Icon } from "@fluentui/react";
import type { ITicketRoutingRecommendation } from "../../contracts/ITicketDependencyGateways";
import type { TicketScopeResolutionState, TicketScopeStatus } from "../../contracts/ITicketContracts";
import { TicketRoutingRecommendation } from "./TicketRoutingRecommendation";
import type { ITicketRoutingPresentation } from "../../viewmodels/ticketRoutingRecommendationPresentation";
import { getVendorSupportStatus, getVendorSupportStatusPresentation } from "@features/supportCatalog/helpers/VendorSupportStatus";
import { CustomerServiceWarningPolicy } from "@features/supportCatalog/policies/CustomerServiceWarningPolicy";
import styles from "../../styles/TicketForm.module.scss";

export interface ITicketSystemResolutionValues {
  scopeStatus?: TicketScopeStatus;
  scopeResolutionState?: TicketScopeResolutionState;
  customerName?: string;
  projectName?: string;
  customerSupportEndAt?: string;
  deviceName?: string;
  serialNumber?: string;
  vendorSupportEndAt?: string;
  vendorSupportPeriods?: readonly import("../../contracts/ITicketDependencyGateways").ITicketDeviceSupportPeriod[];
  vendorSupportSource?: "relation" | "legacy-device";
  slaName?: string;
  firstResponseTarget?: string;
  resolutionTarget?: string;
  recommendedTeam?: string;
  routingRecommendation?: ITicketRoutingRecommendation;
  routingPresentation?: ITicketRoutingPresentation;
  isProjectActive?: boolean;
  hasEnoughData: boolean;
  isResolvingSla?: boolean;
  slaResolutionError?: string;
  slaNotConfigured?: boolean;
  isResolvingRouting?: boolean;
  routingError?: string;
  hasRoutingConnection?: boolean;
}

export interface ITicketSystemResolutionCardProps {
  resolution: ITicketSystemResolutionValues;
  onRetryRouting?(): void;
}

export const TicketSystemResolutionCard: React.FC<ITicketSystemResolutionCardProps> = ({
  resolution,
  onRetryRouting,
}) => {
  const scopeState =
    resolution.scopeResolutionState ||
    (resolution.scopeStatus === "InScope" ? "Matched" : resolution.scopeStatus);

  if (!resolution.hasEnoughData) {
    const isOutOfScope = scopeState === "OutOfScope";
    return (
      <section className={styles.resolutionCardPlaceholder} aria-label="Thông tin kết quả đề xuất">
        <Icon iconName="Info" className={styles.placeholderIcon} />
        <div style={{ flex: 1 }}>
          <strong>Thông tin dịch vụ và điều phối đề xuất</strong>
          <p>
            {isOutOfScope
              ? "Số sê-ri ngoài phạm vi. SLA Out of scope sẽ được áp dụng sau khi hoàn tất các thông tin phân loại bắt buộc."
              : "Hoàn tất thông tin phiếu để xem đầy đủ thông tin dịch vụ."}
          </p>

          {resolution.isResolvingSla && (
            <div className={`${styles.slaBadge} ${styles.slaBadgeDefault} ${styles.noticeMargin}`} role="status">
              <Icon iconName="Sync" />
              <span>Đang kiểm tra SLA...</span>
            </div>
          )}

          {resolution.slaResolutionError && (
            <div className={`${styles.unifiedNoticeBar} ${styles.noticeError}`} role="alert">
              <div className={styles.noticeContent}>
                <Icon iconName="Warning" className={styles.noticeIcon} />
                <span>Lỗi cấu hình SLA: {resolution.slaResolutionError}</span>
              </div>
            </div>
          )}

          {resolution.slaNotConfigured && (
            <div className={`${styles.unifiedNoticeBar} ${styles.noticeWarning}`}>
              <div className={styles.noticeContent}>
                <Icon iconName="Warning" className={styles.noticeIcon} />
                <span>Dự án chưa cấu hình SLA đã phát hành cho mức độ nghiêm trọng đã chọn.</span>
              </div>
            </div>
          )}

          {resolution.routingPresentation && (
            <div className={styles.noticeMargin}>
              <TicketRoutingRecommendation
                presentation={resolution.routingPresentation}
                onRetryRouting={onRetryRouting}
              />
            </div>
          )}
        </div>
      </section>
    );
  }

  const isCriticalSla = resolution.slaName?.toUpperCase().includes("CRITICAL");

  const cleanTargetText = (target?: string): string => {
    if (!target) return "Chưa cấu hình";
    return target.replace(/^Hạn\s+/i, "");
  };

  const renderSupportBadge = (endAt: string | undefined, source: "customer" | "vendor"): React.ReactNode => {
    const parsedEndAt = endAt ? new Date(endAt) : undefined;
    const validEndAt = parsedEndAt && !Number.isNaN(parsedEndAt.getTime()) ? parsedEndAt : undefined;
    const status = source === "customer"
      ? CustomerServiceWarningPolicy.calculate(validEndAt)
      : getVendorSupportStatus(validEndAt);
    const presentation = getVendorSupportStatusPresentation(status);
    return (
      <div className={styles.itemValue} style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <span>
          {validEndAt ? validEndAt.toLocaleDateString("vi-VN") : "—"}
        </span>
        <span
          style={{
            display: "inline-block",
            padding: "2px 8px",
            borderRadius: "12px",
            fontSize: "11px",
            fontWeight: 600,
            color: presentation.color,
            backgroundColor: presentation.backgroundColor,
            whiteSpace: "nowrap",
          }}
        >
          {presentation.label}
        </span>
      </div>
    );
  };

  const renderSlaBadge = (): React.ReactNode => {
    if (resolution.isResolvingSla) {
      return (
        <div className={`${styles.slaBadge} ${styles.slaBadgeDefault}`} role="status">
          <Icon iconName="Sync" />
          <span>Đang kiểm tra SLA...</span>
        </div>
      );
    }
    if (resolution.slaResolutionError) {
      return (
        <div className={`${styles.slaBadge} ${styles.slaBadgeCritical}`} role="alert">
          <Icon iconName="ErrorBadge" />
          <span>Lỗi cấu hình SLA</span>
        </div>
      );
    }
    if (resolution.slaNotConfigured) {
      return (
        <div className={`${styles.slaBadge} ${styles.slaBadgeDefault}`}>
          <Icon iconName="Shield" />
          <span>Chưa cấu hình</span>
        </div>
      );
    }
    return (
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
    );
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
            scopeState === "OutOfScope"
              ? styles.serviceStatusInactive
              : resolution.isProjectActive !== false
              ? styles.serviceStatusActive
              : styles.serviceStatusInactive
          }`}
          data-testid="service-status-pill"
        >
          <span className={styles.statusDot} aria-hidden="true" />
          <span>
            {scopeState === "OutOfScope"
              ? "Ngoài phạm vi"
              : resolution.isProjectActive !== false
              ? "Đang hoạt động"
              : "Đã ngừng hoạt động"}
          </span>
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
                : scopeState === "NeedsReview"
                ? "Cần chọn lại Dự án"
                : scopeState === "Corrected"
                ? "Đã hiệu chỉnh"
                : "Trong phạm vi"}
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
          {scopeState !== "OutOfScope" && resolution.projectName ? (
            <div className={styles.resolutionItem}>
              <span className={styles.itemLabel}>Hạn hỗ trợ khách hàng</span>
              {renderSupportBadge(resolution.customerSupportEndAt, "customer")}
            </div>
          ) : null}
          {scopeState !== "OutOfScope" && resolution.deviceName ? (
            <div className={styles.resolutionItem}>
              <span className={styles.itemLabel}>Hạn hỗ trợ hãng</span>
              {resolution.vendorSupportPeriods?.length ? <div>
                <span>{resolution.vendorSupportPeriods.length} khoảng hỗ trợ — xem từng khoảng, không có hạn đại diện</span>
                {resolution.vendorSupportPeriods.map(period => <div key={period.id}>
                  {period.poCode || "Không có PO — dữ liệu lịch sử"}: {period.startAt ? new Date(period.startAt).toLocaleDateString("vi-VN") : "Chưa có ngày bắt đầu"} – {period.endAt ? new Date(period.endAt).toLocaleDateString("vi-VN") : "Chưa có ngày kết thúc"}
                </div>)}
              </div> : <div>
                {resolution.vendorSupportSource === "legacy-device" ? <span>Dữ liệu thiết bị cũ — chưa phân bổ theo dự án</span> : null}
                {renderSupportBadge(resolution.vendorSupportEndAt, "vendor")}
              </div>}
            </div>
          ) : null}
        </div>

        {/* Panel 2: Cam kết SLA & Điều phối tự động */}
        <div className={styles.resolutionSubPanel}>
          <div className={styles.resolutionPanelTitle}>
            <Icon iconName="Clock" />
            <span>Cam kết SLA & Điều phối</span>
          </div>
          <div className={styles.resolutionItem}>
            <span className={styles.itemLabel}>SLA áp dụng</span>
            {renderSlaBadge()}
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
          {resolution.routingPresentation && (
            <div className={styles.resolutionItem}>
              <TicketRoutingRecommendation
                presentation={resolution.routingPresentation}
                onRetryRouting={onRetryRouting}
              />
            </div>
          )}
        </div>
      </div>

      {/* Unified Notice Bar for scope/SLA notices */}
      {scopeState === "OutOfScope" ? (
        <div className={`${styles.unifiedNoticeBar} ${styles.noticeInfo}`}>
          <div className={styles.noticeContent}>
            <Icon iconName="Info" className={styles.noticeIcon} />
            <span>Số sê-ri không có trong danh mục. Ticket sẽ dùng SLA Out of scope; có thể gắn Khách hàng đã có trong danh mục, còn Dự án và Thiết bị bổ sung sau.</span>
          </div>
        </div>
      ) : resolution.slaResolutionError ? (
        <div className={`${styles.unifiedNoticeBar} ${styles.noticeError}`} role="alert">
          <div className={styles.noticeContent}>
            <Icon iconName="Warning" className={styles.noticeIcon} />
            <span>Lỗi cấu hình SLA: {resolution.slaResolutionError}</span>
          </div>
        </div>
      ) : resolution.slaNotConfigured ? (
        <div className={`${styles.unifiedNoticeBar} ${styles.noticeWarning}`}>
          <div className={styles.noticeContent}>
            <Icon iconName="Warning" className={styles.noticeIcon} />
            <span>Dự án chưa cấu hình SLA đã phát hành cho mức độ nghiêm trọng đã chọn. Không thể tạo và tự động phân loại phiếu cho đến khi cấu hình SLA hợp lệ.</span>
          </div>
        </div>
      ) : null}
    </section>
  );
};
