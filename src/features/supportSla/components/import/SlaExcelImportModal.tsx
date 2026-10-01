import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import { saveAs } from "file-saver";
import { ActionButton } from "@core/ui/buttons";
import Modal from "@core/ui/Modal/Modal";
import type {
  ISlaDatabaseImportOptions,
  ISlaDatabaseExportArtifact,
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
  selectable: boolean;
}

type ImportStepId = "read" | "structure" | "import";
type ImportStepStatus = "pending" | "in_progress" | "completed" | "error";

interface IImportStep {
  id: ImportStepId;
  title: string;
  status: ImportStepStatus;
  detail?: string;
}

const createImportSteps = (): IImportStep[] => [
  { id: "read", title: "Đọc dữ liệu tập tin", status: "pending" },
  { id: "structure", title: "Kiểm tra cấu trúc cột", status: "pending" },
  { id: "import", title: "Import dữ liệu vào hệ thống", status: "pending" },
];

const formatFileSize = (bytes: number): string => bytes >= 1024 * 1024
  ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  : `${(bytes / 1024).toFixed(1)} KB`;

const getImportResourceName = (mode: SlaExcelImportMode): string =>
  mode === "warnings" ? "Chính sách cảnh báo" : "Chính sách SLA";

interface ISlaExcelImportModalProps {
  isOpen: boolean;
  mode: SlaExcelImportMode;
  title: string;
  inspect: (file: File, mode: SlaExcelImportMode) => Promise<ISlaExcelInspection>;
  createTemplate: (mode: SlaExcelImportMode) => Promise<ISlaDatabaseExportArtifact>;
  preview: (file: File, mapping: SlaExcelColumnMapping) => Promise<readonly IPreviewRow[]>;
  submit: (file: File, mapping: SlaExcelColumnMapping, keys: readonly string[]) => Promise<string>;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

const SlaExcelImportModal: React.FC<ISlaExcelImportModalProps> = ({
  isOpen, mode, title, inspect, createTemplate, preview, submit, onClose, onSuccess,
}) => {
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const [file, setFile] = React.useState<File>();
  const [isImporting, setIsImporting] = React.useState(false);
  const [isCreatingTemplate, setIsCreatingTemplate] = React.useState(false);
  const [isDragging, setIsDragging] = React.useState(false);
  const [error, setError] = React.useState<string>();
  const [importSteps, setImportSteps] = React.useState<IImportStep[]>(createImportSteps);

  const reset = React.useCallback(() => {
    setFile(undefined);
    setError(undefined);
    setImportSteps(createImportSteps());
    if (fileInputRef.current) fileInputRef.current.value = "";
  }, []);

  const updateImportStep = React.useCallback((
    id: ImportStepId,
    status: ImportStepStatus,
    detail?: string,
  ) => {
    setImportSteps((current) => current.map((step) => step.id === id ? { ...step, status, detail } : step));
  }, []);

  React.useEffect(() => {
    if (!isOpen) reset();
  }, [isOpen, reset]);

  const downloadTemplate = React.useCallback(async () => {
    setIsCreatingTemplate(true);
    setError(undefined);
    try {
      const artifact = await createTemplate(mode);
      saveAs(new Blob([artifact.bytes], { type: artifact.mimeType }), artifact.fileName);
    } catch (caught) {
      setError(toSupportDataAccessMessage(caught, "Không thể tạo file mẫu Excel.", getImportResourceName(mode)));
    } finally {
      setIsCreatingTemplate(false);
    }
  }, [createTemplate, mode]);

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
    setError(undefined);
    setImportSteps(createImportSteps().map((step) => step.id === "read" ? { ...step, status: "in_progress" } : step));
    setIsImporting(true);
    let activeStep: ImportStepId = "read";
    try {
      const result = await inspect(selectedFile, mode);
      updateImportStep("read", "completed", `Đã đọc ${result.sheetNames.length} sheet dữ liệu.`);
      activeStep = "structure";
      updateImportStep("structure", "in_progress", "Đang đối chiếu các cột với file mẫu...");
      if (!result.isCompatible) {
        throw new Error(`File không đúng cấu trúc mẫu. Thiếu cột: ${result.missingFields.map((field) => field.label).join(", ")}.`);
      }
      updateImportStep("structure", "completed", `Đã nhận đủ ${result.fields.length}/${result.fields.length} cột.`);
      activeStep = "import";
      updateImportStep("import", "in_progress", "Đang rà soát các dòng có thể nhập...");
      const previewRows = await preview(selectedFile, result.suggestedMapping);
      const keys = previewRows.filter((row) => row.selectable).map((row) => row.key);
      if (!keys.length) throw new Error("File không có dòng dữ liệu hợp lệ để import.");
      updateImportStep("import", "in_progress", `Đang import ${keys.length} dòng hợp lệ...`);
      const message = await submit(selectedFile, result.suggestedMapping, keys);
      updateImportStep("import", "completed", `Đã xử lý ${keys.length} dòng hợp lệ.`);
      onSuccess(message);
      onClose();
    } catch (caught) {
      const message = toSupportDataAccessMessage(caught, "Không thể import dữ liệu từ file Excel.", getImportResourceName(mode));
      setError(message);
      updateImportStep(activeStep, "error", message);
    } finally {
      setIsImporting(false);
    }
  }, [inspect, mode, onClose, onSuccess, preview, submit, updateImportStep]);

  const busy = isImporting || isCreatingTemplate;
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
          {file && !busy && <ActionButton variant="ghost" iconName="Refresh" label="Chọn file khác" onClick={() => { reset(); fileInputRef.current?.click(); }} />}
        </div>}
      >
        {!file && <section className={styles.templateBanner} aria-labelledby={`${mode}-template-title`}>
          <div className={styles.templateDescription}>
            <span className={styles.templateStep}>1</span>
            <div>
              <h3 id={`${mode}-template-title`}>Tải file mẫu {mode === "warnings" ? "chính sách cảnh báo" : "chính sách SLA"}</h3>
              <p>Điền dữ liệu vào file mẫu và giữ nguyên tên các cột. Khi chọn file, hệ thống sẽ tự kiểm tra cấu trúc và import dữ liệu.</p>
            </div>
          </div>
          <ActionButton
            variant="ghost"
            iconName="ExcelDocument"
            label={isCreatingTemplate ? "Đang tạo file..." : "Tải file mẫu"}
            loading={isCreatingTemplate}
            disabled={isImporting}
            onClick={() => { void downloadTemplate(); }}
          />
        </section>}
        {!file && <div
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

        {file && <section className={styles.progressPanel} aria-label="Tiến trình import dữ liệu">
          <h3>Chuẩn bị dữ liệu nhập</h3>
          <div className={styles.selectedFile}>
            <Icon iconName="ExcelDocument" />
            <strong title={file.name}>{file.name}</strong>
            <span>({formatFileSize(file.size)})</span>
          </div>
          <ol className={styles.progressSteps}>
            {importSteps.map((step, index) => <li key={step.id} className={styles.progressStep} data-status={step.status}>
              <div className={styles.progressRail}>
                <span className={styles.progressBadge}>
                  {step.status === "in_progress" && <Icon iconName="Sync" className={styles.progressSpinner} aria-label="Đang xử lý" />}
                  {step.status === "completed" && <Icon iconName="CheckMark" aria-label="Đã hoàn thành" />}
                  {step.status === "error" && <Icon iconName="ErrorBadge" aria-label="Có lỗi" />}
                  {step.status === "pending" && <span className={styles.progressDot} />}
                </span>
                {index < importSteps.length - 1 && <span className={styles.progressConnector} />}
              </div>
              <div className={styles.progressContent}>
                <strong>{step.title}</strong>
                {step.detail && <span role={step.status === "error" ? "alert" : undefined}>{step.detail}</span>}
              </div>
            </li>)}
          </ol>
        </section>}
        {error && !file && <div className={styles.errorSummary} role="alert">{error}</div>}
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
    createTemplate={vm.createImportTemplate}
    onClose={onClose}
    onSuccess={onSuccess}
    preview={async (file, columnMapping) => (await vm.previewDefinitionImport(file, { ...options, columnMapping })).map((row) => ({
      key: row.key,
      selectable: row.outcome !== "Invalid",
    }))}
    submit={async (file, columnMapping, keys) => {
      const result = await vm.importDefinitions(file, { ...options, columnMapping, selectedRowKeys: keys });
      return `Đã nhập ${result.imported.length} SLA, cập nhật ${result.updated.length} SLA và tạo ${result.importedMappings.length} liên kết dự án; bỏ qua ${result.skipped.length}, lỗi ${result.invalid.length}.`;
    }}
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
    createTemplate={vm.createImportTemplate}
    onClose={onClose}
    onSuccess={onSuccess}
    preview={async (file, columnMapping) => (await vm.previewWarningImport(file, { columnMapping })).map((row): IPreviewRow => ({
      key: row.key,
      selectable: row.outcome === "Create",
    }))}
    submit={async (file, columnMapping, keys) => {
      const result = await vm.importWarnings(file, { columnMapping, selectedWarningKeys: keys });
      return `Đã nhập ${result.imported.length} chính sách cảnh báo; bỏ qua ${result.skipped.length}, lỗi ${result.invalid.length}.`;
    }}
  />
);
