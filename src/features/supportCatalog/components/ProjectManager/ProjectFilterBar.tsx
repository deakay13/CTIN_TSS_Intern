import * as React from "react";
import SearchBox from "@core/ui/SearchBox/SearchBox";
import FeatureDropdownField from "../FeatureDropdownField";
import DateField from "@core/ui/DateField/DateField";
import { formatRegionDisplay } from "@features/supportCore";
import formControlStyles from "@core/ui/styles/FormControls.module.scss";
import toolbarStyles from "../../styles/CatalogFilterToolbar.module.scss";
import { MdmContextFilter, type IMdmContextFilterProps } from "../../ui/MdmContextFilter";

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
  startDate?: string;
  setStartDate?: (val: string) => void;
  endDate?: string;
  setEndDate?: (val: string) => void;
  contextFilter?: IMdmContextFilterProps;
  actionButtons?: React.ReactNode;
}

export const resolveProjectStatusLabel = (
  selectedStatus: string,
  statusOptions: ReadonlyArray<{ value: string; label: string }>,
): string => statusOptions.find((option) => option.value === selectedStatus)?.label || selectedStatus;

export const ProjectFilterBar: React.FC<IProjectFilterBarProps> = ({
  isMobile,
  searchTerm,
  setSearchTerm,
  selectedRegion,
  setSelectedRegion,
  regionOptions,
  selectedStatus,
  setSelectedStatus,
  statusOptions,
  startDate,
  setStartDate,
  endDate,
  setEndDate,
  contextFilter,
  actionButtons,
}) => {
  const selectedStatusLabel = resolveProjectStatusLabel(selectedStatus, statusOptions);

  return (
    <>
      <div className={toolbarStyles.toolbar}>
        <div className={toolbarStyles.searchField}>
          <SearchBox
            value={searchTerm}
            onChange={setSearchTerm}
            placeholder="Mã dự án, tên, thiết bị, PO..."
          />
        </div>
        <div className={toolbarStyles.filterField} style={{ flex: isMobile ? "1 1 100%" : "0 0 175px", minWidth: isMobile ? "100%" : "170px" }}>
          <FeatureDropdownField
            searchable
            label="Cảnh báo Khách hàng"
            value={selectedStatus}
            options={statusOptions}
            onChange={setSelectedStatus}
          />
        </div>
        {setStartDate && (
          <div className={`${toolbarStyles.dateCol} ${toolbarStyles.dateFromCol}`} style={{ flex: isMobile ? "1 1 100%" : "0 0 180px", minWidth: isMobile ? "100%" : "175px" }}>
            <DateField label="Từ ngày" value={startDate || ""} onChange={setStartDate} />
          </div>
        )}
        {setEndDate && (
          <div className={`${toolbarStyles.dateCol} ${toolbarStyles.dateToCol}`} style={{ flex: isMobile ? "1 1 100%" : "0 0 180px", minWidth: isMobile ? "100%" : "175px" }}>
            <DateField label="Đến ngày" value={endDate || ""} onChange={setEndDate} />
          </div>
        )}

        {actionButtons && (
          <div className={toolbarStyles.actionButtonsWrapper}>
            {actionButtons}
          </div>
        )}
      </div>

      {contextFilter && <MdmContextFilter {...contextFilter} />}

      {(!!searchTerm.trim() || !!selectedRegion || selectedStatus !== "all" || !!startDate || !!endDate) && (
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
              Trạng thái: <strong>{selectedStatusLabel}</strong>
              <button onClick={() => setSelectedStatus("all")} style={{ background: "none", border: "none", color: "#0078d4", cursor: "pointer", fontSize: "12px", padding: 0 }} title="Xóa trạng thái">✕</button>
            </span>
          )}

          {startDate && (
            <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", padding: "4px 10px", borderRadius: "16px", border: "1px solid #c7e0f4", backgroundColor: "#eff6fc", color: "#0078d4", fontSize: "12px", fontWeight: 500 }}>
              Từ ngày: <strong>{startDate}</strong>
              <button onClick={() => setStartDate?.("")} style={{ background: "none", border: "none", color: "#0078d4", cursor: "pointer", fontSize: "12px", padding: 0 }} title="Xóa">✕</button>
            </span>
          )}

          {endDate && (
            <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", padding: "4px 10px", borderRadius: "16px", border: "1px solid #c7e0f4", backgroundColor: "#eff6fc", color: "#0078d4", fontSize: "12px", fontWeight: 500 }}>
              Đến ngày: <strong>{endDate}</strong>
              <button onClick={() => setEndDate?.("")} style={{ background: "none", border: "none", color: "#0078d4", cursor: "pointer", fontSize: "12px", padding: 0 }} title="Xóa">✕</button>
            </span>
          )}

          <button
            onClick={() => {
              setSearchTerm("");
              setSelectedRegion("");
              setSelectedStatus("all");
              setStartDate?.("");
              setEndDate?.("");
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
