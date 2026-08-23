import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import { useIsMobile } from "@core/hooks";

export interface ICategoryMetricCardsProps {
  totalCount: number;
  activeCount: number;
  inactiveCount: number;
  isCursorPaging?: boolean;
}

export const CategoryMetricCards: React.FC<ICategoryMetricCardsProps> = ({ totalCount, activeCount, inactiveCount, isCursorPaging }) => {
  const isMobile = useIsMobile(768);
  return (
    <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "repeat(3, 1fr)", gap: isMobile ? "12px" : "16px", marginBottom: "0px", width: "100%", boxSizing: "border-box" }}>
      <div style={{ background: "#ffffff", padding: "20px", borderRadius: "12px", border: "1px solid #e1dfdd", boxShadow: "0 1.6px 3.6px 0 rgba(0,0,0,0.04)", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
          <span style={{ fontSize: "13px", color: "#605e5c", fontWeight: 500 }}>TỔNG SỐ KHÁCH HÀNG</span>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <span style={{ fontSize: "26px", fontWeight: 700, color: "#201f1e", lineHeight: 1 }}>{totalCount}</span>
          </div>
        </div>
        <div style={{ width: "48px", height: "48px", borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "20px", flexShrink: 0, background: "#eff6ff", color: "#2563eb" }}>
          <Icon iconName="People" />
        </div>
      </div>
      <div style={{ background: "#ffffff", padding: "20px", borderRadius: "12px", border: "1px solid #e1dfdd", boxShadow: "0 1.6px 3.6px 0 rgba(0,0,0,0.04)", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
          <span style={{ fontSize: "13px", color: "#605e5c", fontWeight: 500 }}>{isCursorPaging ? "KHÁCH HÀNG ĐANG HOẠT ĐỘNG" : "HOẠT ĐỘNG"}</span>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <span style={{ fontSize: "26px", fontWeight: 700, color: "#201f1e", lineHeight: 1 }}>{activeCount}</span>
          </div>
        </div>
        <div style={{ width: "48px", height: "48px", borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "20px", flexShrink: 0, background: "#f0fdf4", color: "#16a34a" }}>
          <Icon iconName="SkypeCircleCheck" />
        </div>
      </div>
      <div style={{ background: "#ffffff", padding: "20px", borderRadius: "12px", border: "1px solid #e1dfdd", boxShadow: "0 1.6px 3.6px 0 rgba(0,0,0,0.04)", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
          <span style={{ fontSize: "13px", color: "#605e5c", fontWeight: 500 }}>{isCursorPaging ? "KHÁCH HÀNG KHÔNG HOẠT ĐỘNG" : "KHÔNG HOẠT ĐỘNG"}</span>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <span style={{ fontSize: "26px", fontWeight: 700, color: "#201f1e", lineHeight: 1 }}>{inactiveCount}</span>
          </div>
        </div>
        <div style={{ width: "48px", height: "48px", borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "20px", flexShrink: 0, background: "#fef2f2", color: "#dc2626" }}>
          <Icon iconName="Blocked2" />
        </div>
      </div>
    </div>
  );
};
