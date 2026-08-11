import * as React from "react";
import SearchBox from "@core/ui/SearchBox/SearchBox";
import FeatureDropdownField from "../FeatureDropdownField";
import { formatRegionDisplay } from "@features/supportCore";

export interface IProjectFilterBarProps {
  isMobile: boolean;
  searchTerm: string;
  setSearchTerm: (val: string) => void;
  selectedRegion: string;
  setSelectedRegion: (val: string) => void;
  regionOptions: any[];
  selectedStatus: string;
  setSelectedStatus: (val: string) => void;
  statusOptions: any[];
}

export const ProjectFilterBar: React.FC<IProjectFilterBarProps> = ({
  isMobile, searchTerm, setSearchTerm, selectedRegion, setSelectedRegion, regionOptions, selectedStatus, setSelectedStatus, statusOptions
}) => {
  return (
    <>
      <div style={{ display: "flex", flexDirection: isMobile ? "column" : "row", flexWrap: isMobile ? "wrap" : "nowrap", gap: "8px", marginBottom: "16px", alignItems: isMobile ? "stretch" : "flex-end", width: "100%", maxWidth: "100%", boxSizing: "border-box", overflowX: "auto" }}>
        <div style={{ flex: isMobile ? "1 1 100%" : "1 1 150px", minWidth: isMobile ? "100%" : "150px" }}>
          <SearchBox value={searchTerm} onChange={setSearchTerm} placeholder="Mã dự án, tên dự án, khách hàng, nhóm hỗ trợ" />
        </div>
        <div style={{ flex: isMobile ? "1 1 100%" : "0 0 100px", minWidth: isMobile ? "100%" : "100px" }}>
          <FeatureDropdownField searchable label="Khu vực" value={selectedRegion} options={regionOptions} onChange={setSelectedRegion} />
        </div>
        <div style={{ flex: isMobile ? "1 1 100%" : "0 0 100px", minWidth: isMobile ? "100%" : "100px" }}>
          <FeatureDropdownField searchable label="Trạng thái" value={selectedStatus} options={statusOptions} onChange={setSelectedStatus} />
        </div>
      </div>

      {(!!searchTerm.trim() || !!selectedRegion || selectedStatus !== "all") && (
        <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: "8px", marginBottom: "16px", padding: "8px 12px", backgroundColor: "#faf9f8", borderRadius: "8px", border: "1px solid #f3f2f1", fontSize: "13px" }}>
          <span style={{ color: "#605e5c", fontWeight: 600, marginRight: "4px" }}>Đang lọc theo:</span>
          
          {searchTerm.trim() && (
            <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", padding: "4px 10px", borderRadius: "16px", border: "1px solid #c7e0f4", backgroundColor: "#eff6fc", color: "#0078d4", fontSize: "12px", fontWeight: 500 }}>
              Từ khóa: <strong>"{searchTerm}"</strong>
              <button onClick={() => setSearchTerm("")} style={{ background: "none", border: "none", color: "#0078d4", cursor: "pointer", fontSize: "12px", padding: 0 }} title="Xóa từ khóa">✕</button>
            </span>
          )}

          {selectedRegion && (
            <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", padding: "4px 10px", borderRadius: "16px", border: "1px solid #c7e0f4", backgroundColor: "#eff6fc", color: "#0078d4", fontSize: "12px", fontWeight: 500 }}>
              Khu vực: <strong>{formatRegionDisplay(selectedRegion as any)}</strong>
              <button onClick={() => setSelectedRegion("")} style={{ background: "none", border: "none", color: "#0078d4", cursor: "pointer", fontSize: "12px", padding: 0 }} title="Xóa khu vực">✕</button>
            </span>
          )}

          {selectedStatus !== "all" && (
            <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", padding: "4px 10px", borderRadius: "16px", border: "1px solid #c7e0f4", backgroundColor: "#eff6fc", color: "#0078d4", fontSize: "12px", fontWeight: 500 }}>
              Trạng thái: <strong>{selectedStatus === "active" ? "Đang áp dụng" : "Ngưng áp dụng"}</strong>
              <button onClick={() => setSelectedStatus("all")} style={{ background: "none", border: "none", color: "#0078d4", cursor: "pointer", fontSize: "12px", padding: 0 }} title="Xóa trạng thái">✕</button>
            </span>
          )}

          <button
            onClick={() => { setSearchTerm(""); setSelectedRegion(""); setSelectedStatus("all"); }}
            style={{ display: "inline-flex", alignItems: "center", padding: "4px 12px", borderRadius: "16px", border: "1px solid #fde7e9", backgroundColor: "#fdf2f2", color: "#d13438", fontSize: "12px", fontWeight: 600, cursor: "pointer", marginLeft: "auto" }}
          >
            Xóa tất cả
          </button>
        </div>
      )}
    </>
  );
};
