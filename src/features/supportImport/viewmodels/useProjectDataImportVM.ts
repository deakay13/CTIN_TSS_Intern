import * as React from "react";
import { saveAs } from "file-saver";
import { toSupportDataAccessMessage } from "@features/supportCore";
import { PROJECT_IMPORT_MAX_FILE_SIZE_MB } from "../constants";
import { ProjectDataParser, IParsedProjectRecord, IColumnMapping } from "../services/ProjectDataParser";
import type { IProjectDataImportResult } from "../services/ProjectDataImportService";
import type { IProjectDeviceAuditResult } from "../services/ProjectDeviceAuditService";
import { ProjectDeviceAuditWorkbook } from "../services/ProjectDeviceAuditWorkbook";
import { isBlockingProjectDeviceSourceIssueCode, shouldIgnoreProjectDeviceSerial } from "../services/ProjectDeviceSourcePolicy";
import type { IProjectDataImportDependencies } from "../models/IProjectDataImportDependencies";
import type { IProjectImportComparisonRow, IProjectImportPlan } from "../models/IProjectImportComparison";
import { createProjectImportPlan } from "../services/ProjectImportPlan";
import { ProjectImportHeldWorkbook } from "../services/ProjectImportHeldWorkbook";

export interface IProjectDataImportCurrentUser { email: string; displayName?: string; }
export interface IProjectDataImportVMOptions {
  dependencies: IProjectDataImportDependencies;
  currentUser?: IProjectDataImportCurrentUser;
  enabled?: boolean;
}
export interface IProjectDataRowPreview { sourceRow: number; message: string; }
export type ImportCheckStepId = "parse" | "mapping" | "reconcile";
export type ImportCheckStepStatus = "pending" | "in_progress" | "completed" | "error";
export interface IImportCheckStep { id: ImportCheckStepId; title: string; status: ImportCheckStepStatus; detail?: string; }

const INITIAL_CHECK_STEPS: IImportCheckStep[] = [
  { id: "parse", title: "Đọc dữ liệu tập tin", status: "pending" },
  { id: "mapping", title: "Kiểm tra cấu trúc và ánh xạ cột", status: "pending" },
  { id: "reconcile", title: "Đối soát dữ liệu với SharePoint", status: "pending" },
];

