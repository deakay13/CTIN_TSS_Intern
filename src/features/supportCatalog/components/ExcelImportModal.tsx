import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";

import { useIsMobile, useBlocker } from "@core/hooks";
import Modal from "@core/ui/Modal/Modal";
import ActionButton from "@core/ui/buttons/ActionButton";
import DataTable, { Column } from "@core/ui/table/DataTable";
import { PaginationControls, usePagination } from "@core/ui/pagination";

import CatalogExcelTemplateService, { type CatalogImportEntityType } from "../services/CatalogExcelTemplateService";
import CatalogExcelValidatorService, { type ICatalogImportRowResult, type ICatalogImportValidationSummary } from "../services/CatalogExcelValidatorService";

export interface IExcelImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  entityType: CatalogImportEntityType;
  existingKeys?: Set<string>;
  referencedKeys?: Set<string>;
  customerKeys?: Set<string>;
  slaKeys?: Set<string>;
  teamKeys?: Set<string>;
  onImportConfirm: (validRows: readonly Record<string, string>[]) => Promise<void> | void;
  dynamicOptions?: Record<string, readonly string[]>;
}

export const ExcelImportModal: React.FC<IExcelImportModalProps> = ({
  isOpen,
  onClose,
  entityType,
  existingKeys = new Set(),
  referencedKeys = new Set(),
  customerKeys = new Set(),
  slaKeys = new Set(),
  teamKeys = new Set(),
  onImportConfirm,
  dynamicOptions,
}) => {
  const isMobile = useIsMobile(768);
  const template = React.useMemo(() => CatalogExcelTemplateService.getTemplate(entityType), [entityType]);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const [file, setFile] = React.useState<File | null>(null);
  const [validationSummary, setValidationSummary] = React.useState<ICatalogImportValidationSummary | null>(null);
  const [isParsing, setIsParsing] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [importResult, setImportResult] = React.useState<string | null>(null);
  const [isDragging, setIsDragging] = React.useState(false);

  useBlocker(isParsing || isSubmitting);

  const resetState = (): void => {
    setFile(null);
    setValidationSummary(null);
    setIsParsing(false);
    setIsSubmitting(false);
    setImportResult(null);
    setIsDragging(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleClose = (): void => {
    resetState();
    onClose();
  };

  const processSelectedFile = async (selectedFile: File): Promise<void> => {
    const fileName = selectedFile.name.toLowerCase();
    if (!fileName.endsWith(".xlsx") && !fileName.endsWith(".xls") && !fileName.endsWith(".csv")) {
      setImportResult("Vui lòng chọn hoặc kéo thả tập tin Excel/CSV đúng định dạng (.xlsx, .xls, .csv).");
      return;
    }

    setFile(selectedFile);
    setImportResult(null);
    setIsParsing(true);

    try {
      const summary = await CatalogExcelValidatorService.validateFile(
        entityType,
        selectedFile,
        existingKeys,
        referencedKeys,
        customerKeys,
        slaKeys,
        teamKeys,
        dynamicOptions
      );
      setValidationSummary(summary);
    } catch (err) {
      setImportResult(err instanceof Error ? err.message : "Đã xảy ra lỗi khi đọc tập tin Excel.");
    } finally {
      setIsParsing(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>): void => {
    const selectedFile = e.target.files?.[0];
    if (selectedFile) {
      void processSelectedFile(selectedFile);
    }
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>): void => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>): void => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>): void => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);

    const droppedFile = e.dataTransfer.files?.[0];
    if (droppedFile) {
      void processSelectedFile(droppedFile);
    }
  };

  const handleConfirm = async (): Promise<void> => {
    if (!validationSummary || validationSummary.validRows === 0) return;
    const validData = validationSummary.rows.filter((r) => r.isValid).map((r) => r.data);
    setIsSubmitting(true);
    try {
      await onImportConfirm(validData);
      handleClose();
    } catch (err) {
      setImportResult(err instanceof Error ? err.message : "Đã xảy ra lỗi trong quá trình nhập dữ liệu.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDownloadTemplate = async (): Promise<void> => {
    try {
      await CatalogExcelTemplateService.downloadTemplate(entityType, dynamicOptions);
    } catch (err) {
      setImportResult("Không thể tạo file Excel mẫu.");
    }
  };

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
        else if (c.key === "installationLocation") colWidth = "230px";
        else if (c.key === "code" || c.key === "assetCode") colWidth = "150px";

        return {
          id: c.key,
          title: c.headerName,
          width: colWidth,
          render: (item: ICatalogImportRowResult) => (
            <span style={{ whiteSpace: "normal", wordBreak: "break-word" }}>
              {item.data[c.key] || "-"}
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

  const previewRows = React.useMemo(() => validationSummary?.rows || [], [validationSummary]);
  const previewPagination = usePagination(previewRows, 10);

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
      {/* Drag & Drop File Upload Card Zone */}
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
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
          onChange={handleFileChange}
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
              {isDragging ? "Thả tập tin vào đây để tải lên" : "Bước 1: Chọn hoặc Kéo thả file Excel vào đây"}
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

      {importResult && (
        <div
          style={{
            padding: "12px 16px",
            marginBottom: "16px",
            borderRadius: "6px",
            display: "flex",
            alignItems: "center",
            gap: "8px",
            backgroundColor: importResult.includes("thành công") ? "#dff6dd" : "#fde7e9",
            border: `1px solid ${importResult.includes("thành công") ? "#107c41" : "#a80000"}`,
            color: importResult.includes("thành công") ? "#107c41" : "#a80000",
            fontWeight: 600,
          }}
        >
          <Icon iconName={importResult.includes("thành công") ? "CheckMark" : "ErrorBadge"} />
          <span>{importResult}</span>
        </div>
      )}

      {isParsing && (
        <div style={{ padding: "24px", textAlign: "center", color: "#0078d4", fontWeight: 500 }}>
          <Icon iconName="Spinner" style={{ fontSize: 20, marginRight: 8 }} />
          Đang đọc và phân tích file Excel dữ liệu...
        </div>
      )}

      {/* Validation Summary & Preview Table */}
      {validationSummary && !isParsing && (
        <div>
          <div
            style={{
              display: "flex",
              flexDirection: isMobile ? "column" : "row",
              justifyContent: "space-between",
              alignItems: isMobile ? "flex-start" : "center",
              gap: "8px",
              marginBottom: "12px",
              padding: "12px 16px",
              backgroundColor: "#eff6fc",
              border: "1px solid #c7e0f4",
              borderRadius: "6px",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <Icon iconName="Info" style={{ color: "#0078d4" }} />
              <span style={{ fontSize: "14px", fontWeight: 600, color: "#0078d4" }}>
                Bước 2: Xem trước kết quả kiểm tra dữ liệu
              </span>
            </div>
            <div style={{ fontSize: "13px", display: "flex", gap: "16px", flexWrap: "wrap" }}>
              <span>Tổng số dòng: <strong>{validationSummary.totalRows}</strong></span>
              <span style={{ color: "#107c41", fontWeight: 600 }}>Hợp lệ: {validationSummary.validRows}</span>
              <span style={{ color: "#a80000", fontWeight: 600 }}>Lỗi dữ liệu: {validationSummary.invalidRows}</span>
            </div>
          </div>

          <DataTable
            items={previewPagination.paginatedItems}
            columns={columns}
            wrapperStyle={{ maxHeight: "360px", overflowY: "auto" }}
            emptyTitle="Không có dữ liệu trong file"
            emptyDescription="File Excel bạn tải lên không chứa bản ghi nào."
          />

          <PaginationControls
            currentPage={previewPagination.currentPage}
            totalPages={previewPagination.totalPages}
            pageSize={previewPagination.pageSize}
            totalItems={validationSummary.totalRows}
            pageSizeOptions={[10, 20, 50, 100]}
            onPageChange={previewPagination.setCurrentPage}
            onPageSizeChange={previewPagination.setPageSize}
            unit="dòng Excel"
          />
        </div>
      )}
    </Modal>
  );
};
