import * as React from "react";
import { PROJECT_IMPORT_MAX_FILE_SIZE_MB } from "../constants";
import { Icon, Spinner, SpinnerSize, Pivot, PivotItem } from "@fluentui/react";
import { PageLayout } from "@core/ui/page/PageLayout";
import { PageState } from "@core/ui/page/PageState";
import { InlineAlert } from "@core/ui/InlineAlert";
import ActionButton from "@core/ui/buttons/ActionButton";
import DataTable, { Column } from "@core/ui/table/DataTable";
import { PaginationControls, usePagination } from "@core/ui/pagination";
import { useIsMobile } from "@core/hooks";
import { useProjectDataImportVM } from "../viewmodels/useProjectDataImportVM";
import { ProjectImportProgressModal } from "../components/ProjectImportProgressModal";
import { useMdmAccess, MDM_PERMISSION_ACTION_CODES } from "@features/supportCatalog";
import { formatSupportDataAccessMessage } from "@features/supportCore";
import { saveAs } from "file-saver";
import type { IProjectDataImportDependencies } from "../models/IProjectDataImportDependencies";
import { ProjectImportComparisonTable } from "../components/ProjectImportComparisonTable";
import { ProjectImportHistory } from "../components/ProjectImportHistory";
import { Modal } from "@core/ui/Modal";
import { ProjectDataTemplateService } from "../services/ProjectDataTemplateService";
import type { IProjectDataImportCurrentUser } from "../viewmodels/useProjectDataImportVM";
import { useRegisterMobileActions, type IMobileActionItem } from "@features/layout/dynamicActions";

export interface IProjectDataImportPageProps {
  dependencies: IProjectDataImportDependencies;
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
.tss-import-full-action { width: 100%; min-height: 44px; }
.tss-audit-export-btn {
  background-color: #ffffff !important;
  border: 1px solid #0078d4 !important;
  color: #0078d4 !important;
  font-weight: 600 !important;
  white-space: nowrap !important;
  flex-shrink: 0;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.05);
}
.tss-audit-export-btn:hover:not(.disabled):not(.loading) {
  background-color: #f3f9fd !important;
  border-color: #106ebe !important;
  color: #106ebe !important;
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
}
.tss-import-main-card {
  background: #ffffff;
  border: 1px solid #e1dfdd;
  border-radius: 12px;
  box-shadow: 0 1px 3px rgba(15, 23, 42, 0.06);
  padding: 20px;
  box-sizing: border-box;
  width: 100%;
}
@media (max-width: 768px) {
  .tss-import-main-card {
    padding: 14px;
    border-radius: 10px;
  }
}
@keyframes tssImportTabFade {
  from { opacity: 0; }
  to { opacity: 1; }
}
.tss-import-tab-content {
  animation: tssImportTabFade 150ms ease-out;
}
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
.tss-import-sticky-footer {
  position: sticky;
  bottom: 0;
  z-index: 50;
  background: rgba(255, 255, 255, 0.96);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  border-top: 1px solid #e2e8f0;
  box-shadow: 0 -4px 12px rgba(15, 23, 42, 0.08);
  padding: 14px 20px;
  display: flex;
  align-items: center;
  justifyContent: space-between;
  gap: 16px;
  margin-top: 20px;
  margin-left: -20px;
  margin-right: -20px;
  margin-bottom: -20px;
  border-bottom-left-radius: 8px;
  border-bottom-right-radius: 8px;
}
@media (max-width: 1024px) and (min-width: 769px) {
  .tss-import-sticky-footer {
    padding: 14px 18px;
    gap: 14px;
  }
}
@media (max-width: 768px) {
  .tss-import-sticky-footer {
    flex-direction: column;
    align-items: stretch;
    padding: 12px 16px;
    margin-left: -16px;
    margin-right: -16px;
    margin-bottom: -16px;
    gap: 12px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .tss-import-tab-content { animation: none !important; }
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
      gridTemplateColumns: isMobile ? "1fr" : "repeat(auto-fit, minmax(240px, 1fr))",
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
          minWidth: 0,
        }}
      >
        <span
          style={{
            fontSize: 13,
            fontWeight: 500,
            color: "#323130",
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
            minWidth: 0,
          }}
          title={m.label}
        >
          {m.label}
        </span>
        {m.matchedHeader ? (
          <span
            style={{
              fontSize: 12,
              color: "#107c41",
              fontWeight: 600,
              display: "flex",
              alignItems: "center",
              gap: 4,
              whiteSpace: "nowrap",
              flexShrink: 0,
            }}
          >
            <Icon iconName="CheckMark" style={{ fontSize: 11, fontWeight: "bold" }} />
            {m.matchedHeader}
          </span>
        ) : (
          <span
            style={{
              fontSize: 12,
              color: "#8a6d00",
              fontWeight: 600,
              display: "flex",
              alignItems: "center",
              gap: 4,
              whiteSpace: "nowrap",
              flexShrink: 0,
            }}
          >
            <Icon iconName="Warning" style={{ fontSize: 11 }} />
            Không tìm thấy
          </span>
        )}
      </div>
    ))}
  </div>
);

