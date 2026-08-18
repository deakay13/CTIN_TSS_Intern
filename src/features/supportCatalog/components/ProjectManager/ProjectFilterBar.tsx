import * as React from "react";
import SearchBox from "@core/ui/SearchBox/SearchBox";
import formControlStyles from "@core/ui/styles/FormControls.module.scss";

export interface IProjectFilterBarProps {
  isMobile: boolean;
  searchTerm: string;
  setSearchTerm: (val: string) => void;
  actionButtons?: React.ReactNode;
}

export const ProjectFilterBar: React.FC<IProjectFilterBarProps> = ({
  isMobile,
  searchTerm,
  setSearchTerm,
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
        <div
          className={formControlStyles.fieldGroup}
          style={{
            flex: isMobile ? "1 1 100%" : "0 1 260px",
            minWidth: isMobile ? "100%" : "220px",
          }}
        >
          <label className={formControlStyles.fieldLabel}>Tìm kiếm</label>
          <SearchBox
            value={searchTerm}
            onChange={setSearchTerm}
            placeholder="Mã dự án, tên, thiết bị, PO..."
          />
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

      {(!!searchTerm.trim()) && (
        <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: "8px", marginBottom: "16px", padding: "8px 12px", backgroundColor: "#faf9f8", borderRadius: "8px", border: "1px solid #f3f2f1", fontSize: "13px" }}>
          <span style={{ color: "#605e5c", fontWeight: 600, marginRight: "4px" }}>Đang lọc theo:</span>
          
          {searchTerm.trim() && (
            <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", padding: "4px 10px", borderRadius: "16px", border: "1px solid #c7e0f4", backgroundColor: "#eff6fc", color: "#0078d4", fontSize: "12px", fontWeight: 500 }}>
              Từ khóa: <strong>"{searchTerm}"</strong>
              <button onClick={() => setSearchTerm("")} style={{ background: "none", border: "none", color: "#0078d4", cursor: "pointer", fontSize: "12px", padding: 0 }} title="Xóa từ khóa">✕</button>
            </span>
          )}

          <button
            onClick={() => { setSearchTerm(""); }}
            style={{ display: "inline-flex", alignItems: "center", padding: "4px 12px", borderRadius: "16px", border: "1px solid #fde7e9", backgroundColor: "#fdf2f2", color: "#d13438", fontSize: "12px", fontWeight: 600, cursor: "pointer", marginLeft: "auto" }}
          >
            Xóa tất cả
          </button>
        </div>
      )}
    </>
  );
};
