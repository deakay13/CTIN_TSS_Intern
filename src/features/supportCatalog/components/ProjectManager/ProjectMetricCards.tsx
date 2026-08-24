import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";

export interface IProjectMetricCardsProps {
  totalCount: number;
}

export const ProjectMetricCards: React.FC<IProjectMetricCardsProps> = ({ totalCount }) => {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: "16px", marginBottom: "0px", width: "100%", boxSizing: "border-box" }}>
      <div style={{ background: "#ffffff", padding: "20px", borderRadius: "12px", border: "1px solid #e1dfdd", boxShadow: "0 1.6px 3.6px 0 rgba(0,0,0,0.04)", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
          <span style={{ fontSize: "13px", color: "#605e5c", fontWeight: 500 }}>Tổng số dự án</span>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <span style={{ fontSize: "26px", fontWeight: 700, color: "#201f1e", lineHeight: 1 }}>{totalCount}</span>
          </div>
        </div>
        <div style={{ width: "48px", height: "48px", borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "20px", flexShrink: 0, background: "#eff6ff", color: "#2563eb" }}>
          <Icon iconName="ProjectCollection" />
        </div>
      </div>
    </div>
  );
};
