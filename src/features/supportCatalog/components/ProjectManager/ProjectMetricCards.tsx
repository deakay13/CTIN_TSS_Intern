import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import { Shimmer } from "@fluentui/react/lib/Shimmer";
import { useIsMobile } from "@core/hooks";

export interface IProjectMetricCardsProps {
  totalCount: number;
  activeCount: number;
  inactiveCount: number;
  expiredCount: number;
  isCursorPaging?: boolean;
  isLoading?: boolean;
  activeStatus?: string;
  onStatusClick?: (status: string) => void;
}

export const ProjectMetricCards: React.FC<IProjectMetricCardsProps> = ({ 
  totalCount, activeCount, inactiveCount, expiredCount, isCursorPaging, isLoading,
  activeStatus, onStatusClick 
}) => {
  const isMobile = useIsMobile(1024);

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
    <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "repeat(3, 1fr)", gap: isMobile ? "12px" : "16px", marginBottom: "0px", width: "100%", boxSizing: "border-box" }}>
      {/* TỔNG SỐ */}
      <div style={cardStyle}>
        <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
          <span style={{ fontSize: "12px", color: "#605e5c", fontWeight: 500 }}>{isCursorPaging ? "SỐ DỰ ÁN TRÊN TRANG" : "TỔNG SỐ DỰ ÁN"}</span>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            {isLoading ? <Shimmer width="60px" /> : <span style={{ fontSize: "26px", fontWeight: 700, color: "#201f1e", lineHeight: 1 }}>{totalCount}</span>}
          </div>
        </div>
        <div style={{ width: "40px", height: "40px", borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "18px", flexShrink: 0, background: "#eff6ff", color: "#2563eb" }}>
          <Icon iconName="ProjectCollection" />
        </div>
      </div>

      {/* ĐANG HOẠT ĐỘNG */}
      <div style={cardStyle}>
        <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
          <span style={{ fontSize: "12px", color: "#605e5c", fontWeight: 500 }}>{isCursorPaging ? "ĐANG HĐ (TRÊN TRANG)" : "ĐANG HOẠT ĐỘNG"}</span>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            {isLoading ? <Shimmer width="60px" /> : <span style={{ fontSize: "26px", fontWeight: 700, color: "#201f1e", lineHeight: 1 }}>{activeCount}</span>}
          </div>
        </div>
        <div style={{ width: "40px", height: "40px", borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "18px", flexShrink: 0, background: "#f0fdf4", color: "#16a34a" }}>
          <Icon iconName="Play" />
        </div>
      </div>



      {/* ĐÃ HẾT HẠN */}
      <div style={cardStyle}>
        <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
          <span style={{ fontSize: "12px", color: "#605e5c", fontWeight: 500 }}>{isCursorPaging ? "ĐÃ HẾT HẠN (TRÊN TRANG)" : "ĐÃ HẾT HẠN"}</span>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            {isLoading ? <Shimmer width="60px" /> : <span style={{ fontSize: "26px", fontWeight: 700, color: "#201f1e", lineHeight: 1 }}>{expiredCount}</span>}
          </div>
        </div>
        <div style={{ width: "40px", height: "40px", borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "18px", flexShrink: 0, background: "#fef2f2", color: "#dc2626" }}>
          <Icon iconName="StopSolid" />
        </div>
      </div>
    </div>
  );
};
