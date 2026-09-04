import * as React from "react";
import { Icon, Spinner, SpinnerSize } from "@fluentui/react";
import { PageLayout } from "@core/ui/page/PageLayout";
import { PageState } from "@core/ui/page/PageState";
import { InlineAlert } from "@core/ui/InlineAlert";
import ActionButton from "@core/ui/buttons/ActionButton";
import DataTable, { Column } from "@core/ui/table/DataTable";
import { PaginationControls, usePagination } from "@core/ui/pagination";
import { useIsMobile } from "@core/hooks";
import { useProjectDataImportVM } from "../viewmodels/useProjectDataImportVM";
import { ProjectImportProgressModal } from "../components/ProjectImportProgressModal";
import { SPHttpClient } from "@microsoft/sp-http";
import { useMdmAccess, MDM_PERMISSION_ACTION_CODES } from "@features/supportCatalog";
import { saveAs } from "file-saver";
import type { ProjectDeviceAuditService } from "../services/ProjectDeviceAuditService";
import { ProjectDataTemplateService } from "../services/ProjectDataTemplateService";
import type { IProjectDataImportCurrentUser } from "../viewmodels/useProjectDataImportVM";

export interface IProjectDataImportPageProps {
  spHttpClient: SPHttpClient;
  siteUrl: string;
  deviceAuditService: ProjectDeviceAuditService;
  currentUser?: IProjectDataImportCurrentUser;
}

interface IIssueRow { sourceRow: number; message: string; }

const CARD_STYLE: React.CSSProperties = {
  background: "#ffffff",
  borderRadius: "8px",
  border: "1px solid #e1dfdd",
  boxShadow: "0 1.6px 3.6px 0 rgba(0,0,0,0.05)",
};

// Hover/focus/active feedback and liveness cues that inline styles alone can't express
// (:hover, :focus-visible, @keyframes). Respects prefers-reduced-motion.
const PAGE_ANIMATION_STYLE = `
@keyframes tssImportFadeUp {
  from { opacity: 0; transform: translateY(6px); }
  to { opacity: 1; transform: translateY(0); }
}
@keyframes tssImportStripe {
  0% { background-position: 0 0; }
  100% { background-position: 28px 0; }
}
.tss-import-card {
  animation: tssImportFadeUp 0.2s ease-out;
}
.tss-import-dropzone {
  cursor: pointer;
  transition: border-color 0.15s ease-in-out, background-color 0.15s ease-in-out, transform 0.1s ease-in-out;
}
.tss-import-dropzone:hover {
  border-color: #0078d4;
  background: #f3f9fd;
}
.tss-import-dropzone:focus-visible {
  outline: 2px solid #0078d4;
  outline-offset: 2px;
}
.tss-import-dropzone:active {
  transform: scale(0.996);
}
.tss-import-dropzone[aria-disabled="true"] {
  cursor: not-allowed;
}
.tss-progress-fill.is-active {
  background-image: linear-gradient(135deg, rgba(255,255,255,0.3) 25%, transparent 25%, transparent 50%, rgba(255,255,255,0.3) 50%, rgba(255,255,255,0.3) 75%, transparent 75%, transparent);
  background-size: 14px 14px;
  animation: tssImportStripe 0.6s linear infinite;
}
.excel-template-btn {
  background-color: #f0fdf4 !important;
  color: #107c41 !important;
  border: 1px solid #107c41 !important;
  font-weight: 600 !important;
  transition: all 0.2s ease-in-out !important;
}
.excel-template-btn:hover:not(.disabled) {
  background-color: #dcfce7 !important;
  color: #15803d !important;
  border-color: #15803d !important;
  transform: translateY(-1px);
  box-shadow: 0 2px 5px rgba(16, 124, 65, 0.18);
}
.excel-template-btn:active:not(.disabled) {
  transform: translateY(0);
}
.excel-template-btn:focus-visible {
  outline: 2px solid #107c41 !important;
  outline-offset: 2px;
}
@media (prefers-reduced-motion: reduce) {
  .tss-import-card { animation: none !important; }
  .tss-progress-fill.is-active { animation: none !important; }
  .tss-import-dropzone { transition: none !important; }
  .excel-template-btn { transform: none !important; transition: none !important; }
}
`;

