import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import { Shimmer } from "@fluentui/react/lib/Shimmer";
import styles from "../../styles/CatalogMetricCards.module.scss";

export interface IAssetMetricCardsProps {
  summaryLoading: boolean;
  totalCount: number;
  operatingCount: number;
  replacedCount: number;
  retiredCount: number;
  vendorSupportExpiredCount?: number;
  vendorSupportNotPurchasedCount?: number;
  vendorSupportActiveCount?: number;
}

export const AssetMetricCards: React.FC<IAssetMetricCardsProps> = ({
  summaryLoading,
  totalCount,
  operatingCount,
  replacedCount,
  retiredCount,
  vendorSupportExpiredCount = 0,
  vendorSupportNotPurchasedCount = 0,
  vendorSupportActiveCount = 0,
}) => {
  return (
    <div className={styles.statsGridResponsive}>
      {/* 1. TỔNG SỐ THIẾT BỊ */}
      <div className={`${styles.statCard} ${styles.accentBlue}`} title="Tổng số thiết bị">
        <div className={styles.cardHeader}>
          <Icon iconName="Devices3" className={`${styles.cardIcon} ${styles.iconBlue}`} />
          <span className={styles.cardLabel} title="Tổng số thiết bị">
            <span className={styles.labelFull}>Tổng số thiết bị</span>
            <span className={styles.labelShort}>Tổng thiết bị</span>
          </span>
        </div>
        <div className={styles.cardBottomRow}>
          {summaryLoading ? (
            <Shimmer width="60px" />
          ) : (
            <span className={styles.cardValue}>{totalCount}</span>
          )}
        </div>
      </div>

      {/* 2. ĐANG HOẠT ĐỘNG */}
      <div className={`${styles.statCard} ${styles.accentGreen}`} title="Thiết bị đang hoạt động">
        <div className={styles.cardHeader}>
          <Icon iconName="SkypeCircleCheck" className={`${styles.cardIcon} ${styles.iconGreen}`} />
          <span className={styles.cardLabel} title="Đang hoạt động">
            <span className={styles.labelFull}>Đang hoạt động</span>
            <span className={styles.labelShort}>Hoạt động</span>
          </span>
        </div>
        <div className={styles.cardBottomRow}>
          {summaryLoading ? (
            <Shimmer width="60px" />
          ) : (
            <span className={styles.cardValue}>{operatingCount}</span>
          )}
        </div>
      </div>

      {/* 3. ĐÃ THAY THẾ */}
      <div className={`${styles.statCard} ${styles.accentSky}`} title="Thiết bị đã thay thế">
        <div className={styles.cardHeader}>
          <Icon iconName="Sync" className={`${styles.cardIcon} ${styles.iconSky}`} />
          <span className={styles.cardLabel} title="Đã thay thế">
            <span className={styles.labelFull}>Đã thay thế</span>
            <span className={styles.labelShort}>Đã thay thế</span>
          </span>
        </div>
        <div className={styles.cardBottomRow}>
          {summaryLoading ? (
            <Shimmer width="60px" />
          ) : (
            <span className={styles.cardValue}>{replacedCount}</span>
          )}
        </div>
      </div>

      {/* 4. NGƯNG SỬ DỤNG */}
      <div className={`${styles.statCard} ${styles.accentRed}`} title="Thiết bị ngưng sử dụng">
        <div className={styles.cardHeader}>
          <Icon iconName="Blocked2" className={`${styles.cardIcon} ${styles.iconRed}`} />
          <span className={styles.cardLabel} title="Ngưng sử dụng">
            <span className={styles.labelFull}>Ngưng sử dụng</span>
            <span className={styles.labelShort}>Ngưng dùng</span>
          </span>
        </div>
        <div className={styles.cardBottomRow}>
          {summaryLoading ? (
            <Shimmer width="60px" />
          ) : (
            <span className={styles.cardValue}>{retiredCount}</span>
          )}
        </div>
      </div>

      {/* 5. HÃNG: ĐANG HIỆU LỰC */}
      <div className={`${styles.statCard} ${styles.accentEmerald}`} title="Dịch vụ hãng đang hiệu lực">
        <div className={styles.cardHeader}>
          <Icon iconName="CompletedSolid" className={`${styles.cardIcon} ${styles.iconEmerald}`} />
          <span className={styles.cardLabel} title="Hãng: Đang hiệu lực">
            <span className={styles.labelFull}>Hãng: Đang hiệu lực</span>
            <span className={styles.labelShort}>Hãng hiệu lực</span>
          </span>
        </div>
        <div className={styles.cardBottomRow}>
          {summaryLoading ? (
            <Shimmer width="60px" />
          ) : (
            <span className={styles.cardValue}>{vendorSupportActiveCount}</span>
          )}
        </div>
      </div>

      {/* 6. HÃNG: HẾT HẠN */}
      <div className={`${styles.statCard} ${styles.accentYellow}`} title="Dịch vụ hãng đã hết hạn">
        <div className={styles.cardHeader}>
          <Icon iconName="Warning12" className={`${styles.cardIcon} ${styles.iconYellow}`} />
          <span className={styles.cardLabel} title="Hãng: Hết hạn">
            <span className={styles.labelFull}>Hãng: Hết hạn</span>
            <span className={styles.labelShort}>Hãng hết hạn</span>
          </span>
        </div>
        <div className={styles.cardBottomRow}>
          {summaryLoading ? (
            <Shimmer width="60px" />
          ) : (
            <span className={styles.cardValue}>{vendorSupportExpiredCount}</span>
          )}
        </div>
      </div>

      {/* 7. HÃNG: CHƯA MUA DỊCH VỤ */}
      <div className={`${styles.statCard} ${styles.accentGray}`} title="Chưa mua dịch vụ hãng">
        <div className={styles.cardHeader}>
          <Icon iconName="UnknownSolid" className={`${styles.cardIcon} ${styles.iconGray}`} />
          <span className={styles.cardLabel} title="Hãng: Chưa mua DV">
            <span className={styles.labelFull}>Hãng: Chưa mua DV</span>
            <span className={styles.labelShort}>Chưa mua DV</span>
          </span>
        </div>
        <div className={styles.cardBottomRow}>
          {summaryLoading ? (
            <Shimmer width="60px" />
          ) : (
            <span className={styles.cardValue}>{vendorSupportNotPurchasedCount}</span>
          )}
        </div>
      </div>
    </div>
  );
};

export default AssetMetricCards;