export function useProjectDataImportVM(options: IProjectDataImportVMOptions) {
  const [file, setFile] = React.useState<File | null>(null);
  const [records, setRecords] = React.useState<IParsedProjectRecord[]>([]);
  const [columnMapping, setColumnMapping] = React.useState<IColumnMapping[]>([]);
  const [previewErrors, setPreviewErrors] = React.useState<IProjectDataRowPreview[]>([]);
  const [comparisonRows, setComparisonRows] = React.useState<readonly IProjectImportComparisonRow[]>([]);
  const [importPlan, setImportPlan] = React.useState<IProjectImportPlan | null>(null);
  const [isWorking, setIsWorking] = React.useState(false);
  const [isReady, setIsReady] = React.useState(false);
  const [progress, setProgress] = React.useState(0);
  const [statusMessage, setStatusMessage] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [historyWarning, setHistoryWarning] = React.useState<string | null>(null);
  const [result, setResult] = React.useState<IProjectDataImportResult | null>(null);
  const [isCheckingExisting, setIsCheckingExisting] = React.useState(false);
  const [existingRowCount, setExistingRowCount] = React.useState<number | null>(null);
  const [isCheckingModalOpen, setIsCheckingModalOpen] = React.useState(false);
  const [checkSteps, setCheckSteps] = React.useState<IImportCheckStep[]>(INITIAL_CHECK_STEPS);
  const [deviceAuditResult, setDeviceAuditResult] = React.useState<IProjectDeviceAuditResult | null>(null);
  const [isExportingAudit, setIsExportingAudit] = React.useState(false);
  const [auditExportError, setAuditExportError] = React.useState<string | null>(null);
  const [isExportingHeld, setIsExportingHeld] = React.useState(false);

  const busy = React.useRef(false);
  const mounted = React.useRef(true);
  const permitted = React.useRef(options.enabled !== false);
  const permissionRevision = React.useRef(0);
  const previewConsumed = React.useRef(true);
  if (permitted.current && options.enabled === false) permissionRevision.current++;
  permitted.current = options.enabled !== false;
  React.useEffect(() => () => { mounted.current = false; }, []);
  React.useEffect(() => { if (options.enabled === false) setIsReady(false); }, [options.enabled]);

  const blockingDeviceIssueCount = deviceAuditResult?.issues.filter(issue => isBlockingProjectDeviceSourceIssueCode(issue.code)).length || 0;
  const validationRows = new Set(previewErrors.map(row => row.sourceRow));
  const blockingComparisonIssueCount = comparisonRows.filter(row => row.status === "invalid" && !validationRows.has(row.sourceRow)).length;
  const reviewRows = new Set(previewErrors.map(row => row.sourceRow));
  comparisonRows.forEach(row => { if (row.status === "invalid") reviewRows.add(row.sourceRow); });
  deviceAuditResult?.issues.forEach(issue => {
    if (isBlockingProjectDeviceSourceIssueCode(issue.code)) issue.sourceRows.forEach(row => reviewRows.add(row));
  });
  const reviewRowCount = reviewRows.size;

  const canStartImport = isReady && !isWorking && !isExportingHeld && !isExportingAudit && permitted.current && !!importPlan && importPlan.eligibleRecords.length > 0;
  const canExportAudit = !!deviceAuditResult && !!file && permitted.current && !isWorking && !isExportingHeld && !isExportingAudit;
  const closeCheckingModal = React.useCallback(() => setIsCheckingModalOpen(false), []);

  const handleFileChange = async (selectedFile: File): Promise<void> => {
    if (busy.current || !mounted.current || !permitted.current) return;
    busy.current = true;
    previewConsumed.current = true;
    const revision = permissionRevision.current;
    setFile(selectedFile);
    setIsReady(false);
    setError(null);
    setExportError(null);
    setHistoryWarning(null);
    setResult(null);
    setRecords([]);
    setColumnMapping([]);
    setPreviewErrors([]);
    setComparisonRows([]);
    setImportPlan(null);
    setExistingRowCount(null);
    setDeviceAuditResult(null);
    setAuditExportError(null);
    setProgress(0);
    if (selectedFile.size > PROJECT_IMPORT_MAX_FILE_SIZE_MB * 1024 * 1024) {
      setError(`Tập tin vượt quá dung lượng tối đa ${PROJECT_IMPORT_MAX_FILE_SIZE_MB} MB.`);
      busy.current = false;
      return;
    }
    setIsWorking(true);
    setStatusMessage("Đang đọc tập tin...");
    setCheckSteps(INITIAL_CHECK_STEPS.map(step => ({ ...step, status: step.id === "parse" ? "in_progress" : "pending" })));
    setIsCheckingModalOpen(true);
    let activeStep: ImportCheckStepId = "parse";
    const active = (): boolean => mounted.current && permitted.current && revision === permissionRevision.current;
    try {
      const parsed = await ProjectDataParser.parse(selectedFile);
      if (!active()) return;
      setRecords(parsed);
      activeStep = "mapping";
      setCheckSteps(prev => prev.map(step => step.id === "parse"
        ? { ...step, status: "completed", detail: `Đã đọc ${parsed.length} dòng dữ liệu` }
        : step.id === "mapping" ? { ...step, status: "in_progress" } : step));
      const mapping = await ProjectDataParser.detectColumnMapping(selectedFile);
      if (!active()) return;
      const rowErrors = parsed.filter(record => !shouldIgnoreProjectDeviceSerial(record.serialNumber)).flatMap(record => {
        const errors = ProjectDataParser.getValidationErrors(record);
        return errors.length ? [{ sourceRow: record.sourceRow || 0, message: errors.join(" ") }] : [];
      });
      setColumnMapping(mapping);
      setPreviewErrors(rowErrors);
      setStatusMessage(`Đã tìm thấy ${parsed.length} dòng dữ liệu, ${rowErrors.length} dòng có lỗi.`);
      activeStep = "reconcile";
      setIsCheckingExisting(true);
      setCheckSteps(prev => prev.map(step => step.id === "mapping"
        ? { ...step, status: "completed", detail: `Đã khớp ${mapping.filter(m => m.matchedHeader).length}/${mapping.length} cột` }
        : step.id === "reconcile" ? { ...step, status: "in_progress" } : step));
      const audit = await options.dependencies.deviceAuditService.audit(parsed);
      if (!active()) return;
      const preview = await options.dependencies.previewService.preview(parsed, audit);
      if (!active()) return;
      
      const plan = createProjectImportPlan(parsed, preview, audit.issues, audit.devices);
      
      setDeviceAuditResult(audit);
      setComparisonRows(preview);
      setImportPlan(plan);
      setExistingRowCount(audit.existingSourceRowCount);
      setCheckSteps(prev => prev.map(step => step.id === "reconcile"
        ? { ...step, status: "completed", detail: `Đã đối soát xong (${audit.existingSourceRowCount} dòng đã có thiết bị, ${audit.attentionDeviceCount} thiết bị cần kiểm tra)` } : step));
      setIsReady(true);
      previewConsumed.current = false;
      setIsCheckingModalOpen(false);
    } catch (failure) {
      if (!active()) return;
      const message = toSupportDataAccessMessage(failure, "Không thể đọc hoặc đối soát tập tin.", "Nhập dữ liệu");
      setError(message);
      setCheckSteps(prev => prev.map(step => step.id === activeStep ? { ...step, status: "error", detail: message } : step));
    } finally {
      busy.current = false;
      if (mounted.current) { setIsWorking(false); setIsCheckingExisting(false); }
    }
  };

  const startImport = async (): Promise<void> => {
    if (busy.current || !mounted.current || !permitted.current || previewConsumed.current || !file || !isReady || !importPlan) return;
    if (importPlan.eligibleRecords.length === 0) return;
    
    busy.current = true;
    previewConsumed.current = true;
    setIsReady(false);
    setIsWorking(true);
    setError(null);
    setHistoryWarning(null);
    setResult(null);
    setProgress(0);
    let importResult: IProjectDataImportResult | undefined;
    let errorMessage: string | undefined;
    try {
      importResult = await options.dependencies.importService.importData(importPlan.eligibleRecords, (message, percent) => {
        if (mounted.current) { setStatusMessage(message); setProgress(percent); }
      });
      if (mounted.current) {
        setResult(importResult);
        setProgress(100);
        setStatusMessage(importResult.failedRows.length ? "Đã nhập xong, có dòng cần kiểm tra." : "Đã nhập dữ liệu thành công.");
      }
    } catch (failure) {
      errorMessage = toSupportDataAccessMessage(failure, "Không thể nhập dữ liệu.", "Nhập dữ liệu");
      if (mounted.current) setError(errorMessage);
    }
    try {
      await options.dependencies.historyService.save({
        fileName: file.name,
        records: records.filter(record => !shouldIgnoreProjectDeviceSerial(record.serialNumber)),
        currentUser: options.currentUser,
        result: importResult,
        errorMessage,
        heldRows: importPlan.heldRows,
      });
    } catch (failure) {
      console.error(JSON.stringify({ event: "project-data-import-batch-log-failed", error: failure instanceof Error ? failure.message : String(failure) }));
      if (mounted.current) {
        const historyError = toSupportDataAccessMessage(failure, "Không nhận được phản hồi hợp lệ từ hệ thống.", "Nhập dữ liệu");
        setHistoryWarning(`Không lưu đầy đủ lịch sử nhập: ${historyError} Kết quả nhập ở trên không thay đổi.`);
      }
    } finally {
      busy.current = false;
      if (mounted.current) setIsWorking(false);
    }
  };

  const [exportError, setExportError] = React.useState<string | null>(null);

  const exportDeviceAudit = async (): Promise<void> => {
    if (busy.current || !mounted.current || !canExportAudit || !permitted.current || !deviceAuditResult || !file) return;
    const revision = permissionRevision.current;
    const active = (): boolean => mounted.current && permitted.current && revision === permissionRevision.current;
    busy.current = true;
    setIsExportingAudit(true);
    setAuditExportError(null);
    try {
      const artifact = await ProjectDeviceAuditWorkbook.create(file.name, records, deviceAuditResult);
      if (!active()) return;
      saveAs(artifact.blob, artifact.fileName);
    } catch (failure) {
      if (active()) setAuditExportError(`Không thể tải báo cáo đối soát: ${failure instanceof Error ? failure.message : String(failure)}. Bấm tải báo cáo để thử lại.`);
    } finally {
      busy.current = false;
      if (mounted.current) setIsExportingAudit(false);
    }
  };

  const exportHeldRows = async (): Promise<void> => {
    if (busy.current || !mounted.current || !permitted.current || !importPlan || !file || importPlan.heldRows.length === 0 || isWorking || isExportingHeld) return;
    
    const revision = permissionRevision.current;
    const active = (): boolean => mounted.current && permitted.current && revision === permissionRevision.current;
    
    busy.current = true;
    setIsExportingHeld(true);
    setExportError(null);
    try {
      const artifact = await ProjectImportHeldWorkbook.create(file.name, records, importPlan.heldRows);
      if (!active()) return;
      saveAs(artifact.blob, artifact.fileName);
    } catch (failure) {
      if (active()) {
        setExportError(`Không thể tải file tạm giữ: ${failure instanceof Error ? failure.message : String(failure)}`);
      }
    } finally {
      busy.current = false;
      if (mounted.current) {
        setIsExportingHeld(false);
      }
    }
  };

  return {
    file, records, columnMapping, previewErrors, comparisonRows, importPlan, isWorking, isReady, canStartImport,
    progress, statusMessage, error, exportError, historyWarning, result, isCheckingExisting, existingRowCount,
    isCheckingModalOpen, checkSteps, deviceAuditResult, isExportingHeld,
    isExportingAudit, auditExportError, canExportAudit, exportDeviceAudit,
    blockingDeviceIssueCount, blockingComparisonIssueCount, reviewRowCount,
    exportHeldRows, closeCheckingModal, handleFileChange, startImport,
  };
}
