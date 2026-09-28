import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import { useIsMobile } from "@core/hooks";
import { ActionButton } from "@core/ui/buttons";
import { CustomCheckbox } from "@core/ui/Checkbox/CustomCheckbox";
import Modal from "@core/ui/Modal/Modal";
import { PaginationControls, usePagination } from "@core/ui/pagination";
import DataTable, { type Column } from "@core/ui/table/DataTable";
import type {
  ISlaDatabaseImportOptions,
  ISlaDefinitionImportPreviewRow,
  ISlaWarningImportPreviewRow,
} from "../../services/SlaDatabaseImportService";
import type {
  ISlaExcelInspection,
  SlaExcelColumnMapping,
  SlaExcelImportMode,
} from "../../services/SlaExcelImportSchema";
import type { SlaAdministrationVM } from "../SlaAdministrationUiTypes";
import { toSupportDataAccessMessage } from "@features/supportCore";
import styles from "./SlaExcelImportModal.module.scss";

interface IPreviewRow {
  key: string;
  sheetName: string;
  rowNumber: number;
  code: string;
  outcome: "Create" | "Existing" | "Invalid";
  summary: string;
  errors: readonly string[];
  warnings: readonly string[];
  selectable: boolean;
}

type SlaImportStep = 1 | 2 | 3;

const getImportResourceName = (mode: SlaExcelImportMode): string =>
  mode === "warnings" ? "Chính sách cảnh báo" : "Chính sách SLA";

const IMPORT_STEPS: readonly { number: SlaImportStep; label: string }[] = [
  { number: 1, label: "Ánh xạ cột" },
  { number: 2, label: "Kiểm tra dữ liệu" },
  { number: 3, label: "Xác nhận import" },
];

