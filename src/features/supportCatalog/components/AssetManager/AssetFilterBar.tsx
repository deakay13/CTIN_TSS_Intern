import * as React from "react";
import SearchBox from "@core/ui/SearchBox/SearchBox";
import DropdownField2 from "../FeatureDropdownField2";
import DateField from "@core/ui/DateField/DateField";
import ActionButton from "@core/ui/buttons/ActionButton";
import { SidePanel } from "@core/ui/SidePanel/SidePanel";
import { Icon } from "@fluentui/react/lib/Icon";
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
  const [isAdvancedFilterOpen, setIsAdvancedFilterOpen] = React.useState(false);

  const advancedFilterCount = (
    (selectedVendorSupportStatus && selectedVendorSupportStatus !== "all" ? 1 : 0) +
    (startDate ? 1 : 0) +
    (endDate ? 1 : 0)
  );

  const mobileTotalFilterCount = advancedFilterCount +
    (selectedVendor && selectedVendor !== "all" ? 1 : 0) +
    (selectedStatus !== "all" ? 1 : 0);

  const vendorSupportStatusOptions = React.useMemo(() => [
    { value: "all", label: "Tất cả cảnh báo hãng" },
    { value: "ACTIVE", label: "Đang hiệu lực" },
    { value: "WARNING", label: "Sắp hết hạn" },
    { value: "EXPIRED", label: "Đã hết hạn" },
    { value: "SERVICE NOT PURCHASED", label: "Chưa mua dịch vụ" }
  ], []);

  const handleResetAdvancedFilters = React.useCallback(() => {
    setSelectedVendorSupportStatus?.("all");
    setStartDate("");
    setEndDate("");
  }, [setSelectedVendorSupportStatus, setStartDate, setEndDate]);

  const hasActiveFilters = !!searchTerm.trim() ||
    (selectedVendor && selectedVendor !== "all") ||
    selectedStatus !== "all" ||
    !!startDate ||
    !!endDate ||
    (selectedVendorSupportStatus && selectedVendorSupportStatus !== "all");

  return (
    <>
      <div className={toolbarStyles.toolbar} style={{ position: "relative", zIndex: 999 }}>
        <div className={toolbarStyles.searchField}>
          <SearchBox value={searchTerm} onChange={setSearchTerm} placeholder="Mã, tên thiết bị, S/N, P/N, vị trí..." />
        </div>

        {/* Dropdown Hãng (chỉ hiển thị trên Desktop / Tablet) */}
        {!isMobile && vendorOptions.length > 0 && (
          <div className={toolbarStyles.filterField} style={{ flex: "0 0 160px", minWidth: "150px" }}>
            <DropdownField2 label="Nhà cung cấp" searchable value={selectedVendor} options={vendorOptions} onChange={setSelectedVendor} />
          </div>
        )}

        {/* Dropdown Trạng thái (chỉ hiển thị trên Desktop / Tablet) */}
        {!isMobile && (
          <div className={toolbarStyles.filterField} style={{ flex: "0 0 170px", minWidth: "160px" }}>
            <DropdownField2 label="Trạng thái" searchable value={selectedStatus} options={statusOptions} onChange={setSelectedStatus} />
          </div>
        )}

        {/* Nút Bộ lọc nâng cao (Desktop / Tablet) */}
        {!isMobile && (
          <div className={toolbarStyles.filterField} style={{ flex: "0 0 auto" }}>
            <button
              type="button"
              className={`${toolbarStyles.advancedFilterBtn} ${advancedFilterCount > 0 ? toolbarStyles.hasActiveFilter : ""}`}
              onClick={() => setIsAdvancedFilterOpen(true)}
              aria-label="Mở bộ lọc nâng cao"
            >
              <Icon iconName="Filter" style={{ fontSize: "14px", color: advancedFilterCount > 0 ? "#0078d4" : "#64748b" }} />
              <span>Bộ lọc nâng cao</span>
              {advancedFilterCount > 0 && (
                <span className={toolbarStyles.filterBadge}>{advancedFilterCount}</span>
              )}
            </button>
          </div>
        )}

        {/* Cụm nút Thao tác trên Desktop/Tablet */}
        {!isMobile && actionButtons && (
          <div className={toolbarStyles.actionButtonsWrapper}>
            {actionButtons}
          </div>
        )}

        {/* Hàng điều khiển Mobile: Nút Bộ lọc + Nút Thêm mới */}
        {isMobile && (
          <div className={toolbarStyles.mobileControlsRow}>
            <button
              type="button"
              className={`${toolbarStyles.advancedFilterBtn} ${mobileTotalFilterCount > 0 ? toolbarStyles.hasActiveFilter : ""}`}
              onClick={() => setIsAdvancedFilterOpen(true)}
              aria-label="Mở bộ lọc thiết bị"
            >
              <Icon iconName="Filter" style={{ fontSize: "14px", color: mobileTotalFilterCount > 0 ? "#0078d4" : "#64748b" }} />
              <span>Bộ lọc</span>
              {mobileTotalFilterCount > 0 && (
                <span className={toolbarStyles.filterBadge}>{mobileTotalFilterCount}</span>
              )}
            </button>
            {actionButtons && (
              <div className={toolbarStyles.actionButtonsWrapper}>
                {actionButtons}
              </div>
            )}
          </div>
        )}
      </div>

      {/* SidePanel Bộ lọc nâng cao / Bộ lọc Mobile */}
      <SidePanel
        isOpen={isAdvancedFilterOpen}
        onClose={() => setIsAdvancedFilterOpen(false)}
        title={isMobile ? "Bộ lọc thiết bị" : "Bộ lọc nâng cao"}
        headerIcon="Filter"
        width="narrow"
        footer={
          <div className={toolbarStyles.panelFooterActions}>
            <ActionButton
              variant="ghost"
              iconName="ClearFilter"
              label={isMobile ? "Xóa bộ lọc" : "Đặt lại"}
              onClick={() => {
                if (isMobile) {
                  setSelectedVendor("all");
                  setSelectedStatus("all");
                }
                handleResetAdvancedFilters();
              }}
            />
            <ActionButton
              variant="full"
              iconName="Accept"
              label="Áp dụng"
              onClick={() => setIsAdvancedFilterOpen(false)}
            />
          </div>
        }
      >
        <div className={toolbarStyles.panelBodyContent}>
          {isMobile && vendorOptions.length > 0 && (
            <div className={formControlStyles.fieldGroup}>
              <label className={formControlStyles.fieldLabel} style={{ fontWeight: 600, color: "#323130", marginBottom: "4px", display: "block" }}>Nhà cung cấp</label>
              <DropdownField2 label="Nhà cung cấp" searchable value={selectedVendor} options={vendorOptions} onChange={setSelectedVendor} />
            </div>
          )}

          {isMobile && (
            <div className={formControlStyles.fieldGroup}>
              <label className={formControlStyles.fieldLabel} style={{ fontWeight: 600, color: "#323130", marginBottom: "4px", display: "block" }}>Trạng thái</label>
              <DropdownField2 label="Trạng thái" searchable value={selectedStatus} options={statusOptions} onChange={setSelectedStatus} />
            </div>
          )}

          {setSelectedVendorSupportStatus && (
            <div className={formControlStyles.fieldGroup}>
              <label className={formControlStyles.fieldLabel} style={{ fontWeight: 600, color: "#323130", marginBottom: "4px", display: "block" }}>Cảnh báo Hãng</label>
              <DropdownField2
                label="Cảnh báo Hãng"
                searchable
                value={selectedVendorSupportStatus || "all"}
                options={vendorSupportStatusOptions}
                onChange={setSelectedVendorSupportStatus}
              />
            </div>
          )}

          <div>
            <label className={formControlStyles.fieldLabel} style={{ fontWeight: 600, color: "#323130", marginBottom: "6px", display: "block" }}>
              Thời hạn bảo hành
            </label>
            <div className={toolbarStyles.panelDateGrid}>
              <div>
                <DateField label="Từ ngày" value={startDate} onChange={setStartDate} />
              </div>
              <div>
                <DateField label="Đến ngày" value={endDate} onChange={setEndDate} />
              </div>
            </div>
          </div>
        </div>
      </SidePanel>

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
              Nhà cung cấp: <strong>{selectedVendor}</strong>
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