const IssueRowsTable: React.FC<{ title: string; icon: string; tone: "error" | "warning"; rows: readonly IIssueRow[]; unit: string }> = ({
  title,
  icon,
  tone,
  rows,
  unit,
}) => {
  const toneColor = tone === "error" ? "#a80000" : "#8a6d00";
  const pagination = usePagination<IIssueRow>(rows as IIssueRow[], 10);

  const columns: Column<IIssueRow>[] = [
    {
      id: "sourceRow",
      title: "Dòng",
      width: "100px",
      render: (item) => <span style={{ fontWeight: 600, color: "#0078d4" }}>Dòng {item.sourceRow}</span>,
    },
    {
      id: "message",
      title: "Chi tiết",
      render: (item) => <span style={{ color: toneColor }}>{item.message}</span>,
    },
  ];

  return (
    <section style={{ marginTop: 16 }} aria-label={title}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
        <Icon iconName={icon} style={{ color: toneColor, fontSize: 15 }} />
        <h4 style={{ margin: 0, fontSize: 14, color: "#323130" }}>{title}</h4>
        <span
          style={{
            fontSize: 12,
            fontWeight: 600,
            color: toneColor,
            background: tone === "error" ? "#fde7e9" : "#fff4ce",
            borderRadius: 10,
            padding: "2px 8px",
          }}
        >
          {rows.length}
        </span>
      </div>
      <DataTable items={pagination.paginatedItems} columns={columns} compact wrapperStyle={{ maxHeight: 320, overflowY: "auto" }} />
      <PaginationControls
        currentPage={pagination.currentPage}
        totalPages={pagination.totalPages}
        pageSize={pagination.pageSize}
        totalItems={rows.length}
        pageSizeOptions={[10, 20, 50, 100]}
        onPageChange={pagination.setCurrentPage}
        onPageSizeChange={pagination.setPageSize}
        unit={unit}
      />
    </section>
  );
};

const ColumnMappingGrid: React.FC<{ mapping: { field: string; label: string; matchedHeader?: string }[]; isMobile: boolean }> = ({ mapping, isMobile }) => (
  <div
    style={{
      display: "grid",
      gridTemplateColumns: isMobile ? "1fr" : "repeat(3, 1fr)",
      gap: 8,
    }}
  >
    {mapping.map((m) => (
      <div
        key={m.field}
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
          padding: "7px 12px",
          borderRadius: 6,
          border: `1px solid ${m.matchedHeader ? "#edebe9" : "#f7e08a"}`,
          background: m.matchedHeader ? "#fcfcfc" : "#fff9e6",
          transition: "all 0.15s ease",
        }}
      >
        <span style={{ fontSize: 13, fontWeight: 500, color: "#323130" }}>{m.label}</span>
        {m.matchedHeader ? (
          <span style={{ fontSize: 12, color: "#107c41", fontWeight: 600, display: "flex", alignItems: "center", gap: 4, whiteSpace: "nowrap" }}>
            <Icon iconName="CheckMark" style={{ fontSize: 11, fontWeight: "bold" }} />
            {m.matchedHeader}
          </span>
        ) : (
          <span style={{ fontSize: 12, color: "#8a6d00", fontWeight: 600, display: "flex", alignItems: "center", gap: 4, whiteSpace: "nowrap" }}>
            <Icon iconName="Warning" style={{ fontSize: 11 }} />
            Không tìm thấy
          </span>
        )}
      </div>
    ))}
  </div>
);

