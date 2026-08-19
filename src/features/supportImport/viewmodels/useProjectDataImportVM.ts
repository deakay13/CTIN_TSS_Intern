import * as React from "react";
import { ProjectDataParser, IParsedProjectRecord, IColumnMapping } from "../services/ProjectDataParser";
import { ProjectDataImportService, IProjectDataImportResult } from "../services/ProjectDataImportService";
import { SPHttpClient } from "@microsoft/sp-http";
import { ProjectDataImportRepository } from "../repositories/ProjectDataImportRepository";

export interface IProjectDataImportVMOptions {
  spHttpClient: SPHttpClient;
  siteUrl: string;
}

export interface IProjectDataRowPreview { sourceRow: number; message: string; }

const MAX_IMPORT_FILE_SIZE_BYTES = 10 * 1024 * 1024;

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

  const repositoryRef = React.useRef<ProjectDataImportRepository | null>(null);
  const getRepository = (): ProjectDataImportRepository => {
    if (!repositoryRef.current) repositoryRef.current = new ProjectDataImportRepository(options.spHttpClient, options.siteUrl);
    return repositoryRef.current;
  };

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
    setStatusMessage("Đang đọc tập tin...");
    try {
      const [parsed, mapping] = await Promise.all([
        ProjectDataParser.parse(selectedFile),
        ProjectDataParser.detectColumnMapping(selectedFile),
      ]);
      const rowErrors: IProjectDataRowPreview[] = [];
      parsed.forEach(record => {
        const errors = ProjectDataParser.getValidationErrors(record);
        if (errors.length === 0) return;
        const sourceRow = record.sourceRow || 0;
        rowErrors.push({ sourceRow, message: errors.join(" ") });
        console.warn(JSON.stringify({ event: "project-data-import-validation", sourceRow, errors, record }));
      });
      setRecords(parsed);
      setColumnMapping(mapping);
      setPreviewErrors(rowErrors);
      setStatusMessage(`Đã tìm thấy ${parsed.length} dòng dữ liệu, ${rowErrors.length} dòng có lỗi. Kiểm tra ánh xạ cột bên dưới trước khi import.`);
      checkExistingRows(parsed);
    } catch (err) {
      setError("Không thể đọc tập tin. " + String(err));
    } finally {
      setIsWorking(false);
    }
  };

  const checkExistingRows = async (parsed: IParsedProjectRecord[]): Promise<void> => {
    setIsCheckingExisting(true);
    try {
      const existingSerials = await getRepository().getExistingSerialNumbers();
      const count = parsed.filter(record => {
        const serial = record.serialNumber.trim().toLowerCase();
        return !!serial && existingSerials.has(serial);
      }).length;
      setExistingRowCount(count);
    } catch (err) {
      console.warn(JSON.stringify({ event: "project-data-import-existing-check-failed", error: String(err) }));
    } finally {
      setIsCheckingExisting(false);
    }
  };

  const startImport = async () => {
    if (!records.length) return;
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
    handleFileChange,
    startImport
  };
}
