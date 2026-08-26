import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import { Shimmer } from "@fluentui/react/lib/Shimmer";
import { useIsMobile } from "@core/hooks";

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
  const isMobile = useIsMobile(768);
  const isTablet = useIsMobile(1024) && !isMobile;

  const cardStyle = {
    background: "#ffffff", 
    padding: "20px", 
    borderRadius: "12px", 
    border: "1px solid #e1dfdd", 
    boxShadow: "0 1.6px 3.6px 0 rgba(0,0,0,0.04)", 
    display: "flex", 
    alignItems: "center", 
    justifyContent: "space-between",
  };

  return (
    <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : isTablet ? "repeat(3, 1fr)" : "repeat(4, 1fr)", gap: isMobile ? "12px" : "16px", marginBottom: "0px", width: "100%", maxWidth: "100%", boxSizing: "border-box" }}>
      {/* TỔNG SỐ */}
      <div style={cardStyle}>
        <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
          <span style={{ fontSize: "12px", color: "#605e5c", fontWeight: 500 }}>TỔNG SỐ</span>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            {summaryLoading ? <Shimmer width="60px" /> : <span style={{ fontSize: "26px", fontWeight: 700, color: "#201f1e", lineHeight: 1 }}>{totalCount}</span>}
          </div>
        </div>
        <div style={{ width: "40px", height: "40px", borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "18px", flexShrink: 0, background: "#eff6ff", color: "#2563eb" }}>
          <Icon iconName="Devices3" />
        </div>
      </div>

      {/* ĐANG HOẠT ĐỘNG */}
      <div style={cardStyle}>
        <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
          <span style={{ fontSize: "12px", color: "#605e5c", fontWeight: 500 }}>ĐANG HOẠT ĐỘNG</span>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            {summaryLoading ? <Shimmer width="60px" /> : <span style={{ fontSize: "26px", fontWeight: 700, color: "#201f1e", lineHeight: 1 }}>{operatingCount}</span>}
          </div>
        </div>
        <div style={{ width: "40px", height: "40px", borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "18px", flexShrink: 0, background: "#f0fdf4", color: "#16a34a" }}>
          <Icon iconName="SkypeCircleCheck" />
        </div>
      </div>

      {/* ĐÃ THAY THẾ */}
      <div style={cardStyle}>
        <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
          <span style={{ fontSize: "12px", color: "#605e5c", fontWeight: 500 }}>ĐÃ THAY THẾ</span>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            {summaryLoading ? <Shimmer width="60px" /> : <span style={{ fontSize: "26px", fontWeight: 700, color: "#201f1e", lineHeight: 1 }}>{replacedCount}</span>}
          </div>
        </div>
        <div style={{ width: "40px", height: "40px", borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "18px", flexShrink: 0, background: "#eff6ff", color: "#2563eb" }}>
          <Icon iconName="Sync" />
        </div>
      </div>

      {/* NGƯNG SỬ DỤNG */}
      <div style={cardStyle}>
        <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
          <span style={{ fontSize: "12px", color: "#605e5c", fontWeight: 500 }}>NGƯNG SỬ DỤNG</span>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            {summaryLoading ? <Shimmer width="60px" /> : <span style={{ fontSize: "26px", fontWeight: 700, color: "#201f1e", lineHeight: 1 }}>{retiredCount}</span>}
          </div>
        </div>
        <div style={{ width: "40px", height: "40px", borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "18px", flexShrink: 0, background: "#fef2f2", color: "#dc2626" }}>
          <Icon iconName="Blocked2" />
        </div>
      </div>

      {/* ĐANG HIỆU LỰC HÃNG */}
      <div style={cardStyle}>
        <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
          <span style={{ fontSize: "12px", color: "#605e5c", fontWeight: 500 }}>HÃNG: ĐANG HIỆU LỰC</span>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            {summaryLoading ? <Shimmer width="60px" /> : <span style={{ fontSize: "26px", fontWeight: 700, color: "#201f1e", lineHeight: 1 }}>{vendorSupportActiveCount}</span>}
          </div>
        </div>
        <div style={{ width: "40px", height: "40px", borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "18px", flexShrink: 0, background: "#dff6dd", color: "#107c41" }}>
          <Icon iconName="CompletedSolid" />
        </div>
      </div>

      {/* HẾT HẠN HÃNG */}
      <div style={cardStyle}>
        <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
          <span style={{ fontSize: "12px", color: "#605e5c", fontWeight: 500 }}>HÃNG: HẾT HẠN</span>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            {summaryLoading ? <Shimmer width="60px" /> : <span style={{ fontSize: "26px", fontWeight: 700, color: "#201f1e", lineHeight: 1 }}>{vendorSupportExpiredCount}</span>}
          </div>
        </div>
        <div style={{ width: "40px", height: "40px", borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "18px", flexShrink: 0, background: "#fde7e9", color: "#a80000" }}>
          <Icon iconName="Warning12" />
        </div>
      </div>

      {/* CHƯA MUA DỊCH VỤ HÃNG */}
      <div style={cardStyle}>
        <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
          <span style={{ fontSize: "12px", color: "#605e5c", fontWeight: 500 }}>HÃNG: CHƯA MUA DV</span>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            {summaryLoading ? <Shimmer width="60px" /> : <span style={{ fontSize: "26px", fontWeight: 700, color: "#201f1e", lineHeight: 1 }}>{vendorSupportNotPurchasedCount}</span>}
          </div>
        </div>
        <div style={{ width: "40px", height: "40px", borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "18px", flexShrink: 0, background: "#f3f2f1", color: "#323130" }}>
          <Icon iconName="UnknownSolid" />
        </div>
      </div>
    </div>
  );
};
