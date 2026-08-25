import * as React from "react";
import { ProjectDataParser, IParsedProjectRecord, IColumnMapping } from "../services/ProjectDataParser";
import { ProjectDataImportService, IProjectDataImportResult } from "../services/ProjectDataImportService";
import { SPHttpClient } from "@microsoft/sp-http";
import { ProjectDataImportRepository } from "../repositories/ProjectDataImportRepository";
import {
  IProjectDeviceAuditCsvArtifact,
  IProjectDeviceAuditResult,
  ProjectDeviceAuditService,
} from "../services/ProjectDeviceAuditService";
import { isBlockingProjectDeviceSourceIssueCode } from "../services/ProjectDeviceSourcePolicy";

export interface IProjectDataImportVMOptions {
  spHttpClient: SPHttpClient;
  siteUrl: string;
  deviceAuditService: ProjectDeviceAuditService;
}

export interface IProjectDataRowPreview { sourceRow: number; message: string; }

export type ImportCheckStepId = "parse" | "mapping" | "reconcile";
export type ImportCheckStepStatus = "pending" | "in_progress" | "completed" | "error";

export interface IImportCheckStep {
  id: ImportCheckStepId;
  title: string;
  status: ImportCheckStepStatus;
  detail?: string;
}

const MAX_IMPORT_FILE_SIZE_BYTES = 10 * 1024 * 1024;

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
  const [isWorking, setIsWorking] = React.useState(false);
  const [progress, setProgress] = React.useState(0);
  const [statusMessage, setStatusMessage] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [result, setResult] = React.useState<IProjectDataImportResult | null>(null);
  const [isCheckingExisting, setIsCheckingExisting] = React.useState(false);
  const [existingRowCount, setExistingRowCount] = React.useState<number | null>(null);
  const [isCheckingModalOpen, setIsCheckingModalOpen] = React.useState(false);
  const [checkSteps, setCheckSteps] = React.useState<IImportCheckStep[]>(INITIAL_CHECK_STEPS);
  const [deviceAuditResult, setDeviceAuditResult] = React.useState<IProjectDeviceAuditResult | null>(null);
  const [deviceAuditArtifact, setDeviceAuditArtifact] = React.useState<IProjectDeviceAuditCsvArtifact | null>(null);
  const blockingDeviceIssueCount = deviceAuditResult?.issues.filter(issue =>
    isBlockingProjectDeviceSourceIssueCode(issue.code)
  ).length || 0;

  const repositoryRef = React.useRef<ProjectDataImportRepository | null>(null);
  const getRepository = (): ProjectDataImportRepository => {
    if (!repositoryRef.current) repositoryRef.current = new ProjectDataImportRepository(options.spHttpClient, options.siteUrl);
    return repositoryRef.current;
  };
  const closeCheckingModal = React.useCallback(() => {
    setIsCheckingModalOpen(false);
  }, []);

  const handleFileChange = async (selectedFile: File) => {
    if (selectedFile.size > MAX_IMPORT_FILE_SIZE_BYTES) {
      setError("Tập tin vượt quá dung lượng tối đa 10 MB.");
      return;
    }
    setFile(selectedFile);
    setIsWorking(true);
    setError(null);
    setResult(null);
    setRecords([]);
    setColumnMapping([]);
    setPreviewErrors([]);
    setExistingRowCount(null);
    setDeviceAuditResult(null);
    setDeviceAuditArtifact(null);
    setProgress(0);
    setStatusMessage("Đang đọc tập tin...");

    setCheckSteps([
      { id: "parse", title: "Đọc dữ liệu tập tin", status: "in_progress", detail: "Đang đọc và phân tích cấu trúc tập tin..." },
      { id: "mapping", title: "Kiểm tra cấu trúc và ánh xạ cột", status: "pending" },
      { id: "reconcile", title: "Đối soát dữ liệu với SharePoint", status: "pending" },
    ]);
    setIsCheckingModalOpen(true);

    let activeStep: ImportCheckStepId = "parse";
    try {
      activeStep = "parse";
      const parsed = await ProjectDataParser.parse(selectedFile);
      setRecords(parsed);
      const parseDetail = `Đã đọc ${parsed.length.toLocaleString("vi-VN")} dòng dữ liệu`;
      setCheckSteps(prev =>
        prev.map(step => {
          if (step.id === "parse") return { ...step, status: "completed", detail: parseDetail };
          if (step.id === "mapping") return { ...step, status: "in_progress", detail: "Đang kiểm tra tiêu đề cột và dòng dữ liệu..." };
          return step;
        })
      );

      activeStep = "mapping";
      const mapping = await ProjectDataParser.detectColumnMapping(selectedFile);
      const rowErrors: IProjectDataRowPreview[] = [];
      parsed.forEach(record => {
        const errors = ProjectDataParser.getValidationErrors(record);
        if (errors.length === 0) return;
        const sourceRow = record.sourceRow || 0;
        rowErrors.push({ sourceRow, message: errors.join(" ") });
        console.warn(JSON.stringify({ event: "project-data-import-validation", sourceRow, errors, record }));
      });
      setColumnMapping(mapping);
      setPreviewErrors(rowErrors);

      const matchedCount = mapping.filter(m => !!m.matchedHeader).length;
      const mappingDetail = `Đã khớp ${matchedCount}/${mapping.length} cột${rowErrors.length > 0 ? ` (${rowErrors.length} dòng lỗi)` : ""}`;
      setStatusMessage(`Đã tìm thấy ${parsed.length} dòng dữ liệu, ${rowErrors.length} dòng có lỗi. Kiểm tra ánh xạ cột bên dưới trước khi nhập.`);

      setCheckSteps(prev =>
        prev.map(step => {
          if (step.id === "mapping") return { ...step, status: "completed", detail: mappingDetail };
          if (step.id === "reconcile") return { ...step, status: "in_progress", detail: "Đang kiểm tra danh sách thiết bị trên SharePoint..." };
          return step;
        })
      );

      activeStep = "reconcile";
      setIsCheckingExisting(true);
      const auditService = options.deviceAuditService;
      const auditResult = await auditService.audit(parsed);
      const count = auditResult.existingSourceRowCount;
      setDeviceAuditResult(auditResult);
      setDeviceAuditArtifact(auditService.createCsv(auditResult));
      setExistingRowCount(count);
      setIsCheckingExisting(false);

      const reconcileDetail = `Đã đối soát xong (${count} dòng đã có thiết bị, ${auditResult.affectedDeviceCount} thiết bị cần kiểm tra)`;

      setCheckSteps(prev =>
        prev.map(step => (step.id === "reconcile" ? { ...step, status: "completed", detail: reconcileDetail } : step))
      );

      await new Promise(resolve => setTimeout(resolve, 600));
      setIsCheckingModalOpen(false);
    } catch (err) {
      setIsCheckingExisting(false);
      const errMsg = err instanceof Error ? err.message : String(err);
      setError("Không thể đọc tập tin. " + errMsg);
      setCheckSteps(prev =>
        prev.map(step => (step.id === activeStep ? { ...step, status: "error", detail: errMsg } : step))
      );
    } finally {
      setIsWorking(false);
    }
  };

  const startImport = async () => {
    if (!records.length) return;
    if (blockingDeviceIssueCount > 0) {
      setError(
        `Không thể nhập dữ liệu vì còn ${blockingDeviceIssueCount} lỗi dữ liệu thiết bị. `
        + "Hãy tải báo cáo đối soát và sửa tập tin Excel trước khi thử lại.",
      );
      return;
    }
    setIsWorking(true);
    setError(null);
    setProgress(0);
    setResult(null);

    const repository = getRepository();
    const service = new ProjectDataImportService(options.spHttpClient, options.siteUrl, repository);

    try {
      const importResult = await service.importData(records, (msg, pct) => {
        setStatusMessage(msg);
        setProgress(pct);
      });
      setResult(importResult);
      setStatusMessage(importResult.failedRows.length > 0 ? "Đã nhập xong, có dòng cần kiểm tra." : "Đã nhập dữ liệu thành công.");
    } catch (err) {
      setError("Không thể nhập dữ liệu. " + String(err));
    } finally {
      setIsWorking(false);
    }
  };

  return {
    file,
    records,
    columnMapping,
    previewErrors,
    isWorking,
    progress,
    statusMessage,
    error,
    result,
    isCheckingExisting,
    existingRowCount,
    isCheckingModalOpen,
    checkSteps,
    deviceAuditResult,
    deviceAuditArtifact,
    blockingDeviceIssueCount,
    closeCheckingModal,
    handleFileChange,
    startImport
  };
}