const ProjectDataImportPage: React.FC<IProjectDataImportPageProps> = ({ spHttpClient, siteUrl, deviceAuditService, currentUser }) => {
  const vm = useProjectDataImportVM({ spHttpClient, siteUrl, deviceAuditService, currentUser });
  const { isLoading: isAccessLoading, access } = useMdmAccess();
  const isMobile = useIsMobile(768);
  const isTabletOrSmaller = useIsMobile(1024);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = React.useState(false);
  const [isMappingCollapsed, setIsMappingCollapsed] = React.useState(false);
  const [isDownloadingTemplate, setIsDownloadingTemplate] = React.useState(false);

  const canImport = access.can(MDM_PERMISSION_ACTION_CODES.MDM_IMPORT_EXECUTE);

  const conflictRows: IIssueRow[] = React.useMemo(
    () =>
      (vm.result?.conflicts || []).map((c) => ({
        sourceRow: c.sourceRow,
        message: `${c.entity} · ${c.field} đang là "${c.existingValue}", file là "${c.importValue}".`,
      })),
    [vm.result],
  );

  const validRowCount = vm.records.length - vm.previewErrors.length;
  const newRowCount = vm.existingRowCount !== null ? Math.max(0, validRowCount - vm.existingRowCount) : null;
  const matchedColumnCount = vm.columnMapping.filter((m) => !!m.matchedHeader).length;
  const auditLayout = isMobile ? "mobile" : isTabletOrSmaller ? "tablet" : "desktop";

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
    if (droppedFile && !vm.isWorking) void vm.handleFileChange(droppedFile);
  };

  const getImportButtonLabel = (): string => {
    if (vm.isWorking) return "Đang xử lý...";
    if (vm.isCheckingExisting) return "Đang đối soát dữ liệu...";
    if (vm.blockingDeviceIssueCount > 0) {
      return `Không thể nhập (${vm.blockingDeviceIssueCount.toLocaleString("vi-VN")} lỗi dữ liệu)`;
    }
    return `Xác nhận nhập (${validRowCount.toLocaleString("vi-VN")} dòng)`;
  };

  const downloadDeviceAuditReport = (): void => {
    if (!vm.deviceAuditArtifact) return;
    saveAs(
      new Blob([vm.deviceAuditArtifact.content], { type: vm.deviceAuditArtifact.mimeType }),
      vm.deviceAuditArtifact.fileName,
    );
  };

  const downloadTemplate = async (): Promise<void> => {
    setIsDownloadingTemplate(true);
    try {
      const template = await ProjectDataTemplateService.create();
      saveAs(template.blob, template.fileName);
    } finally {
      setIsDownloadingTemplate(false);
    }
  };

  return (
    <>
      <style>{PAGE_ANIMATION_STYLE}</style>
      <PageLayout
        title="Nhập dữ liệu dự án"
        description="Tải lên tập tin Excel hoặc CSV để đồng bộ Khách hàng, Vendor, PO, Thiết bị và Dự án."
        actions={
          !isAccessLoading && canImport ? (
            <ActionButton
              variant="ghost"
              iconName="ExcelDocument"
              label="Tải file mẫu"
              className="excel-template-btn"
              loading={isDownloadingTemplate}
              onClick={downloadTemplate}
            />
          ) : undefined
        }
      >
        {isAccessLoading ? (
          <PageState kind="loading" message="Đang xác minh quyền hạn..." />
        ) : !canImport ? (
          <PageState kind="error" message="Bạn không có quyền nhập dữ liệu danh mục dự án. (Mã quyền yêu cầu: mdm.import.execute)" />
        ) : (
          <>
            <ProjectImportProgressModal
            isOpen={vm.isCheckingModalOpen}
            file={vm.file}
            steps={vm.checkSteps}
            onClose={vm.closeCheckingModal}
            onSelectAnotherFile={() => {
              vm.closeCheckingModal();
              fileInputRef.current?.click();
            }}
          />

          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.csv"
            aria-label="Chọn tập tin dữ liệu dự án"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void vm.handleFileChange(f);
            }}
            disabled={vm.isWorking}
            style={{ display: "none" }}
          />

          {/* Upload Dropzone (when no file) OR Compact File Banner (when file selected) */}
          {vm.file ? (
            <section
              className="tss-import-card"
              style={{
                ...CARD_STYLE,
                padding: isMobile ? "12px 16px" : "14px 20px",
                display: "flex",
                flexDirection: isMobile ? "column" : "row",
                alignItems: isMobile ? "flex-start" : "center",
                justifyContent: "space-between",
                gap: 12,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0, flex: 1 }}>
                <div
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 6,
                    backgroundColor: "#e7f4ea",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                  }}
                >
                  <Icon iconName="ExcelDocument" style={{ fontSize: 20, color: "#107c41" }} />
                </div>
                <div style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
                  <span
                    style={{
                      fontSize: 14,
                      fontWeight: 600,
                      color: "#0078d4",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                    title={vm.file.name}
                  >
                    {vm.file.name}
                  </span>
                  <span style={{ fontSize: 12, color: "#605e5c" }}>
                    Dung lượng: {(vm.file.size / 1024).toFixed(1)} KB
                  </span>
                </div>
              </div>

              {!vm.isWorking && (
                <ActionButton
                  variant="ghost"
                  iconName="Refresh"
                  label="Chọn file khác"
                  onClick={() => fileInputRef.current?.click()}
                />
              )}
            </section>
          ) : (
            <div
              className="tss-import-dropzone"
              role="button"
              tabIndex={vm.isWorking ? -1 : 0}
              aria-disabled={vm.isWorking}
              aria-label="Chọn hoặc kéo thả tập tin dữ liệu dự án"
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onClick={() => !vm.isWorking && fileInputRef.current?.click()}
              onKeyDown={(e) => {
                if (vm.isWorking) return;
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              style={{
                ...CARD_STYLE,
                border: isDragging ? "2px dashed #0078d4" : "1px dashed #a4b8cc",
                background: isDragging ? "#deecf9" : "#f8f9fa",
                padding: isMobile ? 20 : 28,
                textAlign: "center",
              }}
            >
              <Icon iconName="CloudUpload" style={{ fontSize: isDragging ? 34 : 28, color: "#0078d4", marginBottom: 8, transition: "all 0.15s ease-in-out" }} />
              <div style={{ fontSize: 15, fontWeight: 600, color: "#323130", marginBottom: 4 }}>
                {isDragging ? "Thả tập tin vào đây để tải lên" : "Chọn hoặc kéo thả tập tin vào đây"}
              </div>
              <div style={{ fontSize: 13, color: "#605e5c", marginBottom: 14 }}>Hỗ trợ định dạng .xlsx, .csv (tối đa 10 MB)</div>
              <ActionButton variant="full" iconName="OpenFile" label="Chọn tập tin từ máy tính" onClick={() => fileInputRef.current?.click()} />
            </div>
          )}

          {vm.error && <InlineAlert type="error" message={vm.error} />}

          {/* Reading/parsing file — shown before preview data is available */}
          {vm.isWorking && vm.records.length === 0 && !vm.error && (
            <section className="tss-import-card" style={{ ...CARD_STYLE, padding: isMobile ? 16 : 20 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <Spinner size={SpinnerSize.small} />
                <p style={{ margin: 0, fontSize: 14, color: "#323130", fontWeight: 600 }}>{vm.statusMessage || "Đang xử lý..."}</p>
              </div>
            </section>
          )}

          {/* Preview & mapping */}
          {vm.records.length > 0 && !vm.error && (
            <section className="tss-import-card" style={{ ...CARD_STYLE, padding: isMobile ? 16 : 20 }}>
              {/* Summary Stats Header with Metric Badges */}
              <div
                style={{
                  display: "flex",
                  flexDirection: isMobile ? "column" : "row",
                  justifyContent: "space-between",
                  alignItems: isMobile ? "flex-start" : "center",
                  gap: 12,
                  marginBottom: 18,
                  padding: "12px 16px",
                  backgroundColor: "#eff6fc",
                  border: "1px solid #c7e0f4",
                  borderRadius: 8,
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <Icon iconName="Info" style={{ color: "#0078d4", fontSize: 16 }} />
                  <span style={{ fontSize: 14, fontWeight: 600, color: "#0078d4" }}>Xem trước dữ liệu</span>
                </div>

                {/* Metric Badges */}
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                  <div
                    style={{
                      fontSize: 12.5,
                      padding: "4px 10px",
                      borderRadius: 14,
                      backgroundColor: "#ffffff",
                      border: "1px solid #d2d0ce",
                      color: "#323130",
                    }}
                  >
                    <span>Tổng số dòng: <strong>{vm.records.length.toLocaleString("vi-VN")}</strong></span>
                  </div>

                  <div
                    style={{
                      fontSize: 12.5,
                      padding: "4px 10px",
                      borderRadius: 14,
                      backgroundColor: "#e7f4ea",
                      border: "1px solid #bfe5c7",
                      color: "#107c41",
                      fontWeight: 600,
                    }}
                  >
                    {`Hợp lệ: ${validRowCount.toLocaleString("vi-VN")}`}
                  </div>

                  <div
                    style={{
                      fontSize: 12.5,
                      padding: "4px 10px",
                      borderRadius: 14,
                      backgroundColor: vm.previewErrors.length > 0 ? "#fde7e9" : "#ffffff",
                      border: `1px solid ${vm.previewErrors.length > 0 ? "#f3b2b6" : "#d2d0ce"}`,
                      color: vm.previewErrors.length > 0 ? "#a80000" : "#605e5c",
                      fontWeight: 600,
                    }}
                  >
                    {`Lỗi: ${vm.previewErrors.length.toLocaleString("vi-VN")}`}
                  </div>

                  <div
                    style={{
                      fontSize: 12.5,
                      padding: "4px 10px",
                      borderRadius: 14,
                      backgroundColor: "#f3f2f1",
                      border: "1px solid #edebe9",
                      color: "#605e5c",
                      fontWeight: 600,
                    }}
                  >
                    {`Đã có trên SharePoint: ${vm.isCheckingExisting ? "đang kiểm tra..." : (vm.existingRowCount ?? 0).toLocaleString("vi-VN")}`}
                  </div>

                  {newRowCount !== null && !vm.isCheckingExisting && (
                    <div
                      style={{
                        fontSize: 12.5,
                        padding: "4px 10px",
                        borderRadius: 14,
                        backgroundColor: "#deecf9",
                        border: "1px solid #71afe5",
                        color: "#004e8c",
                        fontWeight: 700,
                      }}
                    >
                      Dòng mới: {newRowCount.toLocaleString("vi-VN")}
                    </div>
                  )}
                </div>
              </div>

              {/* Column Mapping Section Header with Collapse Toggle */}
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  marginBottom: isMappingCollapsed ? 0 : 12,
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <h4 style={{ margin: 0, fontSize: 14, color: "#323130", fontWeight: 600 }}>Ánh xạ cột</h4>
                  <span
                    style={{
                      fontSize: 12,
                      color: "#107c41",
                      backgroundColor: "#e7f4ea",
                      borderRadius: 10,
                      padding: "1px 8px",
                      fontWeight: 600,
                    }}
                  >
                    {matchedColumnCount}/{vm.columnMapping.length} cột khớp
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setIsMappingCollapsed((prev) => !prev)}
                  style={{
                    background: "none",
                    border: "none",
                    color: "#0078d4",
                    fontSize: 12.5,
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    gap: 4,
                    fontWeight: 500,
                    padding: "4px 8px",
                    borderRadius: 4,
                  }}
                  aria-label={isMappingCollapsed ? "Mở rộng ánh xạ cột" : "Thu gọn ánh xạ cột"}
                >
                  <span>{isMappingCollapsed ? "Xem chi tiết" : "Thu gọn"}</span>
                  <Icon iconName={isMappingCollapsed ? "ChevronDown" : "ChevronUp"} style={{ fontSize: 10 }} />
                </button>
              </div>

              {!isMappingCollapsed && (
                <ColumnMappingGrid mapping={vm.columnMapping} isMobile={isMobile} />
              )}

              {vm.deviceAuditResult && vm.deviceAuditArtifact && (
                <section
                  aria-label="Kết quả đối soát thiết bị"
                  data-audit-layout={auditLayout}
                  style={{
                    marginTop: 16,
                    padding: isMobile ? 12 : 16,
                    borderRadius: 8,
                    border: `1px solid ${vm.deviceAuditResult.attentionIssueCount > 0 ? "#f7d070" : "#9fd7aa"}`,
                    backgroundColor: vm.deviceAuditResult.attentionIssueCount > 0 ? "#fff9e6" : "#f0f9f2",
                    display: "flex",
                    flexDirection: isMobile ? "column" : "row",
                    alignItems: isMobile ? "stretch" : "center",
                    justifyContent: "space-between",
                    gap: isTabletOrSmaller ? 12 : 16,
                  }}
                >
                  <div style={{ display: "flex", alignItems: "flex-start", gap: 10, minWidth: 0 }}>
                    <Icon
                      iconName={vm.deviceAuditResult.attentionIssueCount > 0 ? "Warning" : "CompletedSolid"}
                      style={{ color: vm.deviceAuditResult.attentionIssueCount > 0 ? "#8a6d00" : "#107c41", fontSize: 18, marginTop: 1 }}
                    />
                    <div>
                      <div style={{ color: "#323130", fontSize: 14, fontWeight: 600 }}>
                        Đối soát thiết bị hoàn tất
                      </div>
                      <div style={{ color: "#605e5c", fontSize: 13, lineHeight: 1.5, marginTop: 2 }}>
                        {vm.deviceAuditResult.attentionIssueCount > 0
                          ? `Phát hiện ${vm.deviceAuditResult.attentionDeviceCount.toLocaleString("vi-VN")} thiết bị cần kiểm tra, gồm ${vm.deviceAuditResult.attentionIssueCount.toLocaleString("vi-VN")} sai lệch.`
                          : `Đã kiểm tra ${vm.deviceAuditResult.excelSerialCount.toLocaleString("vi-VN")} thiết bị, không phát hiện sai lệch.`}
                      </div>
                      {(vm.deviceAuditResult.newDeviceCount > 0 || vm.deviceAuditResult.sharePointOnlyDeviceCount > 0) && (
                        <div style={{ color: "#605e5c", fontSize: 12.5, lineHeight: 1.5, marginTop: 2 }}>
                          {vm.deviceAuditResult.newDeviceCount > 0
                            && `${vm.deviceAuditResult.newDeviceCount.toLocaleString("vi-VN")} thiết bị mới sẽ được tạo. `}
                          {vm.deviceAuditResult.sharePointOnlyDeviceCount > 0
                            && `${vm.deviceAuditResult.sharePointOnlyDeviceCount.toLocaleString("vi-VN")} thiết bị đã có trên SharePoint không xuất hiện trong file này.`}
                        </div>
                      )}
                      {vm.blockingDeviceIssueCount > 0 && (
                        <div role="alert" style={{ color: "#a4262c", fontSize: 13, fontWeight: 600, lineHeight: 1.5, marginTop: 4 }}>
                          Cần sửa {vm.blockingDeviceIssueCount.toLocaleString("vi-VN")} lỗi dữ liệu trong tập tin Excel trước khi nhập.
                        </div>
                      )}
                    </div>
                  </div>
                  <ActionButton
                    variant="full"
                    iconName="Download"
                    label="Tải báo cáo đối soát CSV"
                    onClick={downloadDeviceAuditReport}
                  />
                </section>
              )}

              {vm.previewErrors.length > 0 && (
                <IssueRowsTable
                  title="Các dòng có lỗi (sẽ bị bỏ qua khi nhập)"
                  icon="ErrorBadge"
                  tone="error"
                  rows={vm.previewErrors}
                  unit="dòng lỗi"
                />
              )}

              <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 20 }}>
                <ActionButton
                  variant="full"
                  iconName="CloudImportExport"
                  label={getImportButtonLabel()}
                  disabled={vm.isWorking || vm.isCheckingExisting || validRowCount === 0 || vm.blockingDeviceIssueCount > 0}
                  loading={vm.isWorking}
                  onClick={() => vm.startImport()}
                />
              </div>
            </section>
          )}

          {/* Progress */}
          {vm.isWorking && vm.progress > 0 && (
            <section className="tss-import-card" style={{ ...CARD_STYLE, padding: isMobile ? 16 : 20 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
                <Spinner size={SpinnerSize.small} />
                <p style={{ margin: 0, fontSize: 14, color: "#323130", fontWeight: 600 }}>{vm.statusMessage}</p>
              </div>
              <div style={{ width: "100%", backgroundColor: "#e1dfdd", height: 8, borderRadius: 4, overflow: "hidden" }}>
                <div
                  className="tss-progress-fill is-active"
                  style={{ width: `${vm.progress}%`, backgroundColor: "#0078d4", height: "100%", transition: "width 0.3s" }}
                />
              </div>
            </section>
          )}

          {/* Result */}
          {!vm.isWorking && vm.progress === 100 && !vm.error && vm.result && (
            <section className="tss-import-card" style={{ ...CARD_STYLE, padding: isMobile ? 16 : 20 }}>
              <InlineAlert
                type={vm.result.failedRows.length > 0 ? "warning" : "success"}
                message={`Đã nhập thành công ${vm.result.importedRows} dòng dữ liệu.${vm.result.skippedRows > 0 ? ` Bỏ qua ${vm.result.skippedRows} dòng đã có sẵn trên SharePoint.` : ""}${vm.result.failedRows.length > 0 ? ` ${vm.result.failedRows.length} dòng cần kiểm tra.` : ""}`}
              />

              {vm.result.failedRows.length > 0 && (
                <IssueRowsTable
                  title="Các dòng cần kiểm tra"
                  icon="ErrorBadge"
                  tone="error"
                  rows={vm.result.failedRows}
                  unit="dòng lỗi"
                />
              )}

              {conflictRows.length > 0 && (
                <IssueRowsTable
                  title="Các dữ liệu xung đột đã giữ nguyên"
                  icon="Warning"
                  tone="warning"
                  rows={conflictRows}
                  unit="xung đột"
                />
              )}
            </section>
          )}
        </>
      )}
    </PageLayout>
  </>
);
};

export default ProjectDataImportPage;
