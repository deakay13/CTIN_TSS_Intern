import * as React from "react";
import SearchBox from "@core/ui/SearchBox/SearchBox";
import DropdownField2 from "../FeatureDropdownField2";
import DateField from "@core/ui/DateField/DateField";
import formControlStyles from "@core/ui/styles/FormControls.module.scss";

export interface IAssetFilterBarProps {
  isMobile: boolean;
  searchTerm: string;
  setSearchTerm: (val: string) => void;
  selectedType: string;
  setSelectedType: (val: string) => void;
  typeOptions: any[];
  selectedTechGroup: string;
  setSelectedTechGroup: (val: string) => void;
  techGroupOptions: any[];
  selectedVendor: string;
  setSelectedVendor: (val: string) => void;
  vendorOptions: any[];
  selectedStatus: string;
  setSelectedStatus: (val: string) => void;
  statusOptions: any[];
  startDate: string;
  setStartDate: (val: string) => void;
  endDate: string;
  setEndDate: (val: string) => void;
  STATUS_LABELS: Record<string, string>;
  onClearAll: () => void;
  actionButtons?: React.ReactNode;
}

export const AssetFilterBar: React.FC<IAssetFilterBarProps> = ({
  isMobile, searchTerm, setSearchTerm, selectedType, setSelectedType, typeOptions,
  selectedTechGroup, setSelectedTechGroup, techGroupOptions,
  selectedVendor, setSelectedVendor, vendorOptions,
  selectedStatus, setSelectedStatus, statusOptions,
  startDate, setStartDate, endDate, setEndDate, STATUS_LABELS, onClearAll, actionButtons
}) => {
  const hasActiveFilters = !!searchTerm.trim() || !!selectedType || !!selectedTechGroup || !!selectedVendor || selectedStatus !== "all" || !!startDate || !!endDate;

  return (
    <>
      <div
        style={{
          display: "flex", flexDirection: isMobile ? "column" : "row", flexWrap: "wrap",
          gap: "12px", marginBottom: "16px", width: "100%", boxSizing: "border-box",
          alignItems: isMobile ? "stretch" : "flex-end", overflow: "visible",
          position: "relative", zIndex: 999,
        }}
      >
        <div className={formControlStyles.fieldGroup} style={{ flex: isMobile ? "1 1 100%" : "0 1 260px", minWidth: isMobile ? "100%" : "220px" }}>
          <label className={formControlStyles.fieldLabel}>Tìm kiếm</label>
          <SearchBox value={searchTerm} onChange={setSearchTerm} placeholder="Mã/Tên thiết bị, S/N, P/N, Vị trí, Hãng, Mã/Tên dự án" />
        </div>
        {typeOptions.length > 1 && (
          <div style={{ flex: isMobile ? "1 1 100%" : "0 0 100px", minWidth: isMobile ? "100%" : "100px" }}>
            <DropdownField2 label="Loại" searchable value={selectedType} options={typeOptions} onChange={setSelectedType} />
          </div>
        )}
        {techGroupOptions.length > 1 && (
          <div style={{ flex: isMobile ? "1 1 100%" : "0 0 130px", minWidth: isMobile ? "100%" : "130px" }}>
            <DropdownField2 label="Nhóm công nghệ" searchable value={selectedTechGroup} options={techGroupOptions} onChange={setSelectedTechGroup} />
          </div>
        )}
        {vendorOptions.length > 1 && (
          <div style={{ flex: isMobile ? "1 1 100%" : "0 0 100px", minWidth: isMobile ? "100%" : "100px" }}>
            <DropdownField2 label="Hãng" searchable value={selectedVendor} options={vendorOptions} onChange={setSelectedVendor} />
          </div>
        )}
        <div style={{ flex: isMobile ? "1 1 100%" : "0 0 100px", minWidth: isMobile ? "100%" : "100px" }}>
          <DropdownField2 label="Trạng thái" searchable value={selectedStatus} options={statusOptions} onChange={setSelectedStatus} />
        </div>
        <div style={{ flex: isMobile ? "1 1 100%" : "0 0 125px", minWidth: isMobile ? "100%" : "125px" }}>
          <DateField label="Từ ngày" value={startDate} onChange={setStartDate} />
        </div>
        <div style={{ flex: isMobile ? "1 1 100%" : "0 0 125px", minWidth: isMobile ? "100%" : "125px" }}>
          <DateField label="Đến ngày" value={endDate} onChange={setEndDate} />
        </div>

        {actionButtons && (
          <div
            style={{
              marginLeft: isMobile ? "0" : "auto",
              display: "flex",
              gap: "8px",
              width: isMobile ? "100%" : "auto",
              justifyContent: isMobile ? "stretch" : "flex-end",
              marginTop: isMobile ? "8px" : "0",
            }}
          >
            {actionButtons}
          </div>
        )}
      </div>

      {hasActiveFilters && (
        <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: "8px", marginBottom: "16px", padding: "8px 12px", backgroundColor: "#faf9f8", borderRadius: "8px", border: "1px solid #f3f2f1", fontSize: "13px" }}>
          <span style={{ color: "#605e5c", fontWeight: 600, marginRight: "4px" }}>Đang lọc theo:</span>
          
          {searchTerm.trim() && (
            <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", padding: "4px 10px", borderRadius: "16px", border: "1px solid #c7e0f4", backgroundColor: "#eff6fc", color: "#0078d4", fontSize: "12px", fontWeight: 500 }}>
              Từ khóa: <strong>"{searchTerm}"</strong>
              <button onClick={() => setSearchTerm("")} style={{ background: "none", border: "none", color: "#0078d4", cursor: "pointer", fontSize: "12px", padding: 0 }} title="Xóa">✕</button>
            </span>
          )}
          {selectedType && (
            <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", padding: "4px 10px", borderRadius: "16px", border: "1px solid #c7e0f4", backgroundColor: "#eff6fc", color: "#0078d4", fontSize: "12px", fontWeight: 500 }}>
              Loại: <strong>{selectedType}</strong>
              <button onClick={() => setSelectedType("")} style={{ background: "none", border: "none", color: "#0078d4", cursor: "pointer", fontSize: "12px", padding: 0 }} title="Xóa">✕</button>
            </span>
          )}
          {selectedTechGroup && (
            <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", padding: "4px 10px", borderRadius: "16px", border: "1px solid #c7e0f4", backgroundColor: "#eff6fc", color: "#0078d4", fontSize: "12px", fontWeight: 500 }}>
              Công nghệ: <strong>{selectedTechGroup}</strong>
              <button onClick={() => setSelectedTechGroup("")} style={{ background: "none", border: "none", color: "#0078d4", cursor: "pointer", fontSize: "12px", padding: 0 }} title="Xóa">✕</button>
            </span>
          )}
          {selectedVendor && (
            <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", padding: "4px 10px", borderRadius: "16px", border: "1px solid #c7e0f4", backgroundColor: "#eff6fc", color: "#0078d4", fontSize: "12px", fontWeight: 500 }}>
              Hãng: <strong>{selectedVendor}</strong>
              <button onClick={() => setSelectedVendor("")} style={{ background: "none", border: "none", color: "#0078d4", cursor: "pointer", fontSize: "12px", padding: 0 }} title="Xóa">✕</button>
            </span>
          )}
          {selectedStatus !== "all" && (
            <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", padding: "4px 10px", borderRadius: "16px", border: "1px solid #c7e0f4", backgroundColor: "#eff6fc", color: "#0078d4", fontSize: "12px", fontWeight: 500 }}>
              Trạng thái: <strong>{STATUS_LABELS[selectedStatus] || selectedStatus}</strong>
              <button onClick={() => setSelectedStatus("all")} style={{ background: "none", border: "none", color: "#0078d4", cursor: "pointer", fontSize: "12px", padding: 0 }} title="Xóa">✕</button>
            </span>
          )}
          {startDate && (
            <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", padding: "4px 10px", borderRadius: "16px", border: "1px solid #c7e0f4", backgroundColor: "#eff6fc", color: "#0078d4", fontSize: "12px", fontWeight: 500 }}>
              Từ ngày: <strong>{startDate}</strong>
              <button onClick={() => setStartDate("")} style={{ background: "none", border: "none", color: "#0078d4", cursor: "pointer", fontSize: "12px", padding: 0 }} title="Xóa">✕</button>
            </span>
          )}
          {endDate && (
            <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", padding: "4px 10px", borderRadius: "16px", border: "1px solid #c7e0f4", backgroundColor: "#eff6fc", color: "#0078d4", fontSize: "12px", fontWeight: 500 }}>
              Đến ngày: <strong>{endDate}</strong>
              <button onClick={() => setEndDate("")} style={{ background: "none", border: "none", color: "#0078d4", cursor: "pointer", fontSize: "12px", padding: 0 }} title="Xóa">✕</button>
            </span>
          )}
          <button
            onClick={onClearAll}
            style={{ display: "inline-flex", alignItems: "center", padding: "4px 12px", borderRadius: "16px", border: "1px solid #fde7e9", backgroundColor: "#fdf2f2", color: "#d13438", fontSize: "12px", fontWeight: 600, cursor: "pointer", marginLeft: "auto" }}
          >
            Xóa tất cả
          </button>
        </div>
      )}
    </>
  );
};
