import * as React from "react";
import { Icon, Spinner, SpinnerSize } from "@fluentui/react";

import { useIsMobile } from "@core/hooks";
import ActionButton from "@core/ui/buttons/ActionButton";
import { InlineAlert } from "@core/ui/InlineAlert";
import { Modal } from "@core/ui/Modal";
import { toSupportDataAccessMessage } from "@features/supportCore";
import type {
  CustomerImportPreviewStatus,
  ICustomerImportPreview,
  ICustomerImportPreviewRow,
  ICustomerImportResult,
  ICustomerImportService,
} from "../models/ICustomerImport";

export interface ICustomerImportModalProps {
  readonly isOpen: boolean;
  readonly service: ICustomerImportService;
  readonly onClose: () => void;
  readonly onImported: () => void | Promise<void>;
}

const STATUS_LABELS: Record<CustomerImportPreviewStatus, string> = {
  create: "Tạo mới",
  update: "Cập nhật",
  unchanged: "Không thay đổi",
  error: "Lỗi",
};

const RESULT_LABELS: Record<ICustomerImportResult["rows"][number]["status"], string> = {
  created: "Đã tạo",
  updated: "Đã cập nhật",
  unchanged: "Không thay đổi",
  skipped: "Bỏ qua",
  failed: "Thất bại",
};

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const CUSTOMER_IMPORT_CSS = `
.tss-customer-import { display:flex; flex-direction:column; gap:16px; min-width:min(860px, calc(100vw - 72px)); }
.tss-customer-import__actions { display:flex; gap:8px; flex-wrap:wrap; align-items:center; }

/* Stepper */
.tss-customer-import__stepper { display:flex; align-items:center; justify-content:space-between; padding:10px 16px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; }
.tss-customer-import__step { display:flex; align-items:center; gap:8px; font-size:13px; color:#64748b; font-weight:500; }
.tss-customer-import__step--active { color:#0078d4; font-weight:600; }
.tss-customer-import__step--completed { color:#107c41; font-weight:600; }
.tss-customer-import__step-num { display:inline-flex; align-items:center; justify-content:center; width:22px; height:22px; border-radius:50%; background:#e2e8f0; color:#475569; font-size:11px; font-weight:700; }
.tss-customer-import__step--active .tss-customer-import__step-num { background:#0078d4; color:#ffffff; }
.tss-customer-import__step--completed .tss-customer-import__step-num { background:#107c41; color:#ffffff; }
.tss-customer-import__step-divider { flex:1; height:2px; background:#e2e8f0; margin:0 12px; }
.tss-customer-import__step-divider--completed { background:#107c41; }

/* Dropzone */
.tss-customer-import__dropzone { border:2px dashed #0078d4; background:#f9fbfe; border-radius:8px; padding:24px 16px; text-align:center; cursor:pointer; transition:all 0.2s ease-in-out; display:flex; flex-direction:column; align-items:center; justify-content:center; }
.tss-customer-import__dropzone:hover { background:#f0f7ff; border-color:#005a9e; }
.tss-customer-import__dropzone--dragging { background:#deecf9; border-color:#004578; }
.tss-customer-import__dropzone-icon { font-size:32px; color:#0078d4; margin-bottom:8px; }
.tss-customer-import__dropzone-title { font-size:14px; font-weight:600; color:#201f1e; margin-bottom:4px; }
.tss-customer-import__dropzone-hint { font-size:12px; color:#605e5c; }

/* Selected file card */
.tss-customer-import__file-card { display:flex; align-items:center; justify-content:space-between; border:1px solid #c7e0f4; background:#f3f9fe; border-radius:6px; padding:10px 14px; gap:12px; }
.tss-customer-import__file-info { display:flex; align-items:center; gap:10px; overflow:hidden; }
.tss-customer-import__file-icon { font-size:24px; color:#107c41; }
.tss-customer-import__file-name { font-weight:600; color:#201f1e; font-size:13px; white-space:nowrap; text-overflow:ellipsis; overflow:hidden; }
.tss-customer-import__file-size { font-size:12px; color:#605e5c; }

/* Column guide card */
.tss-customer-import__columns-card { border:1px solid #edebe9; border-radius:6px; padding:12px 14px; background:#faf9f8; }
.tss-customer-import__columns-title { font-weight:600; font-size:12px; color:#323130; margin-bottom:8px; display:flex; align-items:center; gap:6px; }
.tss-customer-import__columns-list { display:flex; flex-wrap:wrap; gap:6px; }
.tss-customer-import__col-tag { display:inline-flex; align-items:center; gap:6px; padding:4px 8px; background:#ffffff; border:1px solid #d2d0ce; border-radius:4px; font-size:12px; color:#323130; }
.tss-customer-import__col-tag--key { border-color:#0078d4; background:#f0f7ff; color:#004578; font-weight:600; }
.tss-customer-import__col-badge { font-size:10px; padding:1px 5px; border-radius:3px; font-weight:600; }
.tss-customer-import__col-badge--key { background:#0078d4; color:#ffffff; }
.tss-customer-import__col-badge--req { background:#dff6dd; color:#107c41; }
.tss-customer-import__col-badge--opt { background:#edebe9; color:#605e5c; }

/* Template download footer */
.tss-customer-import__template-section { display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px; padding-top:4px; border-top:1px dashed #e1dfdd; }
.tss-customer-import__template-hint { font-size:12px; color:#605e5c; display:flex; align-items:center; gap:6px; }

/* Notes list */
.tss-customer-import__notes { margin:0; padding-left:18px; line-height:20px; font-size:12px; }

/* Summary & Table */
.tss-customer-import__summary { display:grid; grid-template-columns:repeat(4,minmax(120px,1fr)); gap:8px; }
.tss-customer-import__metric { border:1px solid #edebe9; border-radius:6px; padding:10px 12px; background:#faf9f8; }
.tss-customer-import__metric strong { display:block; color:#201f1e; font-size:18px; }
.tss-customer-import__metric span { color:#605e5c; font-size:12px; }
.tss-customer-import__table-wrap { overflow:auto; max-height:52vh; border:1px solid #edebe9; border-radius:6px; }
.tss-customer-import__table { width:100%; border-collapse:collapse; min-width:780px; }
.tss-customer-import__table th { position:sticky; top:0; z-index:1; background:#f3f2f1; text-align:left; font-size:12px; color:#323130; padding:9px; border-bottom:1px solid #d2d0ce; }
.tss-customer-import__table td { vertical-align:top; padding:9px; border-bottom:1px solid #edebe9; font-size:13px; color:#323130; }
.tss-customer-import__status { display:inline-flex; align-items:center; gap:5px; font-weight:600; white-space:nowrap; }
.tss-customer-import__status--create { color:#107c41; }
.tss-customer-import__status--update { color:#005a9e; }
.tss-customer-import__status--unchanged { color:#605e5c; }
.tss-customer-import__status--error { color:#a80000; }
.tss-customer-import__change { margin-bottom:5px; line-height:18px; }
.tss-customer-import__change-old { color:#605e5c; text-decoration:line-through; }
.tss-customer-import__change-new { color:#107c41; font-weight:600; }
.tss-customer-import__errors { margin:0; padding-left:18px; color:#a80000; }
.tss-customer-import__progress { display:flex; align-items:center; gap:10px; color:#323130; }

@media (max-width:1024px) and (min-width:769px) {
  .tss-customer-import { min-width:min(720px, calc(100vw - 48px)); }
  .tss-customer-import__summary { grid-template-columns:repeat(2,minmax(140px,1fr)); }
}
@media (max-width:768px) {
  .tss-customer-import { min-width:0; width:100%; gap:12px; }
  .tss-customer-import__stepper { padding:8px 10px; }
  .tss-customer-import__step-text { display:none; }
  .tss-customer-import__step--active .tss-customer-import__step-text { display:inline; }
  .tss-customer-import__summary { grid-template-columns:repeat(2,minmax(0,1fr)); }
  .tss-customer-import__actions > button { flex:1 1 100%; width:100%; }
  .tss-customer-import__template-section { flex-direction:column; align-items:stretch; }
  .tss-customer-import__template-section .tss-customer-import__actions > button { flex:1 1 100%; width:100%; }
  .tss-customer-import__table-wrap { max-height:55vh; border:0; overflow:auto; }
  .tss-customer-import__table { display:block; min-width:0; }
  .tss-customer-import__table thead { display:none; }
  .tss-customer-import__table tbody, .tss-customer-import__table tr, .tss-customer-import__table td { display:block; width:100%; box-sizing:border-box; }
  .tss-customer-import__table tr { border:1px solid #edebe9; border-radius:6px; margin-bottom:10px; overflow:hidden; }
  .tss-customer-import__table td { border-bottom:1px solid #edebe9; padding:8px 10px 8px 116px; min-height:36px; position:relative; }
  .tss-customer-import__table td:last-child { border-bottom:0; }
  .tss-customer-import__table td::before { content:attr(data-label); position:absolute; left:10px; top:8px; width:98px; color:#605e5c; font-size:12px; font-weight:600; }
}
`;

