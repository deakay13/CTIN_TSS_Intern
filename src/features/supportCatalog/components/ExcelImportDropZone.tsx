import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import ActionButton from "@core/ui/buttons/ActionButton";
import { useIsMobile } from "@core/hooks";

export interface IExcelImportDropZoneProps {
  file: File | null;
  isDragging: boolean;
  fileInputRef: React.RefObject<HTMLInputElement>;
  onFileChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onDragOver: (e: React.DragEvent<HTMLDivElement>) => void;
  onDragLeave: (e: React.DragEvent<HTMLDivElement>) => void;
  onDrop: (e: React.DragEvent<HTMLDivElement>) => void;
}

export const ExcelImportDropZone: React.FC<IExcelImportDropZoneProps> = ({
  file,
  isDragging,
  fileInputRef,
  onFileChange,
  onDragOver,
  onDragLeave,
  onDrop,
}) => {
  const isMobile = useIsMobile(768);

  return (
    <div
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      style={{
        background: isDragging ? "#deecf9" : "#f8f9fa",
        border: isDragging ? "2px dashed #0078d4" : "1px dashed #0078d4",
        borderRadius: "8px",
        padding: isMobile ? "16px" : "24px",
        marginBottom: "16px",
        textAlign: "center",
        transition: "all 0.2s ease-in-out",
        cursor: "pointer",
      }}
      onClick={() => fileInputRef.current?.click()}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept=".xlsx,.xls"
        onChange={onFileChange}
        style={{ display: "none" }}
      />

      {file ? (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "8px", padding: "8px 0" }}>
          <Icon iconName="ExcelDocument" style={{ fontSize: 22, color: "#107c41" }} />
          <span style={{ fontSize: "14px", fontWeight: 600, color: "#0078d4" }}>
            File đang chọn: <span style={{ color: "#107c41" }}>{file.name}</span>
          </span>
          <span style={{ fontSize: "13px", color: "#605e5c" }}>
            ({(file.size / 1024).toFixed(1)} KB)
          </span>
        </div>
      ) : (
        <div>
          <Icon
            iconName="CloudUpload"
            style={{
              fontSize: isDragging ? 36 : 30,
              color: "#0078d4",
              marginBottom: "8px",
              transition: "all 0.2s ease-in-out",
            }}
          />
          <div style={{ fontSize: "15px", fontWeight: 600, color: "#323130", marginBottom: "4px" }}>
            {isDragging ? "Thả tập tin vào đây để tải lên" : "Chọn hoặc Kéo thả file Excel vào đây"}
          </div>
          <div style={{ fontSize: "13px", color: "#605e5c", marginBottom: "14px" }}>
            Hỗ trợ định dạng .xlsx, .xls (Tối đa 10MB)
          </div>
          <ActionButton
            variant="full"
            iconName="OpenFile"
            label="Chọn file từ máy tính"
            onClick={() => fileInputRef.current?.click()}
          />
        </div>
      )}
    </div>
  );
};
