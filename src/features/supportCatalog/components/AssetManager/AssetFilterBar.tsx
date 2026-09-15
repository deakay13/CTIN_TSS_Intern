import * as React from "react";
import SearchBox from "@core/ui/SearchBox/SearchBox";
import DropdownField2 from "../FeatureDropdownField2";
import DateField from "@core/ui/DateField/DateField";
import formControlStyles from "@core/ui/styles/FormControls.module.scss";
import toolbarStyles from "../../styles/CatalogFilterToolbar.module.scss";
import { MdmContextFilter, type IMdmContextFilterProps } from "../../ui/MdmContextFilter";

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
      <div className={toolbarStyles.toolbar} style={{ position: "relative", zIndex: 999 }}>
        <div className={toolbarStyles.searchField}>
          <SearchBox value={searchTerm} onChange={setSearchTerm} placeholder="Mã, tên thiết bị, S/N, P/N, vị trí..." />
        </div>

        {vendorOptions.length > 0 && (
          <div className={toolbarStyles.filterField} style={{ flex: isMobile ? "1 1 100%" : "0 0 150px", minWidth: isMobile ? "100%" : "145px" }}>
            <DropdownField2 label="Hãng" searchable value={selectedVendor} options={vendorOptions} onChange={setSelectedVendor} />
          </div>
        )}
        
        {setSelectedVendorSupportStatus && (
          <div className={toolbarStyles.filterField} style={{ flex: isMobile ? "1 1 100%" : "0 0 200px", minWidth: isMobile ? "100%" : "195px" }}>
            <DropdownField2
              label="Cảnh báo Hãng"
              searchable
              value={selectedVendorSupportStatus || "all"}
              options={[
                { value: "all", label: "Tất cả cảnh báo hãng" },
                { value: "ACTIVE", label: "Đang hiệu lực" },
                { value: "WARNING", label: "Sắp hết hạn" },
                { value: "EXPIRED", label: "Đã hết hạn" },
                { value: "SERVICE NOT PURCHASED", label: "Chưa mua dịch vụ" }
              ]}
              onChange={setSelectedVendorSupportStatus}
            />
          </div>
        )}

        <div className={toolbarStyles.filterField} style={{ flex: isMobile ? "1 1 100%" : "0 0 175px", minWidth: isMobile ? "100%" : "170px" }}>
          <DropdownField2 label="Trạng thái" searchable value={selectedStatus} options={statusOptions} onChange={setSelectedStatus} />
        </div>
        <div className={`${toolbarStyles.dateCol} ${toolbarStyles.dateFromCol}`} style={{ flex: isMobile ? "1 1 100%" : "0 0 180px", minWidth: isMobile ? "100%" : "175px" }}>
          <DateField label="Từ ngày" value={startDate} onChange={setStartDate} />
        </div>
        <div className={`${toolbarStyles.dateCol} ${toolbarStyles.dateToCol}`} style={{ flex: isMobile ? "1 1 100%" : "0 0 180px", minWidth: isMobile ? "100%" : "175px" }}>
          <DateField label="Đến ngày" value={endDate} onChange={setEndDate} />
        </div>

        {actionButtons && (
          <div className={toolbarStyles.actionButtonsWrapper}>
            {actionButtons}
          </div>
        )}
      </div>

      {contextFilter && <MdmContextFilter {...contextFilter} />}

      {hasActiveFilters && (
        <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: "8px", marginBottom: "16px", padding: "8px 12px", backgroundColor: "#faf9f8", borderRadius: "8px", border: "1px solid #f3f2f1", fontSize: "13px" }}>
          <span style={{ color: "#605e5c", fontWeight: 600, marginRight: "4px" }}>Đang lọc theo:</span>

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
