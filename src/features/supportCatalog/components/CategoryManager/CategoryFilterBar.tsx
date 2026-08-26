import * as React from "react";
import SearchBox from "@core/ui/SearchBox/SearchBox";
import FeatureDropdownField from "../FeatureDropdownField";
import { formatRegionDisplay } from "@features/supportCore";
import formControlStyles from "@core/ui/styles/FormControls.module.scss";
import { type IMdmContextFilterProps } from "../../ui/MdmContextFilter";
import { Icon } from "@fluentui/react/lib/Icon";

export interface ICategoryFilterBarProps {
  isMobile: boolean;
  searchTerm: string;
  setSearchTerm: (val: string) => void;
  selectedRegion: string;
  setSelectedRegion: (val: string) => void;
  regionOptions: any[];
  selectedServiceGroup: string;
  setSelectedServiceGroup: (val: string) => void;
  serviceGroupOptions: any[];
  selectedStatus: string;
  setSelectedStatus: (val: string) => void;
  statusOptions: any[];
  contextFilter?: IMdmContextFilterProps;
  actionButtons?: React.ReactNode;
}

export const CategoryFilterBar: React.FC<ICategoryFilterBarProps> = ({
  isMobile,
  searchTerm,
  setSearchTerm,
  selectedRegion,
  setSelectedRegion,
  regionOptions,
  selectedServiceGroup,
  setSelectedServiceGroup,
  serviceGroupOptions,
  selectedStatus,
  setSelectedStatus,
  statusOptions,
  contextFilter,
  actionButtons,
}) => {
  return (
    <>
      <div
        style={{
          display: "flex",
          flexDirection: isMobile ? "column" : "row",
          flexWrap: "wrap",
          gap: "12px",
          marginBottom: "16px",
          alignItems: isMobile ? "stretch" : "flex-end",
          width: "100%",
          maxWidth: "100%",
          boxSizing: "border-box",
        }}
      >
        <div className={formControlStyles.fieldGroup} style={{ flex: isMobile ? "1 1 100%" : "0 1 260px", minWidth: isMobile ? "100%" : "220px" }}>
          <label className={formControlStyles.fieldLabel}>
            Tìm kiếm
          </label>
          <SearchBox value={searchTerm} onChange={setSearchTerm} placeholder="Mã, tên, SĐT, email khách hàng..." />
        </div>
        <div style={{ flex: isMobile ? "1 1 100%" : "0 0 150px", minWidth: isMobile ? "100%" : "140px" }}>
          <FeatureDropdownField searchable label="Khu vực" value={selectedRegion} options={regionOptions} onChange={setSelectedRegion} />
        </div>
        <div style={{ flex: isMobile ? "1 1 100%" : "0 0 160px", minWidth: isMobile ? "100%" : "140px" }}>
          <FeatureDropdownField searchable label="Nhóm dịch vụ" value={selectedServiceGroup} options={serviceGroupOptions} onChange={setSelectedServiceGroup} />
        </div>
        <div style={{ flex: isMobile ? "1 1 100%" : "0 0 150px", minWidth: isMobile ? "100%" : "140px" }}>
          <FeatureDropdownField searchable label="Trạng thái" value={selectedStatus} options={statusOptions} onChange={setSelectedStatus} />
        </div>

        {actionButtons && (
          <div
            style={{
              marginLeft: isMobile ? "0" : "auto",
              display: "flex",
              flexDirection: "column",
              width: isMobile ? "100%" : "auto",
              marginTop: isMobile ? "12px" : "0",
            }}
          >
            {!isMobile && <label className={formControlStyles.fieldLabel}>&nbsp;</label>}
            <div style={{ display: "flex", gap: "8px", justifyContent: isMobile ? "stretch" : "flex-end" }}>
              {actionButtons}
            </div>
          </div>
        )}
      </div>

      {(!!contextFilter || !!searchTerm.trim() || !!selectedRegion || !!selectedServiceGroup || selectedStatus !== "all") && (
        <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: "8px", marginBottom: "16px", padding: "8px 12px", backgroundColor: "#faf9f8", borderRadius: "8px", border: "1px solid #f3f2f1", fontSize: "13px" }}>
          <span style={{ color: "#605e5c", fontWeight: 600, marginRight: "4px" }}>Đang lọc theo:</span>

          {contextFilter && (
            <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", padding: "4px 10px", borderRadius: "16px", border: "1px solid #c7e0f4", backgroundColor: "#eff6fc", color: "#0078d4", fontSize: "12px", fontWeight: 500 }}>
              {contextFilter.invalid ? (
                <>
                  <Icon iconName="Warning" style={{ marginRight: "4px" }} />
                  <strong>Liên kết bộ lọc không hợp lệ</strong>
                </>
              ) : (
                <>
                  Liên kết: <strong>{contextFilter.message}</strong>
                </>
              )}
              <button onClick={() => contextFilter.onClear()} style={{ background: "none", border: "none", color: "#0078d4", cursor: "pointer", fontSize: "12px", padding: 0 }} title="Xóa liên kết">✕</button>
            </span>
          )}
          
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

          {selectedServiceGroup && (
            <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", padding: "4px 10px", borderRadius: "16px", border: "1px solid #c7e0f4", backgroundColor: "#eff6fc", color: "#0078d4", fontSize: "12px", fontWeight: 500 }}>
              Nhóm dịch vụ: <strong>{selectedServiceGroup}</strong>
              <button onClick={() => setSelectedServiceGroup("")} style={{ background: "none", border: "none", color: "#0078d4", cursor: "pointer", fontSize: "12px", padding: 0 }} title="Xóa nhóm dịch vụ">✕</button>
            </span>
          )}

          {selectedStatus !== "all" && (
            <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", padding: "4px 10px", borderRadius: "16px", border: "1px solid #c7e0f4", backgroundColor: "#eff6fc", color: "#0078d4", fontSize: "12px", fontWeight: 500 }}>
              Trạng thái: <strong>{selectedStatus === "active" ? "Hoạt động" : "Không hoạt động"}</strong>
              <button onClick={() => setSelectedStatus("all")} style={{ background: "none", border: "none", color: "#0078d4", cursor: "pointer", fontSize: "12px", padding: 0 }} title="Xóa trạng thái">✕</button>
            </span>
          )}

          <button
            onClick={() => {
              setSearchTerm("");
              setSelectedRegion("");
              setSelectedStatus("all");
              setSelectedServiceGroup("");
              if (contextFilter) {
                contextFilter.onClear();
              }
            }}
            style={{ display: "inline-flex", alignItems: "center", padding: "4px 12px", borderRadius: "16px", border: "1px solid #fde7e9", backgroundColor: "#fdf2f2", color: "#d13438", fontSize: "12px", fontWeight: 600, cursor: "pointer", marginLeft: "auto" }}
          >
            Xóa tất cả
          </button>
        </div>
      )}
    </>
  );
};