interface ISlaExcelImportModalProps {
  isOpen: boolean;
  mode: SlaExcelImportMode;
  title: string;
  confirmSummary: (selected: readonly IPreviewRow[]) => string;
  inspect: (file: File, mode: SlaExcelImportMode) => Promise<ISlaExcelInspection>;
  preview: (file: File, mapping: SlaExcelColumnMapping) => Promise<readonly IPreviewRow[]>;
  submit: (file: File, mapping: SlaExcelColumnMapping, keys: readonly string[]) => Promise<string>;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

const outcomeLabel = (outcome: IPreviewRow["outcome"], mode: SlaExcelImportMode): string =>
  outcome === "Create"
    ? "Sẵn sàng nhập"
    : outcome === "Existing"
      ? mode === "definitions" ? "Đã có chính sách" : "Đã có cảnh báo"
      : "Lỗi dữ liệu";

const outcomeClassName = (outcome: IPreviewRow["outcome"]): string =>
  outcome === "Create" ? styles.outcomeCreate : outcome === "Existing" ? styles.outcomeExisting : styles.outcomeInvalid;

const renderPreviewOutcome = (row: IPreviewRow, mode: SlaExcelImportMode): React.ReactNode => (
  <span className={`${styles.outcome} ${row.warnings.length && row.outcome === "Create" ? styles.outcomeWarning : outcomeClassName(row.outcome)}`}>
    <Icon iconName={row.outcome === "Invalid" ? "ErrorBadge" : row.warnings.length && row.outcome === "Create" ? "Warning" : row.outcome === "Create" ? "CheckMark" : "Info"} />
    {row.warnings.length && row.outcome === "Create" ? "Sẵn sàng, có cảnh báo" : outcomeLabel(row.outcome, mode)}
  </span>
);

const renderPreviewIssues = (row: IPreviewRow): React.ReactNode => row.errors.length || row.warnings.length ? <>
  {row.errors.length > 0 && <ul className={styles.errorList}>{row.errors.map((item) => <li key={item}>{item}</li>)}</ul>}
  {row.warnings.length > 0 && <ul className={styles.warningList}>{row.warnings.map((item) => <li key={item}>{item}</li>)}</ul>}
</> : "—";

const SlaExcelImportModal: React.FC<ISlaExcelImportModalProps> = ({
  isOpen, mode, title, confirmSummary, inspect, preview, submit, onClose, onSuccess,
}) => {
  const isCompactViewport = useIsMobile(1024);
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const [file, setFile] = React.useState<File>();
  const [inspection, setInspection] = React.useState<ISlaExcelInspection>();
  const [mapping, setMapping] = React.useState<SlaExcelColumnMapping>({});
  const [rows, setRows] = React.useState<readonly IPreviewRow[]>([]);
  const [selectedKeys, setSelectedKeys] = React.useState<Set<string>>(new Set());
  const [isReading, setIsReading] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [isDragging, setIsDragging] = React.useState(false);
  const [error, setError] = React.useState<string>();
  const [currentStep, setCurrentStep] = React.useState<SlaImportStep>(1);
  const pagedRows = React.useMemo(() => [...rows], [rows]);
  const pagination = usePagination(pagedRows, 10);

  const reset = React.useCallback(() => {
    setFile(undefined);
    setInspection(undefined);
    setMapping({});
    setRows([]);
    setSelectedKeys(new Set());
    setError(undefined);
    setCurrentStep(1);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }, []);

  React.useEffect(() => {
    if (!isOpen) reset();
  }, [isOpen, reset]);

  const selectFile = React.useCallback(async (selectedFile: File) => {
    if (!selectedFile.name.toLowerCase().endsWith(".xlsx")) {
      setError("Vui lòng chọn file Excel định dạng .xlsx.");
      return;
    }
    if (selectedFile.size > 10 * 1024 * 1024) {
      setError("File Excel không được vượt quá 10 MB.");
      return;
    }
    setFile(selectedFile);
    setCurrentStep(1);
    setRows([]);
    setSelectedKeys(new Set());
    setError(undefined);
    setIsReading(true);
    try {
      const result = await inspect(selectedFile, mode);
      setInspection(result);
      setMapping(result.suggestedMapping);
    } catch (caught) {
      setInspection(undefined);
      setError(toSupportDataAccessMessage(caught, "Không thể đọc file Excel.", getImportResourceName(mode)));
    } finally {
      setIsReading(false);
    }
  }, [inspect, mode]);

  const missingRequired = React.useMemo(() => inspection?.fields
    .filter((field) => field.required && !mapping[field.key]) || [], [inspection, mapping]);
  const duplicateColumns = React.useMemo(() => {
    const selected = Object.keys(mapping).map((key) => mapping[key]).filter(Boolean) as number[];
    return selected.filter((column, index) => selected.indexOf(column) !== index)
      .filter((column, index, values) => values.indexOf(column) === index);
  }, [mapping]);
  const hasWarningColumn = mode !== "warnings" || inspection?.fields
    .some((field) => field.key !== "mãsla" && Boolean(mapping[field.key]));
  const mappedFieldCount = inspection?.fields
    .filter((field) => Boolean(mapping[field.key])).length || 0;

  const runPreview = React.useCallback(async () => {
    if (!file || missingRequired.length || duplicateColumns.length || !hasWarningColumn) return;
    setIsReading(true);
    setError(undefined);
    try {
      const previewRows = await preview(file, mapping);
      setRows(previewRows);
      setSelectedKeys(new Set(previewRows.filter((row) => row.selectable).map((row) => row.key)));
      setCurrentStep(2);
    } catch (caught) {
      setError(toSupportDataAccessMessage(caught, "Không thể kiểm tra dữ liệu Excel.", getImportResourceName(mode)));
    } finally {
      setIsReading(false);
    }
  }, [duplicateColumns.length, file, hasWarningColumn, mapping, missingRequired.length, preview]);

  const selectableRows = rows.filter((row) => row.selectable);
  const selectedRows = rows.filter((row) => selectedKeys.has(row.key));
  const warningRows = rows.filter((row) => row.warnings.length > 0);
  const allSelected = selectableRows.length > 0 && selectableRows.every((row) => selectedKeys.has(row.key));

  const toggleAll = React.useCallback(() => {
    setSelectedKeys(allSelected ? new Set() : new Set(selectableRows.map((row) => row.key)));
  }, [allSelected, selectableRows]);

  const toggleRow = React.useCallback((key: string) => {
    setSelectedKeys((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key); else next.add(key);
      return next;
    });
  }, []);