export const CustomerImportModal: React.FC<ICustomerImportModalProps> = ({
  isOpen,
  service,
  onClose,
  onImported,
}) => {
  const isMobile = useIsMobile(768);
  const isTablet = useIsMobile(1024) && !isMobile;
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const [file, setFile] = React.useState<File>();
  const [isDragging, setIsDragging] = React.useState(false);
  const [preview, setPreview] = React.useState<ICustomerImportPreview>();
  const [result, setResult] = React.useState<ICustomerImportResult>();
  const [error, setError] = React.useState<string>();
  const [isPreparing, setIsPreparing] = React.useState(false);
  const [isRunning, setIsRunning] = React.useState(false);
  const [progress, setProgress] = React.useState({ completed: 0, total: 0 });
  const [isConfirming, setIsConfirming] = React.useState(false);

  const reset = React.useCallback(() => {
    setFile(undefined);
    setIsDragging(false);
    setPreview(undefined);
    setResult(undefined);
    setError(undefined);
    setIsPreparing(false);
    setIsRunning(false);
    setProgress({ completed: 0, total: 0 });
    setIsConfirming(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }, []);

  React.useEffect(() => {
    if (!isOpen) reset();
  }, [isOpen, reset]);

  const close = React.useCallback(() => {
    if (!isPreparing && !isRunning) onClose();
  }, [isPreparing, isRunning, onClose]);

  const selectFile = React.useCallback(() => fileInputRef.current?.click(), []);

  const processFile = React.useCallback(async (selected: File) => {
    setFile(selected);
    setPreview(undefined);
    setResult(undefined);
    setError(undefined);
    setIsPreparing(true);
    try {
      setPreview(await service.preview(selected));
    } catch (caught) {
      setError(toSupportDataAccessMessage(caught, "Không thể đọc dữ liệu Khách hàng.", "Khách hàng"));
    } finally {
      setIsPreparing(false);
    }
  }, [service]);

  const handleFileInputChange = React.useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
    const selected = event.target.files?.[0];
    if (selected) void processFile(selected);
  }, [processFile]);

  const handleDragOver = React.useCallback((event: React.DragEvent) => {
    event.preventDefault();
    event.stopPropagation();
    setIsDragging(true);
  }, []);

  const handleDragLeave = React.useCallback((event: React.DragEvent) => {
    event.preventDefault();
    event.stopPropagation();
    setIsDragging(false);
  }, []);

  const handleDrop = React.useCallback((event: React.DragEvent) => {
    event.preventDefault();
    event.stopPropagation();
    setIsDragging(false);
    const droppedFile = event.dataTransfer.files?.[0];
    if (droppedFile) void processFile(droppedFile);
  }, [processFile]);

  const execute = React.useCallback(async () => {
    if (!preview) return;
    setIsConfirming(false);
    setIsRunning(true);
    setError(undefined);
    setProgress({ completed: 0, total: preview.rows.length });
    try {
      const nextResult = await service.execute(preview, (completed, total) => setProgress({ completed, total }));
      setResult(nextResult);
      if (nextResult.successCount > 0) await onImported();
    } catch (caught) {
      setError(toSupportDataAccessMessage(caught, "Không thể nhập dữ liệu Khách hàng.", "Khách hàng"));
    } finally {
      setIsRunning(false);
    }
  }, [onImported, preview, service]);

  const downloadText = React.useCallback((content: string, name: string) => {
    const url = URL.createObjectURL(new Blob([content], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = name;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }, []);

  const downloadBlob = React.useCallback((blob: Blob, name: string) => {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = name;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }, []);

  const handleDownloadXlsx = React.useCallback(async () => {
    if (service.buildTemplateXlsx) {
      try {
        const buffer = await service.buildTemplateXlsx();
        downloadBlob(
          new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
          "mau-import-khach-hang.xlsx",
        );
        return;
      } catch {
        // Fallback to CSV if xlsx generation fails
      }
    }
    downloadText(service.buildTemplateCsv(), "mau-import-khach-hang.csv");
  }, [downloadBlob, downloadText, service]);

  const actionableCount = (preview?.createCount || 0) + (preview?.updateCount || 0);
  const layout = isMobile ? "mobile" : isTablet ? "tablet" : "desktop";
  const currentStep = result ? 3 : preview ? 2 : 1;

  return (
    <>
      <Modal
        isOpen={isOpen}
        onClose={close}
        closeOnOverlayClick={!isPreparing && !isRunning}
        closeOnEscape={!isPreparing && !isRunning}
        showCloseButton={!isPreparing && !isRunning}
        title="Import khách hàng"
        headerIcon="ExcelDocument"
        size="xlarge"
        footer={
          <div className="tss-customer-import__actions">
            {result ? (
              <>
                <ActionButton variant="ghost" iconName="Download" label="Tải kết quả CSV" onClick={() => downloadText(service.buildResultCsv(result), "ket-qua-import-khach-hang.csv")} />
                <ActionButton variant="full" iconName="Cancel" label="Đóng" onClick={close} />
              </>
            ) : preview ? (
              isConfirming ? (
                <>
                  <ActionButton variant="ghost" iconName="Back" label="Quay lại" onClick={() => setIsConfirming(false)} />
                  <ActionButton variant="full" iconName="CheckMark" label="Thực hiện import" onClick={execute} />
                </>
              ) : (
                <>
                  <ActionButton variant="ghost" iconName="OpenFile" label="Chọn tập tin khác" onClick={selectFile} disabled={isRunning} />
                  <ActionButton variant="full" iconName="Upload" label={`Xác nhận import (${actionableCount})`} onClick={() => setIsConfirming(true)} disabled={actionableCount === 0 || isRunning} loading={isRunning} />
                </>
              )
            ) : (
              <ActionButton variant="ghost" iconName="Cancel" label="Đóng" onClick={close} disabled={isPreparing} />
            )}
          </div>
        }
      >
        <style>{CUSTOMER_IMPORT_CSS}</style>
        <section className="tss-customer-import" data-testid="customer-import-layout" data-layout={layout}>
          <input ref={fileInputRef} type="file" accept=".xlsx,.csv" onChange={handleFileInputChange} style={{ display: "none" }} aria-label="Chọn tập tin khách hàng" />

          {/* Stepper */}
          <div className="tss-customer-import__stepper" aria-label="Các bước import">
            <div className={`tss-customer-import__step ${currentStep === 1 ? "tss-customer-import__step--active" : "tss-customer-import__step--completed"}`}>
              <span className="tss-customer-import__step-num">{currentStep > 1 ? "✓" : "1"}</span>
              <span className="tss-customer-import__step-text">Chọn tập tin</span>
            </div>
            <div className={`tss-customer-import__step-divider ${currentStep > 1 ? "tss-customer-import__step-divider--completed" : ""}`} />
            <div className={`tss-customer-import__step ${currentStep === 2 ? "tss-customer-import__step--active" : currentStep > 2 ? "tss-customer-import__step--completed" : ""}`}>
              <span className="tss-customer-import__step-num">{currentStep > 2 ? "✓" : "2"}</span>
              <span className="tss-customer-import__step-text">Kiểm tra & Đối chiếu</span>
            </div>
            <div className={`tss-customer-import__step-divider ${currentStep === 3 ? "tss-customer-import__step-divider--completed" : ""}`} />
            <div className={`tss-customer-import__step ${currentStep === 3 ? "tss-customer-import__step--active" : ""}`}>
              <span className="tss-customer-import__step-num">3</span>
              <span className="tss-customer-import__step-text">Hoàn tất</span>
            </div>
          </div>

          {/* Step 1: File selection & guidelines */}
          {!preview && !result && (
            <>
              {/* Drag & Drop zone */}
              <div
                className={`tss-customer-import__dropzone ${isDragging ? "tss-customer-import__dropzone--dragging" : ""}`}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                onClick={selectFile}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") selectFile(); }}
                aria-label="Vùng kéo thả tập tin Excel hoặc CSV"
              >
                <Icon iconName="CloudUpload" className="tss-customer-import__dropzone-icon" />
                <div className="tss-customer-import__dropzone-title">
                  Kéo & thả tập tin Excel hoặc CSV vào đây, hoặc click để duyệt tệp
                </div>
                <div className="tss-customer-import__dropzone-hint">
                  Hỗ trợ định dạng .xlsx, .csv • Dung lượng tối đa: 10 MB
                </div>
              </div>

              {/* Selected file preview if preparing or selected */}
              {file && (
                <div className="tss-customer-import__file-card">
                  <div className="tss-customer-import__file-info">
                    <Icon iconName="ExcelDocument" className="tss-customer-import__file-icon" />
                    <div>
                      <div className="tss-customer-import__file-name">{file.name}</div>
                      <div className="tss-customer-import__file-size">{formatFileSize(file.size)}</div>
                    </div>
                  </div>
                  <ActionButton variant="ghost" iconName="Sync" label="Đổi tệp khác" onClick={selectFile} disabled={isPreparing} />
                </div>
              )}

              {/* Column definitions */}
              <div className="tss-customer-import__columns-card">
                <div className="tss-customer-import__columns-title">
                  <Icon iconName="Table" />
                  <span>Các cột dữ liệu trong tập tin:</span>
                </div>
                <div className="tss-customer-import__columns-list">
                  <div className="tss-customer-import__col-tag tss-customer-import__col-tag--key">
                    <span>Mã khách hàng</span>
                    <span className="tss-customer-import__col-badge tss-customer-import__col-badge--key">Khóa đối chiếu</span>
                  </div>
                  <div className="tss-customer-import__col-tag">
                    <span>Tên khách hàng</span>
                    <span className="tss-customer-import__col-badge tss-customer-import__col-badge--req">Bắt buộc</span>
                  </div>
                  <div className="tss-customer-import__col-tag">
                    <span>Email</span>
                    <span className="tss-customer-import__col-badge tss-customer-import__col-badge--req">Bắt buộc khi tạo</span>
                  </div>
                  <div className="tss-customer-import__col-tag">
                    <span>Khu vực</span>
                    <span className="tss-customer-import__col-badge tss-customer-import__col-badge--req">Bắt buộc khi tạo</span>
                  </div>
                  <div className="tss-customer-import__col-tag">
                    <span>Nhóm dịch vụ</span>
                    <span className="tss-customer-import__col-badge tss-customer-import__col-badge--req">Bắt buộc khi tạo</span>
                  </div>
                  <div className="tss-customer-import__col-tag">
                    <span>Số điện thoại</span>
                    <span className="tss-customer-import__col-badge tss-customer-import__col-badge--opt">Tùy chọn</span>
                  </div>
                </div>
              </div>

              {/* Business notes */}
              <InlineAlert
                type="info"
                message={
                  <ul className="tss-customer-import__notes">
                    <li><strong>Khóa đối chiếu:</strong> Sử dụng <code>Mã khách hàng</code> để xác định tạo mới hoặc cập nhật thông tin.</li>
                    <li><strong>Bảo toàn dữ liệu:</strong> Khi cập nhật, các ô để trống trong tệp sẽ giữ nguyên giá trị hiện có trên hệ thống.</li>
                    <li><strong>Trạng thái:</strong> Quá trình import không làm thay đổi trạng thái hoạt động của khách hàng.</li>
                  </ul>
                }
              />

              {/* Download templates section */}
              <div className="tss-customer-import__template-section">
                <div className="tss-customer-import__template-hint">
                  <Icon iconName="Help" />
                  <span>Bạn chưa có biểu mẫu nhập liệu chuẩn?</span>
                </div>
                <div className="tss-customer-import__actions">
                  <ActionButton
                    variant="full"
                    iconName="ExcelDocument"
                    label="Tải file mẫu Excel (.xlsx)"
                    onClick={handleDownloadXlsx}
                    disabled={isPreparing}
                  />
                  <ActionButton
                    variant="ghost"
                    iconName="Download"
                    label="Tải file mẫu CSV"
                    onClick={() => downloadText(service.buildTemplateCsv(), "mau-import-khach-hang.csv")}
                    disabled={isPreparing}
                  />
                </div>
              </div>
            </>
          )}

          {isPreparing && (
            <div className="tss-customer-import__progress">
              <Spinner size={SpinnerSize.small} />
              <span>Đang đọc và đối chiếu dữ liệu với hệ thống...</span>
            </div>
          )}

          <InlineAlert type="error" message={error} />

          {/* Step 2: Preview & Validation */}
          {preview && !result && !isConfirming && (
            <>
              <PreviewSummary preview={preview} />
              {preview.errorCount > 0 && (
                <InlineAlert type="warning" message={`${preview.errorCount} dòng lỗi sẽ được bỏ qua; các dòng hợp lệ vẫn có thể import bình thường.`} />
              )}
              {isRunning && (
                <div className="tss-customer-import__progress">
                  <Spinner size={SpinnerSize.small} />
                  <span>Đang xử lý {progress.completed}/{progress.total} dòng...</span>
                </div>
              )}
              <PreviewTable rows={preview.rows} />
            </>
          )}

          {/* Step 2.5: Confirmation */}
          {preview && !result && isConfirming && (
            <div>
              <InlineAlert type="warning" message="Hãy kiểm tra lần cuối trước khi ghi dữ liệu vào hệ thống." />
              <p style={{ marginTop: 12 }}>
                Bạn sắp tạo mới <strong>{preview.createCount}</strong> và cập nhật <strong>{preview.updateCount}</strong> khách hàng.
              </p>
              <p>Các dòng lỗi và dòng không thay đổi sẽ được bỏ qua. Trạng thái khách hàng hiện có được giữ nguyên.</p>
            </div>
          )}

          {/* Step 3: Result */}
          {result && (
            <>
              <InlineAlert
                type={result.failedCount > 0 ? "warning" : "success"}
                message={`Hoàn tất: ${result.successCount} dòng thành công, ${result.failedCount} dòng thất bại, ${result.skippedCount} dòng bỏ qua/không thay đổi.`}
              />
              <div className="tss-customer-import__table-wrap">
                <table className="tss-customer-import__table">
                  <thead>
                    <tr>
                      <th>Dòng</th>
                      <th>Mã khách hàng</th>
                      <th>Kết quả</th>
                      <th>Chi tiết</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.rows.map((row) => (
                      <tr key={`${row.sourceRow}-${row.code}`}>
                        <td data-label="Dòng">{row.sourceRow}</td>
                        <td data-label="Mã KH"><strong>{row.code || "—"}</strong></td>
                        <td data-label="Kết quả">{RESULT_LABELS[row.status]}</td>
                        <td data-label="Chi tiết">{row.message}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      </Modal>
    </>
  );
};

const PreviewSummary: React.FC<{ preview: ICustomerImportPreview }> = ({ preview }) => (
  <div className="tss-customer-import__summary" aria-label="Tổng hợp dữ liệu import">
    <Metric value={preview.createCount} label="Tạo mới" />
    <Metric value={preview.updateCount} label="Cập nhật" />
    <Metric value={preview.unchangedCount} label="Không thay đổi" />
    <Metric value={preview.errorCount} label="Có lỗi" />
  </div>
);

const Metric: React.FC<{ value: number; label: string }> = ({ value, label }) => (
  <div className="tss-customer-import__metric"><strong>{value}</strong><span>{label}</span></div>
);

const PreviewTable: React.FC<{ rows: readonly ICustomerImportPreviewRow[] }> = ({ rows }) => (
  <div className="tss-customer-import__table-wrap">
    <table className="tss-customer-import__table">
      <thead><tr><th>Dòng</th><th>Mã khách hàng</th><th>Phân loại</th><th>Trường thay đổi (cũ → mới)</th></tr></thead>
      <tbody>
        {rows.map((row) => (
          <tr key={`${row.sourceRow}-${row.values.code}`}>
            <td data-label="Dòng">{row.sourceRow}</td>
            <td data-label="Mã KH"><strong>{row.values.code || "—"}</strong></td>
            <td data-label="Phân loại"><span className={`tss-customer-import__status tss-customer-import__status--${row.status}`}><Icon iconName={row.status === "error" ? "ErrorBadge" : row.status === "create" ? "Add" : row.status === "update" ? "Edit" : "CheckMark"} />{STATUS_LABELS[row.status]}</span></td>
            <td data-label="Chi tiết">
              {row.errors.length > 0 ? <ul className="tss-customer-import__errors">{row.errors.map((item, index) => <li key={index}>{item}</li>)}</ul>
                : row.changes.length > 0 ? row.changes.map((change) => <div className="tss-customer-import__change" key={change.field}><strong>{change.label}:</strong> <span className="tss-customer-import__change-old">{change.oldValue || "—"}</span> <span aria-hidden="true">→</span> <span className="tss-customer-import__change-new">{change.newValue || "—"}</span></div>)
                : <span>Không có trường nào thay đổi.</span>}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

export default CustomerImportModal;
