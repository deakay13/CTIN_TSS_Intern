import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import { useIsMobile } from "@core/hooks";
import DataTable, { Column } from "@core/ui/table/DataTable";
import { PaginationControls, usePagination } from "@core/ui/pagination";
import type { ICatalogImportRowResult, ICatalogImportValidationSummary } from "../services/CatalogExcelValidatorService";

export interface IExcelImportPreviewTableProps {
  validationSummary: ICatalogImportValidationSummary;
  columns: Column<ICatalogImportRowResult>[];
}

export const ExcelImportPreviewTable: React.FC<IExcelImportPreviewTableProps> = ({
  validationSummary,
  columns,
}) => {
  const isMobile = useIsMobile(768);
  const previewRows = React.useMemo(() => validationSummary.rows || [], [validationSummary]);
  const previewPagination = usePagination(previewRows, 10);

  return (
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
            Xem trước kết quả kiểm tra dữ liệu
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
  );
};