  const handleSubmit = React.useCallback(async () => {
    if (!file || !selectedRows.length) return;
    setIsSubmitting(true);
    setError(undefined);
    try {
      const message = await submit(file, mapping, selectedRows.map((row) => row.key));
      onSuccess(message);
      onClose();
    } catch (caught) {
      setError(toSupportDataAccessMessage(caught, "Không thể nhập dữ liệu.", getImportResourceName(mode)));
    } finally {
      setIsSubmitting(false);
    }
  }, [file, mapping, onClose, onSuccess, selectedRows, submit]);

  const columns = React.useMemo<Column<IPreviewRow>[]>(() => [
    {
      id: "select", title: "Chọn", width: "64px", align: "center",
      render: (row) => <CustomCheckbox ariaLabel={`Chọn dòng ${row.rowNumber} trong sheet ${row.sheetName}`} checked={selectedKeys.has(row.key)} disabled={!row.selectable} onChange={() => toggleRow(row.key)} />,
    },
    { id: "row", title: "Nguồn Excel", width: "180px", wrapText: true, render: (row) => `${row.sheetName} · Dòng ${row.rowNumber}` },
    { id: "code", title: "Mã SLA", width: "210px", wrapText: true, render: (row) => row.code || "—" },
    {
      id: "outcome", title: "Trạng thái", width: "150px",
      render: (row) => renderPreviewOutcome(row, mode),
    },
    { id: "summary", title: "Dữ liệu dự kiến", width: "320px", wrapText: true, render: (row) => row.summary },
    {
      id: "errors", title: "Chi tiết kiểm tra", width: "320px", wrapText: true,
      render: (row) => renderPreviewIssues(row),
    },
  ], [mode, selectedKeys, toggleRow]);

