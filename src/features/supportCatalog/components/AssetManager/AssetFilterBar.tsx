import * as React from "react";
import SearchBox from "@core/ui/SearchBox/SearchBox";
import DropdownField2 from "../FeatureDropdownField2";
import DateField from "@core/ui/DateField/DateField";
import formControlStyles from "@core/ui/styles/FormControls.module.scss";
import { type IMdmContextFilterProps } from "../../ui/MdmContextFilter";
import { Icon } from "@fluentui/react";

export interface IAssetFilterBarProps {
  isMobile: boolean;
  searchTerm: string;
  setSearchTerm: (val: string) => void;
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
  selectedVendorSupportStatus?: string;
  setSelectedVendorSupportStatus?: (val: string) => void;
  STATUS_LABELS: Record<string, string>;
  onClearAll: () => void;
  contextFilter?: IMdmContextFilterProps;
  actionButtons?: React.ReactNode;
}

export const AssetFilterBar: React.FC<IAssetFilterBarProps> = ({
  isMobile, searchTerm, setSearchTerm,
  selectedVendor, setSelectedVendor, vendorOptions,
  selectedStatus, setSelectedStatus, statusOptions,
  startDate, setStartDate, endDate, setEndDate, 
  selectedVendorSupportStatus, setSelectedVendorSupportStatus,
  STATUS_LABELS, onClearAll, contextFilter, actionButtons
}) => {
  const hasActiveFilters = !!searchTerm.trim() || (selectedVendor && selectedVendor !== "all") || selectedStatus !== "all" || !!startDate || !!endDate || (selectedVendorSupportStatus && selectedVendorSupportStatus !== "all");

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
          <SearchBox value={searchTerm} onChange={setSearchTerm} placeholder="Mã, tên thiết bị, S/N, P/N, vị trí..." />
        </div>

        {vendorOptions.length > 0 && (
          <div style={{ flex: isMobile ? "1 1 100%" : "0 0 110px", minWidth: isMobile ? "100%" : "110px" }}>
            <DropdownField2 label="Hãng" searchable value={selectedVendor} options={vendorOptions} onChange={setSelectedVendor} />
          </div>
        )}
        
        {setSelectedVendorSupportStatus && (
          <div style={{ flex: isMobile ? "1 1 100%" : "0 0 130px", minWidth: isMobile ? "100%" : "130px" }}>
            <DropdownField2
              label="Cảnh báo Hãng"
              searchable
              value={selectedVendorSupportStatus || "all"}
              options={[
                { value: "all", label: "Tất cả" },
                { value: "ACTIVE", label: "Đang hiệu lực" },
                { value: "WARNING", label: "Sắp hết hạn" },
                { value: "EXPIRED", label: "Đã hết hạn" },
                { value: "SERVICE NOT PURCHASED", label: "Chưa mua dịch vụ" }
              ]}
              onChange={setSelectedVendorSupportStatus}
            />
          </div>
        )}

        <div style={{ flex: isMobile ? "1 1 100%" : "0 0 110px", minWidth: isMobile ? "100%" : "110px" }}>
          <DropdownField2 label="Trạng thái" searchable value={selectedStatus} options={statusOptions} onChange={setSelectedStatus} />
        </div>
        <div style={{ flex: isMobile ? "1 1 100%" : "0 0 130px", minWidth: isMobile ? "100%" : "130px" }}>
          <DateField label="Từ ngày" value={startDate} onChange={setStartDate} />
        </div>
        <div style={{ flex: isMobile ? "1 1 100%" : "0 0 130px", minWidth: isMobile ? "100%" : "130px" }}>
          <DateField label="Đến ngày" value={endDate} onChange={setEndDate} />
        </div>

        {actionButtons && (
          <div
            style={{
              marginLeft: isMobile ? "0" : "auto",
              display: "flex",
              flexDirection: "column",
              width: isMobile ? "100%" : "auto",
              marginTop: isMobile ? "8px" : "0",
            }}
          >
            {!isMobile && <label className={formControlStyles.fieldLabel}>&nbsp;</label>}
            <div style={{ display: "flex", gap: "8px", justifyContent: isMobile ? "stretch" : "flex-end" }}>
              {actionButtons}
            </div>
          </div>
        )}
      </div>

      {(!!contextFilter || !!searchTerm.trim() || (selectedVendor && selectedVendor !== "all") || selectedStatus !== "all" || !!startDate || !!endDate || (selectedVendorSupportStatus && selectedVendorSupportStatus !== "all")) && (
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
              <button onClick={() => setSearchTerm("")} style={{ background: "none", border: "none", color: "#0078d4", cursor: "pointer", fontSize: "12px", padding: 0 }} title="Xóa">✕</button>
            </span>
          )}
          {selectedVendor && selectedVendor !== "all" && (
            <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", padding: "4px 10px", borderRadius: "16px", border: "1px solid #c7e0f4", backgroundColor: "#eff6fc", color: "#0078d4", fontSize: "12px", fontWeight: 500 }}>
              Hãng: <strong>{selectedVendor}</strong>
              <button onClick={() => setSelectedVendor("all")} style={{ background: "none", border: "none", color: "#0078d4", cursor: "pointer", fontSize: "12px", padding: 0 }} title="Xóa">✕</button>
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
              Đến ngày: <strong>{new Date(endDate).toLocaleDateString("vi-VN")}</strong>
              <button onClick={() => setEndDate("")} style={{ background: "none", border: "none", color: "#0078d4", cursor: "pointer", fontSize: "12px", padding: 0 }} title="Xóa">✕</button>
            </span>
          )}

          {selectedVendorSupportStatus && selectedVendorSupportStatus !== "all" && (
            <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", padding: "4px 10px", borderRadius: "16px", border: "1px solid #c7e0f4", backgroundColor: "#eff6fc", color: "#0078d4", fontSize: "12px", fontWeight: 500 }}>
              Cảnh báo Hãng: <strong>{selectedVendorSupportStatus === "EXPIRED" ? "Đã hết hạn" : selectedVendorSupportStatus === "SERVICE NOT PURCHASED" ? "Chưa mua dịch vụ" : selectedVendorSupportStatus === "WARNING" ? "Sắp hết hạn" : selectedVendorSupportStatus === "ACTIVE" ? "Đang hiệu lực" : selectedVendorSupportStatus}</strong>
              <button onClick={() => setSelectedVendorSupportStatus?.("all")} style={{ background: "none", border: "none", color: "#0078d4", cursor: "pointer", fontSize: "12px", padding: 0 }} title="Xóa cảnh báo hãng">✕</button>
            </span>
          )}

          <button
            onClick={() => {
              setSearchTerm("");
              setSelectedVendor("all");
              setSelectedStatus("all");
              setStartDate("");
              setEndDate("");
              setSelectedVendorSupportStatus?.("all");
              if (contextFilter) {
                contextFilter.onClear();
              }
              onClearAll();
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
