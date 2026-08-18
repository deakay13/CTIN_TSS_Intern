import * as React from "react";
import { ProjectDataParser, IParsedProjectRecord } from "../services/ProjectDataParser";
import { ProjectDataImportService } from "../services/ProjectDataImportService";
import { SPHttpClient } from "@microsoft/sp-http";

export interface IProjectDataImportVMOptions {
  spHttpClient: SPHttpClient;
  siteUrl: string;
}

export function useProjectDataImportVM(options: IProjectDataImportVMOptions) {
  const [file, setFile] = React.useState<File | null>(null);
  const [records, setRecords] = React.useState<IParsedProjectRecord[]>([]);
  const [isWorking, setIsWorking] = React.useState(false);
  const [progress, setProgress] = React.useState(0);
  const [statusMessage, setStatusMessage] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);

  const handleFileChange = async (selectedFile: File) => {
    setFile(selectedFile);
    setIsWorking(true);
    setError(null);
    setStatusMessage("Parsing file...");
    try {
      const parsed = await ProjectDataParser.parseCSV(selectedFile);
      setRecords(parsed);
      setStatusMessage(`Found ${parsed.length} records. Ready to import.`);
    } catch (err) {
      setError("Failed to parse file. " + String(err));
    } finally {
      setIsWorking(false);
    }
  };

  const startImport = async () => {
    if (!records.length) return;
    setIsWorking(true);
    setError(null);
    setProgress(0);

    const service = new ProjectDataImportService(options.spHttpClient, options.siteUrl);
    
    try {
      await service.importData(records, (msg, pct) => {
        setStatusMessage(msg);
        setProgress(pct);
      });
      setStatusMessage("Import completely finished.");
    } catch (err) {
      setError("Import failed: " + String(err));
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
    handleFileChange,
    startImport
  };
}
