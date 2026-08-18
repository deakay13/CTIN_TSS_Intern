import * as React from "react";
import { ProjectDataParser, IParsedProjectRecord } from "../services/ProjectDataParser";
import { ProjectDataImportService, IProjectDataImportResult } from "../services/ProjectDataImportService";
import { SPHttpClient } from "@microsoft/sp-http";
import { ProjectDataImportRepository } from "../repositories/ProjectDataImportRepository";

export interface IProjectDataImportVMOptions {
  spHttpClient: SPHttpClient;
  siteUrl: string;
}

const MAX_IMPORT_FILE_SIZE_BYTES = 10 * 1024 * 1024;

export function useProjectDataImportVM(options: IProjectDataImportVMOptions) {
  const [file, setFile] = React.useState<File | null>(null);
  const [records, setRecords] = React.useState<IParsedProjectRecord[]>([]);
  const [isWorking, setIsWorking] = React.useState(false);
  const [progress, setProgress] = React.useState(0);
  const [statusMessage, setStatusMessage] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [result, setResult] = React.useState<IProjectDataImportResult | null>(null);

  const handleFileChange = async (selectedFile: File) => {
    if (selectedFile.size > MAX_IMPORT_FILE_SIZE_BYTES) {
      setError("Tập tin vượt quá dung lượng tối đa 10 MB.");
      return;
    }
    setFile(selectedFile);
    setIsWorking(true);
    setError(null);
    setResult(null);
    setStatusMessage("Đang đọc tập tin...");
    try {
      const parsed = await ProjectDataParser.parse(selectedFile);
      setRecords(parsed);
      setStatusMessage(`Đã tìm thấy ${parsed.length} dòng dữ liệu. Sẵn sàng nhập.`);
    } catch (err) {
      setError("Không thể đọc tập tin. " + String(err));
    } finally {
      setIsWorking(false);
    }
  };

  const startImport = async () => {
    if (!records.length) return;
    setIsWorking(true);
    setError(null);
    setProgress(0);
    setResult(null);

    const repository = new ProjectDataImportRepository(options.spHttpClient, options.siteUrl);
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
    isWorking,
    progress,
    statusMessage,
    error,
    result,
    handleFileChange,
    startImport
  };
}