  const busy = isReading || isSubmitting;
  const goToPreview = React.useCallback(() => {
    if (rows.length) setCurrentStep(2);
    else void runPreview();
  }, [rows.length, runPreview]);
  return (
    <Modal
        isOpen={isOpen}
        onClose={() => { if (!busy) onClose(); }}
        title={title}
        headerIcon="ExcelDocument"
        size="xlarge"
        className={styles.modal}
        closeOnOverlayClick={false}
        closeOnEscape={!busy}
        showCloseButton={!busy}
        footer={<div className={styles.footer}>
          <ActionButton variant="ghost" iconName="Cancel" label="Đóng" disabled={busy} onClick={onClose} />
          <div className={styles.footerActions}>
            {currentStep === 1 && file && <ActionButton variant="ghost" iconName="Refresh" label="Chọn file khác" disabled={busy} onClick={() => { reset(); fileInputRef.current?.click(); }} />}
            {currentStep === 1 && inspection && <ActionButton variant="full" iconName="Forward" label="Tiếp tục kiểm tra dữ liệu" loading={isReading} disabled={missingRequired.length > 0 || duplicateColumns.length > 0 || !hasWarningColumn} onClick={goToPreview} />}
            {currentStep === 2 && <ActionButton variant="ghost" iconName="Back" label="Quay lại ánh xạ" disabled={busy} onClick={() => setCurrentStep(1)} />}
            {currentStep === 2 && <ActionButton variant="full" iconName="Forward" label={`Tiếp tục xác nhận (${selectedRows.length})`} disabled={!selectedRows.length} onClick={() => setCurrentStep(3)} />}
            {currentStep === 3 && <ActionButton variant="ghost" iconName="Back" label="Quay lại kiểm tra" disabled={busy} onClick={() => setCurrentStep(2)} />}
            {currentStep === 3 && <ActionButton variant="full" iconName="Upload" label={`Bắt đầu import (${selectedRows.length})`} loading={isSubmitting} disabled={!selectedRows.length} onClick={handleSubmit} />}
          </div>
        </div>}
      >
        <ol className={styles.stepper} aria-label="Tiến trình import">
          {IMPORT_STEPS.map((step) => <li
            key={step.number}
            className={`${styles.step} ${currentStep === step.number ? styles.stepActive : ""} ${currentStep > step.number ? styles.stepComplete : ""}`}
            aria-current={currentStep === step.number ? "step" : undefined}
          >
            <span className={styles.stepNumber}>{currentStep > step.number ? <Icon iconName="CheckMark" /> : step.number}</span>
            <span>{step.label}</span>
          </li>)}
        </ol>

        {currentStep === 1 && <div
          className={`${styles.dropZone} ${isDragging ? styles.dropZoneActive : ""}`}
          role="button"
          tabIndex={0}
          aria-label="Chọn hoặc kéo thả file Excel"
          onClick={() => fileInputRef.current?.click()}
          onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") fileInputRef.current?.click(); }}
          onDragOver={(event) => { event.preventDefault(); setIsDragging(true); }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(event) => { event.preventDefault(); setIsDragging(false); const dropped = event.dataTransfer.files?.[0]; if (dropped) void selectFile(dropped); }}
        >
          <input ref={fileInputRef} type="file" accept=".xlsx" hidden onChange={(event) => { const selected = event.target.files?.[0]; if (selected) void selectFile(selected); }} />
          <Icon iconName="CloudUpload" />{" "}
          {file ? <>File đang chọn: <span className={styles.fileName}>{file.name}</span></> : "Chọn hoặc kéo thả file Excel (.xlsx) vào đây"}
        </div>}

        {error && <div className={styles.errorSummary} role="alert">{error}</div>}
        {isReading && <div className={styles.summary} role="status"><Icon iconName="Spinner" /> Đang đọc và kiểm tra dữ liệu...</div>}

        {currentStep === 1 && inspection && !isReading && <section className={styles.mappingSection} aria-labelledby={`${mode}-mapping-title`}>
          <h3 id={`${mode}-mapping-title`} className={styles.sectionHeading}>Ánh xạ tất cả cột cần import</h3>
          <p className={styles.mappingSummary}>
            Hệ thống sẽ kiểm tra <strong>{inspection.sheetNames.length}</strong> sheet, bắt đầu ánh xạ theo sheet <strong>{inspection.sheetName}</strong>.
            {" "}Đã ánh xạ <strong>{mappedFieldCount}/{inspection.fields.length}</strong> trường.
          </p>
          <div className={styles.mappingGrid}>
            <div className={styles.mappingHeader} aria-hidden="true">
              <span>Trường nhận dữ liệu trong hệ thống</span>
              <span>Cột nguồn trong Excel</span>
            </div>
            {inspection.fields.map((field) => <div className={styles.mappingRow} key={field.key}>
              <input
                className={styles.mappingTargetInput}
                aria-label={`Trường hệ thống: ${field.label}`}
                value={`${field.label}${field.required ? " *" : ""}`}
                readOnly
              />
              <select
                  aria-label={`Cột Excel ánh xạ vào ${field.label}`}
                  className={styles.mappingSelect}
                  value={mapping[field.key] || ""}
                  onChange={(event) => {
                    const value = event.target.value ? Number(event.target.value) : undefined;
                    setMapping((current) => ({ ...current, [field.key]: value }));
                    setRows([]);
                    setSelectedKeys(new Set());
                    setCurrentStep(1);
                  }}
                >
                  <option value="">Không sử dụng</option>
                  {inspection.columns.map((column) => <option key={column.columnNumber} value={column.columnNumber}>{column.label}</option>)}
                </select>
            </div>)}
          </div>
          {missingRequired.length > 0 && <div className={styles.errorSummary} role="alert">Thiếu ánh xạ cột bắt buộc: {missingRequired.map((field) => field.label).join(", ")}.</div>}
          {duplicateColumns.length > 0 && <div className={styles.errorSummary} role="alert">Một cột Excel không thể được ánh xạ cho nhiều trường hệ thống.</div>}
          {!hasWarningColumn && <div className={styles.errorSummary} role="alert">Cần ánh xạ ít nhất một cột ngưỡng cảnh báo.</div>}
        </section>}

        {currentStep === 2 && <section className={styles.previewSection} aria-labelledby={`${mode}-preview-title`}>
          <h3 id={`${mode}-preview-title`} className={styles.sectionHeading}>Kiểm tra dữ liệu hệ thống đã nhận</h3>
          <div className={styles.summary} role="status">
            <span>Tổng: <strong>{rows.length}</strong></span>
            <span>Sẵn sàng: <strong>{selectableRows.length}</strong></span>
            <span>Cảnh báo liên kết: <strong>{warningRows.length}</strong></span>
            <span>Không thể nhập: <strong>{rows.length - selectableRows.length}</strong></span>
            <span>Đã chọn: <strong>{selectedRows.length}</strong></span>
            <ActionButton variant="ghost" size="small" iconName={allSelected ? "ClearSelection" : "CheckboxComposite"} label={allSelected ? "Bỏ chọn tất cả" : selectableRows.length ? "Chọn tất cả hợp lệ" : "Không có dòng hợp lệ"} disabled={!selectableRows.length} onClick={toggleAll} />
          </div>
          {isCompactViewport && rows.length > 0 ? (
            <div className={styles.mobilePreviewList} role="list" aria-label="Danh sách dòng dữ liệu đã kiểm tra">
              {pagination.paginatedItems.map((row) => (
                <article className={styles.mobilePreviewCard} key={row.key} role="listitem">
                  <div className={styles.mobilePreviewHeader}>
                    <div className={styles.mobilePreviewIdentity}>
                      <strong>{row.code || "—"}</strong>
                      <span>{row.sheetName} · Dòng {row.rowNumber}</span>
                    </div>
                    <div className={styles.mobilePreviewActions}>
                      <div className={styles.mobilePreviewStatus}>{renderPreviewOutcome(row, mode)}</div>
                      <CustomCheckbox
                        ariaLabel={`Chọn dòng ${row.rowNumber} trong sheet ${row.sheetName}`}
                        checked={selectedKeys.has(row.key)}
                        className={styles.mobilePreviewCheckbox}
                        disabled={!row.selectable}
                        onChange={() => toggleRow(row.key)}
                      />
                    </div>
                  </div>
                  <dl className={styles.mobilePreviewFields}>
                    <div className={styles.mobilePreviewField}>
                      <dt>Dữ liệu dự kiến</dt>
                      <dd>{row.summary}</dd>
                    </div>
                    <div className={styles.mobilePreviewField}>
                      <dt>Chi tiết kiểm tra</dt>
                      <dd>{renderPreviewIssues(row)}</dd>
                    </div>
                  </dl>
                </article>
              ))}
            </div>
          ) : (
            <div className={styles.previewTableScroll}>
              <DataTable
                items={pagination.paginatedItems}
                columns={columns}
                wrapperStyle={{ overflow: "visible" }}
                emptyTitle="Không có dữ liệu"
                emptyDescription="File không có dòng dữ liệu để nhập."
              />
            </div>
          )}
          <PaginationControls currentPage={pagination.currentPage} totalPages={pagination.totalPages} pageSize={pagination.pageSize} totalItems={rows.length} pageSizeOptions={[10, 20, 50, 100]} onPageChange={pagination.setCurrentPage} onPageSizeChange={pagination.setPageSize} unit="dòng" />
        </section>}

        {currentStep === 3 && <section className={styles.confirmationSection} aria-labelledby={`${mode}-confirmation-title`}>
          <div className={styles.confirmationCard}>
            <Icon iconName="CompletedSolid" className={styles.confirmationIcon} />
            <div>
              <h3 id={`${mode}-confirmation-title`} className={styles.sectionHeading}>Sẵn sàng import dữ liệu</h3>
              <p>{confirmSummary(selectedRows)}</p>
              <div className={styles.confirmationMetrics}>
                <span>File: <strong>{file?.name}</strong></span>
                <span>Dữ liệu đã chọn: <strong>{selectedRows.length}</strong></span>
                <span>Dòng không import: <strong>{rows.length - selectedRows.length}</strong></span>
              </div>
              <p className={styles.confirmationNote}>Dữ liệu chưa được ghi vào hệ thống. Chỉ khi bấm “Bắt đầu import” quá trình lưu mới được thực hiện.</p>
            </div>
          </div>
        </section>}
      </Modal>
  );
};

