import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import { useIsMobile, useBlocker } from "@core/hooks";
import Modal from "@core/ui/Modal/Modal";
import ActionButton from "@core/ui/buttons/ActionButton";
import { type Column } from "@core/ui/table/DataTable";
import { type CatalogImportEntityType } from "../services/CatalogExcelTemplateService";
import type { ICatalogImportRowResult } from "../services/CatalogExcelValidatorService";
import { useExcelImport, type IExcelImportProps } from "../viewmodels/useExcelImport";
import { ExcelImportDropZone } from "./ExcelImportDropZone";
import { ExcelImportPreviewTable } from "./ExcelImportPreviewTable";
import { InlineAlert } from "@core/ui/InlineAlert";

export interface IExcelImportModalProps extends Omit<IExcelImportProps, 'fileInputRef'> {
  isOpen: boolean;
}

export const ExcelImportModal: React.FC<IExcelImportModalProps> = ({
  isOpen,
  onClose,
  entityType,
  existingKeys,
  referencedKeys,
  customerKeys,
  slaKeys,
  teamKeys,
  deviceKeys,
  poKeys,
  vendorKeys,
  onImportConfirm,
  dynamicOptions,
  validateKeysAsync,
}) => {
  const isMobile = useIsMobile(768);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const {
    template,
    file,
    validationSummary,
    isParsing,
    isSubmitting,
    importResult,
    isDragging,
    resetState,
    handleClose,
    handleFileChange,
    handleDragOver,
    handleDragLeave,
    handleDrop,
    handleConfirm,
    handleDownloadTemplate,
  } = useExcelImport({
    entityType,
    existingKeys,
    referencedKeys,
    customerKeys,
    slaKeys,
    teamKeys,
    deviceKeys,
    poKeys,
    vendorKeys,
    dynamicOptions,
    validateKeysAsync,
    onImportConfirm,
    onClose,
    fileInputRef,
  });

  useBlocker(isParsing || isSubmitting);

  // Preview DataTable columns matching exact headers & clear bulleted errors
  const columns: Column<ICatalogImportRowResult>[] = React.useMemo(() => {
    const cols: Column<ICatalogImportRowResult>[] = [
      {
        id: "rowNumber",
        title: "Dòng Excel",
        width: "110px",
        render: (item) => (
          <span style={{ fontWeight: 600, color: "#0078d4" }}>
            Dòng {item.rowNumber}
          </span>
        ),
      },
      {
        id: "status",
        title: "Trạng thái",
        width: "130px",
        render: (item) => (
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "4px",
              padding: "4px 10px",
              borderRadius: "12px",
              fontSize: "12px",
              fontWeight: 600,
              color: item.isValid ? "#107c41" : "#a80000",
              backgroundColor: item.isValid ? "#dff6dd" : "#fde7e9",
              whiteSpace: "nowrap",
            }}
          >
            <Icon iconName={item.isValid ? "CheckMark" : "ErrorBadge"} style={{ fontSize: 12 }} />
            {item.isValid ? "Hợp lệ" : "Lỗi dữ liệu"}
          </span>
        ),
      },
      ...template.columns.map((c) => {
        let colWidth = "170px";
        if (c.key.includes("Name") || c.key.includes("name")) colWidth = "230px";
        else if (c.key.includes("Date") || c.key.includes("At") || c.key.includes("service") || c.key.includes("warranty")) colWidth = "220px";
        else if (c.key === "code" || c.key === "assetCode") colWidth = "150px";

        return {
          id: c.key,
          title: c.headerName,
          width: colWidth,
          render: (item: ICatalogImportRowResult) => (
            <span style={{ whiteSpace: "normal", wordBreak: "break-word" }}>
              {item.data[c.key] || "—"}
            </span>
          ),
        };
      }),
      {
        id: "errors",
        title: "Chi tiết lỗi",
        width: "340px",
        render: (item) =>
          item.errors.length > 0 ? (
            <div style={{ padding: "4px 0" }}>
              <ul style={{ margin: 0, paddingLeft: "18px", color: "#a80000", fontSize: "12px", fontWeight: 500, lineHeight: "1.6" }}>
                {item.errors.map((err, idx) => (
                  <li key={idx} style={{ marginBottom: "3px" }}>
                    {err}
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <span style={{ color: "#107c41", fontSize: "12px", fontWeight: 600 }}>-</span>
          ),
      },
    ];
    return cols;
  }, [template]);

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title={`Import Dữ liệu ${template.title} từ Excel`}
      size={isMobile ? "fullscreen" : "large"}
      headerIcon="ExcelDocument"
      closeOnOverlayClick={false}
      footer={
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", width: "100%" }}>
          <ActionButton
            variant="ghost"
            iconName="Download"
            label="Tải file Excel mẫu (.xlsx)"
            onClick={() => { void handleDownloadTemplate(); }}
          />
          <div style={{ display: "flex", gap: "8px" }}>
            {file && (
              <ActionButton
                variant="ghost"
                iconName="Refresh"
                label="Chọn file khác"
                onClick={() => {
                  resetState();
                  setTimeout(() => {
                    fileInputRef.current?.click();
                  }, 50);
                }}
              />
            )}

            {validationSummary && validationSummary.validRows > 0 && (
              <ActionButton
                variant="full"
                iconName="Save"
                label={isSubmitting ? "Đang lưu..." : `Xác nhận nhập (${validationSummary.validRows}) bản ghi`}
                disabled={isSubmitting}
                onClick={() => { void handleConfirm(); }}
              />
            )}
          </div>
        </div>
      }
    >
      <ExcelImportDropZone
        file={file}
        isDragging={isDragging}
        fileInputRef={fileInputRef}
        onFileChange={handleFileChange}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      />

      {importResult && (
        <div style={{ marginTop: "12px" }}>
          <InlineAlert type="error" message={importResult} />
        </div>
      )}

      {isParsing && (
        <div style={{ padding: "24px", textAlign: "center", color: "#0078d4", fontWeight: 500 }}>
          <Icon iconName="Spinner" style={{ fontSize: 20, marginRight: 8 }} />
          Đang đọc và phân tích file Excel dữ liệu...
        </div>
      )}

      {validationSummary && !isParsing && (
        <ExcelImportPreviewTable validationSummary={validationSummary} columns={columns} />
      )}
    </Modal>
  );
};