const ProjectDataImportPage: React.FC<IProjectDataImportPageProps> = ({ dependencies, currentUser }) => {
  const { isLoading: isAccessLoading, access } = useMdmAccess();
  const canImport = access.can(MDM_PERMISSION_ACTION_CODES.MDM_IMPORT_EXECUTE);
  const vm = useProjectDataImportVM({ dependencies, currentUser, enabled: !isAccessLoading && canImport });
  const isMobile = useIsMobile(768);
  const isTabletOrSmaller = useIsMobile(1024);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = React.useState(false);
  const [isMappingCollapsed, setIsMappingCollapsed] = React.useState(false);

  React.useEffect(() => {
    if (vm.columnMapping.length > 0) {
      const allMatched = vm.columnMapping.every((m) => !!m.matchedHeader);
      setIsMappingCollapsed(allMatched);
    }
  }, [vm.columnMapping]);
  const [isDownloadingTemplate, setIsDownloadingTemplate] = React.useState(false);

  const [activeTab, setActiveTab] = React.useState("import");
  const [confirmImport, setConfirmImport] = React.useState(false);
  React.useEffect(() => setConfirmImport(false), [vm.file]);

  const conflictRows: IIssueRow[] = React.useMemo(
    () =>
      (vm.result?.conflicts || []).map((c) => ({
        sourceRow: c.sourceRow,
        message: `${c.entity} · ${c.field} đang là "${c.existingValue}", file là "${c.importValue}".`,
      })),
    [vm.result],
  );

  const validRowCount = vm.records.length - vm.previewErrors.length;
  const newRowCount = vm.existingRowCount !== null ? Math.max(0, vm.records.length - vm.existingRowCount) : null;
  const hasAuditWarning = (vm.deviceAuditResult?.attentionIssueCount || 0) > 0 || vm.blockingComparisonIssueCount > 0;
  // deviceAuditResult.newDeviceCount is computed over the WHOLE file, including rows whose project
  // is held (tạm giữ). A held project's rows never reach importData, so counting them here would
  // promise devices that this import run cannot actually create — narrow to rows that are eligible.
  const eligibleNewDeviceCount = React.useMemo(() => {
    if (!vm.deviceAuditResult || !vm.importPlan) return 0;
    const eligibleSourceRows = new Set(vm.importPlan.eligibleRecords.map(record => record.sourceRow));
    return vm.deviceAuditResult.issues.filter(issue =>
      issue.code === "SHAREPOINT_DEVICE_MISSING" && issue.sourceRows.some(row => eligibleSourceRows.has(row)),
    ).length;
  }, [vm.deviceAuditResult, vm.importPlan]);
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
    if (vm.importPlan) {
      const count = vm.importPlan.eligibleRecords.length;
      if (count === 0) return "Chưa có nhóm dữ liệu đủ điều kiện nhập";
      const suffix = eligibleNewDeviceCount > 0 ? ` (${eligibleNewDeviceCount.toLocaleString("vi-VN")} thiết bị mới)` : "";
      return `Nhập ${count.toLocaleString("vi-VN")} dòng đủ điều kiện${suffix}`;
    }
    if (vm.blockingDeviceIssueCount > 0 && vm.reviewRowCount > 0) {
      return `Chưa thể nhập (${vm.reviewRowCount.toLocaleString("vi-VN")} dòng cần xử lý)`;
    }
    return `Xác nhận nhập (${validRowCount.toLocaleString("vi-VN")} dòng)`;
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

  const mobileActions = React.useMemo<readonly IMobileActionItem[]>(() => {
    if (isAccessLoading || !canImport) return [];

    if (activeTab === "history") {
      return [
        {
          id: "project-import:new-import",
          label: "Nhập dữ liệu mới",
          iconName: "CloudUpload",
          intent: "primary",
          onInvoke: () => {
            setActiveTab("import");
            fileInputRef.current?.click();
          },
          ariaLabel: "Nhập dữ liệu mới",
        },
        {
          id: "project-import:history-download-template",
          label: "Tải file mẫu",
          iconName: "ExcelDocument",
          intent: "neutral",
          disabled: isDownloadingTemplate,
          loading: isDownloadingTemplate,
          onInvoke: downloadTemplate,
          ariaLabel: "Tải file mẫu Excel",
        },
      ];
    }

    const actions: IMobileActionItem[] = [];

    if (vm.file && vm.canStartImport) {
      actions.push({
        id: "project-import:confirm",
        label: `Xác nhận nhập (${(vm.importPlan?.eligibleRecords.length || 0).toLocaleString("vi-VN")} dòng)`,
        iconName: "CloudImportExport",
        intent: "primary",
        disabled: vm.isWorking,
        loading: vm.isWorking,
        onInvoke: () => setConfirmImport(true),
        ariaLabel: "Xác nhận nhập dữ liệu",
      });
    }

    actions.push({
      id: "project-import:select-file",
      label: vm.file ? "Chọn file khác" : "Chọn tập tin",
      iconName: vm.file ? "Refresh" : "OpenFile",
      intent: vm.file && vm.canStartImport ? "neutral" : "primary",
      disabled: vm.isWorking,
      onInvoke: () => fileInputRef.current?.click(),
      ariaLabel: vm.file ? "Chọn file khác" : "Chọn tập tin từ máy tính",
    });

    actions.push({
      id: "project-import:download-template",
      label: "Tải file mẫu",
      iconName: "ExcelDocument",
      intent: "neutral",
      disabled: isDownloadingTemplate || vm.isWorking,
      loading: isDownloadingTemplate,
      onInvoke: downloadTemplate,
      ariaLabel: "Tải file mẫu Excel",
    });

    if (vm.importPlan && vm.importPlan.heldRows.length > 0) {
      actions.push({
        id: "project-import:export-held",
        label: "Tải nhóm tạm giữ",
        iconName: "Download",
        intent: "neutral",
        disabled: vm.isWorking || vm.isExportingHeld,
        loading: vm.isExportingHeld,
        onInvoke: vm.exportHeldRows,
        ariaLabel: "Tải các nhóm tạm giữ để sửa",
      });
    }

    return actions;
  }, [
    activeTab,
    canImport,
    downloadTemplate,
    isAccessLoading,
    isDownloadingTemplate,
    vm.canStartImport,
    vm.exportHeldRows,
    vm.file,
    vm.importPlan,
    vm.isExportingHeld,
    vm.isWorking,
  ]);

  useRegisterMobileActions("project-data-import", mobileActions);

  return (
    <>
      <style>{PAGE_ANIMATION_STYLE}</style>
      <PageLayout
        title="Nhập dữ liệu"
        description="Tải lên tập tin Excel hoặc CSV để đồng bộ Khách hàng, Vendor, PO, Thiết bị và Dự án."
        actions={
          !isAccessLoading && canImport && !isMobile ? (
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
          <PageState kind="error" message={formatSupportDataAccessMessage("Nhập dữ liệu")} />
        ) : (
          <>
            <div className="tss-import-main-card">
              <Pivot styles={{ root: { borderBottom: "1px solid #e2e8f0" } }} selectedKey={activeTab} onLinkClick={item => { if (!vm.isWorking && item?.props.itemKey) setActiveTab(item.props.itemKey); }}>
              <PivotItem headerText="Nhập dữ liệu" itemKey="import" headerButtonProps={{ disabled: vm.isWorking }}>
                <div className="tss-import-tab-content" style={{ display: "flex", flexDirection: "column", gap: 16, paddingTop: 16 }}>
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
              e.target.value = "";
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
              <div style={{ fontSize: 13, color: "#605e5c", marginBottom: 14 }}>Hỗ trợ định dạng .xlsx, .csv (tối đa {PROJECT_IMPORT_MAX_FILE_SIZE_MB} MB)</div>
              <ActionButton variant="full" iconName="OpenFile" label="Chọn tập tin từ máy tính" onClick={() => fileInputRef.current?.click()} />
            </div>
          )}

          {vm.error && <div>
            <InlineAlert type="error" message={vm.error} />
            {vm.file && <ActionButton variant="ghost" iconName="Refresh" label="Đối soát lại tập tin" disabled={vm.isWorking}
              onClick={() => vm.file ? vm.handleFileChange(vm.file) : undefined} />}
          </div>}

          {vm.importPlan && <section aria-label="Phạm vi nhập dữ liệu" style={{ ...CARD_STYLE, padding: isMobile ? 16 : 20 }}>
            <InlineAlert type="info" message={`Đủ điều kiện: ${vm.importPlan.eligibleRecords.length.toLocaleString("vi-VN")} dòng thuộc ${vm.importPlan.eligibleProjectCount.toLocaleString("vi-VN")} dự án. Tạm giữ: ${vm.importPlan.heldRows.length.toLocaleString("vi-VN")} dòng thuộc ${vm.importPlan.heldProjectCount.toLocaleString("vi-VN")} dự án.`} />
            <p style={{ color: "#605e5c", lineHeight: 1.5 }}>Phạm vi được xét trên toàn bộ tập tin. Dự án có lỗi được tạm giữ cả nhóm; bộ lọc và trang đang xem không thay đổi số dòng sẽ nhập.</p>
            {vm.deviceAuditResult && <p style={{ color: "#605e5c", lineHeight: 1.5 }}>
              "Đủ điều kiện" là số dòng sẽ được đối soát lại, không phải số dòng mới: trong đó chỉ {eligibleNewDeviceCount.toLocaleString("vi-VN")} thiết bị đang mới sẽ được tạo; phần còn lại đã có trên hệ thống và chỉ được đối soát, bổ sung ô trống nếu thiếu.
            </p>}
            {vm.importPlan.heldRows.length > 0 && <ActionButton
              variant="full" iconName="Download" label="Tải các nhóm tạm giữ để sửa"
              className={isMobile ? "tss-import-full-action" : undefined}
              disabled={vm.isWorking || vm.isExportingHeld} loading={vm.isExportingHeld}
              onClick={vm.exportHeldRows} />}
            {vm.exportError && <InlineAlert type="error" message={`${vm.exportError} Bạn có thể bấm tải lại các nhóm tạm giữ.`} />}
          </section>}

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
              {/* Summary Stats Header with Metric Badges (2-tier layout) */}
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 10,
                  marginBottom: 18,
                  padding: isMobile ? "10px 14px" : "12px 16px",
                  backgroundColor: "#eff6fc",
                  border: "1px solid #c7e0f4",
                  borderRadius: 8,
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
                  <Icon iconName="Info" style={{ color: "#0078d4", fontSize: 16 }} />
                  <span style={{ fontSize: 14, fontWeight: 600, color: "#0078d4", whiteSpace: "nowrap" }}>Xem trước dữ liệu</span>
                </div>

                {/* Metric Badges */}
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", width: "100%" }}>
                  <div
                    style={{
                      fontSize: 12.5,
                      padding: "4px 10px",
                      borderRadius: 14,
                      backgroundColor: "#ffffff",
                      border: "1px solid #d2d0ce",
                      color: "#323130",
                      whiteSpace: "nowrap",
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
                      whiteSpace: "nowrap",
                    }}
                  >
                    {`Đạt kiểm tra cơ bản: ${validRowCount.toLocaleString("vi-VN")}`}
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
                      whiteSpace: "nowrap",
                    }}
                  >
                    {`Lỗi kiểm tra cơ bản: ${vm.previewErrors.length.toLocaleString("vi-VN")}`}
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
                      whiteSpace: "nowrap",
                    }}
                  >
                    {`Dòng có thiết bị trên SharePoint: ${vm.isCheckingExisting ? "đang kiểm tra..." : (vm.existingRowCount ?? 0).toLocaleString("vi-VN")}`}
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
                        whiteSpace: "nowrap",
                      }}
                    >
                      Dòng chưa có thiết bị trên SharePoint: {newRowCount.toLocaleString("vi-VN")}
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
                      color: matchedColumnCount === vm.columnMapping.length ? "#107c41" : "#8a6d00",
                      backgroundColor: matchedColumnCount === vm.columnMapping.length ? "#e7f4ea" : "#fff4ce",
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

              {vm.deviceAuditResult && (
                <section
                  aria-label="Kết quả đối soát thiết bị"
                  data-audit-layout={auditLayout}
                  style={{
                    marginTop: 16,
                    padding: isMobile ? 12 : 16,
                    borderRadius: 8,
                    border: `1px solid ${hasAuditWarning ? "#f7d070" : "#9fd7aa"}`,
                    backgroundColor: hasAuditWarning ? "#fff9e6" : "#f0f9f2",
                    display: "flex",
                    flexDirection: isTabletOrSmaller ? "column" : "row",
                    alignItems: isTabletOrSmaller ? "stretch" : "flex-start",
                    justifyContent: "space-between",
                    gap: isTabletOrSmaller ? 12 : 16,
                  }}
                >
                  <div style={{ display: "flex", alignItems: "flex-start", gap: 10, minWidth: 0 }}>
                    <Icon
                      iconName={hasAuditWarning ? "Warning" : "CompletedSolid"}
                      style={{ color: hasAuditWarning ? "#8a6d00" : "#107c41", fontSize: 18, marginTop: 1 }}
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
                            && `${vm.deviceAuditResult.newDeviceCount.toLocaleString("vi-VN")} thiết bị chưa có trên SharePoint; dự kiến tạo sau khi xử lý lỗi và xác nhận nhập. `}
                          {vm.deviceAuditResult.sharePointOnlyDeviceCount > 0
                            && `${vm.deviceAuditResult.sharePointOnlyDeviceCount.toLocaleString("vi-VN")} thiết bị đã có trên SharePoint không xuất hiện trong file này.`}
                        </div>
                      )}
                      {(vm.blockingDeviceIssueCount > 0 || vm.blockingComparisonIssueCount > 0) && (
                        <div
                          role="alert"
                          style={{
                            color: "#a4262c",
                            fontSize: 13,
                            fontWeight: 600,
                            lineHeight: 1.5,
                            marginTop: 6,
                            padding: "6px 10px",
                            backgroundColor: "rgba(164, 38, 44, 0.06)",
                            borderRadius: 4,
                            borderLeft: "3px solid #a4262c",
                          }}
                        >
                          Có {vm.reviewRowCount.toLocaleString("vi-VN")} dòng cần xử lý; các dự án liên quan được tạm giữ. Những nhóm đủ điều kiện vẫn có thể nhập. Mở “Xem chi tiết” để biết nguyên nhân.
                        </div>
                      )}
                    </div>
                  </div>
                  <ActionButton
                    variant="ghost"
                    iconName="Download"
                    label={vm.isExportingAudit ? "Đang tạo báo cáo..." : "Tải báo cáo đối soát Excel"}
                    onClick={vm.exportDeviceAudit}
                    disabled={!vm.canExportAudit}
                    loading={vm.isExportingAudit}
                    className={isTabletOrSmaller ? "tss-import-full-action tss-audit-export-btn" : "tss-audit-export-btn"}
                  />
                </section>
              )}
              {vm.auditExportError && <InlineAlert type="error" message={vm.auditExportError} />}

              {vm.previewErrors.length > 0 && (
                <IssueRowsTable
                  title="Các dòng có lỗi (tạm giữ cả dự án liên quan)"
                  icon="ErrorBadge"
                  tone="error"
                  rows={vm.previewErrors}
                  unit="dòng lỗi"
                />
              )}

              {vm.isReady && <ProjectImportComparisonTable rows={vm.comparisonRows} heldRows={vm.importPlan?.heldRows} />}

              <div
                className="tss-import-sticky-footer"
                role="region"
                aria-label="Thao tác nhập dữ liệu"
              >
                <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                  {vm.importPlan ? (
                    <>
                      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                        <Icon iconName="Completed" style={{ color: "#107c41", fontSize: 16 }} />
                        <span style={{ fontSize: 13, color: "#323130" }}>
                          Đủ điều kiện:{" "}
                          <strong style={{ color: "#107c41" }}>
                            {vm.importPlan.eligibleRecords.length.toLocaleString("vi-VN")} dòng
                          </strong>
                          {eligibleNewDeviceCount > 0 && (
                            <span style={{ color: "#605e5c", fontSize: 12 }}>
                              {" "}({eligibleNewDeviceCount.toLocaleString("vi-VN")} thiết bị mới)
                            </span>
                          )}
                        </span>
                      </div>
                      {vm.importPlan.heldRows.length > 0 && (
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 4,
                            fontSize: 12,
                            color: "#8a6d00",
                            backgroundColor: "#fff4ce",
                            padding: "2px 8px",
                            borderRadius: 10,
                            fontWeight: 600,
                          }}
                        >
                          <Icon iconName="Warning" style={{ fontSize: 11 }} />
                          Tạm giữ: {vm.importPlan.heldRows.length.toLocaleString("vi-VN")} dòng
                        </div>
                      )}
                    </>
                  ) : (
                    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                      <Icon iconName="Info" style={{ color: "#0078d4", fontSize: 14 }} />
                      <span style={{ fontSize: 13, color: "#605e5c" }}>
                        Tổng hợp lệ: <strong>{validRowCount.toLocaleString("vi-VN")} dòng</strong>
                      </span>
                    </div>
                  )}
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: 8, justifyContent: isMobile ? "stretch" : "flex-end" }}>
                  <ActionButton
                    variant="full"
                    iconName="CloudImportExport"
                    label={getImportButtonLabel()}
                    disabled={
                      !vm.canStartImport ||
                      vm.isCheckingExisting ||
                      (vm.importPlan
                        ? vm.importPlan.eligibleRecords.length === 0
                        : (validRowCount === 0 || vm.blockingDeviceIssueCount > 0))
                    }
                    className={isMobile ? "tss-import-full-action" : undefined}
                    loading={vm.isWorking}
                    onClick={() => setConfirmImport(true)}
                  />
                </div>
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
                message={`Đã xử lý thành công ${vm.result.importedRows + vm.result.skippedRows} dòng: ${vm.result.importedRows} dòng tạo thiết bị mới, ${vm.result.skippedRows} dòng sử dụng thiết bị đã có trên SharePoint. Các dòng dùng thiết bị đã có vẫn được xử lý liên kết dự án và bổ sung ô trống theo quy tắc.${vm.result.failedRows.length > 0 ? ` ${vm.result.failedRows.length} dòng xử lý không thành công; xem chi tiết bên dưới.` : ""}`}
              />

              {!!vm.importPlan?.heldRows.length && <InlineAlert type="warning" message={`${vm.importPlan.heldRows.length.toLocaleString("vi-VN")} dòng được tạm giữ để sửa, chưa được gửi nhập trong lần này. Phần tạm giữ được tính riêng với các dòng thất bại khi ghi dữ liệu.`} />}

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
          {vm.historyWarning && <InlineAlert type="warning" message={vm.historyWarning} />}
          {vm.result && vm.file && !vm.isWorking && <ActionButton variant="ghost" iconName="Refresh" label="Đối soát lại trước khi nhập lần nữa"
            onClick={() => vm.file ? vm.handleFileChange(vm.file) : undefined} />}
                </div>
              </PivotItem>
              <PivotItem headerText="Lịch sử nhập" itemKey="history" headerButtonProps={{ disabled: vm.isWorking }}>
                {activeTab === "history" && <div className="tss-import-tab-content" style={{ display: "flex", flexDirection: "column", gap: 16, paddingTop: 16 }}><ProjectImportHistory service={dependencies.historyService} /></div>}
              </PivotItem>
            </Pivot>
          </div>
            <Modal isOpen={confirmImport} onClose={() => setConfirmImport(false)} title="Xác nhận nhập dữ liệu" size="small"
              footer={<div style={{ display: "flex", flexDirection: isMobile ? "column" : "row", gap: 12 }}>
                <ActionButton variant="ghost" iconName="Cancel" label="Quay lại kiểm tra" onClick={() => setConfirmImport(false)} />
                <ActionButton variant="full" iconName="CloudImportExport" label="Đồng ý nhập dữ liệu" disabled={!vm.canStartImport}
                  onClick={() => { setConfirmImport(false); return vm.startImport(); }} />
              </div>}>
              <p>Nhập {(vm.importPlan?.eligibleRecords.length || 0).toLocaleString("vi-VN")} dòng đủ điều kiện thuộc {(vm.importPlan?.eligibleProjectCount || 0).toLocaleString("vi-VN")} dự án từ tập tin <strong>{vm.file?.name}</strong>?</p>
              {!!vm.importPlan?.heldRows.length && <p>Tạm giữ {vm.importPlan.heldRows.length.toLocaleString("vi-VN")} dòng thuộc {vm.importPlan.heldProjectCount.toLocaleString("vi-VN")} dự án để xử lý sau. Phần này chưa được gửi nhập.</p>}
              <p>Trong số dòng đủ điều kiện, chỉ {eligibleNewDeviceCount.toLocaleString("vi-VN")} thiết bị đang mới sẽ được tạo; phần còn lại được đối soát, bổ sung ô trống và liên kết dự án. Có PO: ngày hỗ trợ không trống trong Excel cập nhật đúng liên kết PO–thiết bị. Không có PO: lưu từng khoảng hỗ trợ lịch sử riêng, nhập lại cùng khoảng không tạo trùng. Không ghi đè ngày hỗ trợ toàn cục của thiết bị.</p>
            </Modal>
        </>
      )}
    </PageLayout>
  </>
);
};

export default ProjectDataImportPage;