export interface ISlaDefinitionImportModalProps {
  isOpen: boolean;
  vm: SlaAdministrationVM;
  options: ISlaDatabaseImportOptions;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

export const SlaDefinitionImportModal: React.FC<ISlaDefinitionImportModalProps> = ({ isOpen, vm, options, onClose, onSuccess }) => (
  <SlaExcelImportModal
    isOpen={isOpen}
    mode="definitions"
    title="Import chính sách SLA và liên kết dự án"
    inspect={vm.inspectImportFile}
    onClose={onClose}
    onSuccess={onSuccess}
    preview={async (file, columnMapping) => (await vm.previewDefinitionImport(file, { ...options, columnMapping })).map((row: ISlaDefinitionImportPreviewRow) => ({
      key: row.key,
      sheetName: row.sheetName,
      rowNumber: row.rowNumber,
      code: row.code,
      outcome: row.outcome,
      summary: `${row.projectCodes.length} dự án · Severity ${row.severity || "—"} · Response ${row.responseMinutes || "—"} phút · Resolution ${row.resolutionMinutes || "—"} phút`,
      errors: row.errors,
      warnings: row.warnings,
      selectable: row.outcome !== "Invalid",
    }))}
    submit={async (file, columnMapping, keys) => {
      const result = await vm.importDefinitions(file, { ...options, columnMapping, selectedRowKeys: keys });
      return `Đã nhập ${result.imported.length} SLA, cập nhật ${result.updated.length} SLA và tạo ${result.importedMappings.length} liên kết dự án; bỏ qua ${result.skipped.length}, lỗi ${result.invalid.length}.`;
    }}
    confirmSummary={(selected) => `Bạn sắp xử lý ${selected.length} dòng SLA hợp lệ cùng các liên kết dự án tương ứng.`}
  />
);

export interface ISlaWarningImportModalProps {
  isOpen: boolean;
  vm: SlaAdministrationVM;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

export const SlaWarningImportModal: React.FC<ISlaWarningImportModalProps> = ({ isOpen, vm, onClose, onSuccess }) => (
  <SlaExcelImportModal
    isOpen={isOpen}
    mode="warnings"
    title="Import chính sách cảnh báo SLA"
    inspect={vm.inspectImportFile}
    onClose={onClose}
    onSuccess={onSuccess}
    preview={async (file, columnMapping) => (await vm.previewWarningImport(file, { columnMapping })).map((row: ISlaWarningImportPreviewRow): IPreviewRow => ({
      key: row.key,
      sheetName: row.sheetName,
      rowNumber: row.rowNumber,
      code: row.slaCode,
      outcome: row.outcome,
      summary: row.action ? `${row.action} · ${row.milestone} · ${row.thresholdMinutes} phút` : "Không có cảnh báo hợp lệ",
      errors: row.errors,
      warnings: [],
      selectable: row.outcome === "Create",
    }))}
    submit={async (file, columnMapping, keys) => {
      const result = await vm.importWarnings(file, { columnMapping, selectedWarningKeys: keys });
      return `Đã nhập ${result.imported.length} chính sách cảnh báo; bỏ qua ${result.skipped.length}, lỗi ${result.invalid.length}.`;
    }}
    confirmSummary={(selected) => `Bạn sắp tạo ${selected.length} chính sách cảnh báo SLA đã chọn.`}
  />
);
