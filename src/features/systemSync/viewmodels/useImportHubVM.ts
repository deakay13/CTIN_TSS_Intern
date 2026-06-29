import * as React from "react";
import { WebPartContext } from "@microsoft/sp-webpart-base";
import { useToast } from "../../../core/ui";
import ExcelParserService from "../services/ExcelParserService";
import SyncExecutionService, { ISyncSummary } from "../services/SyncExecutionService";
import ExcelExportBackupService from "../services/ExcelExportBackupService";
import { IExcelParseResult, IRawProjectSync, IRawWorklogSync } from "../models/ISyncData";
import DepartmentRepository, { SRMRole } from "../../../core/repositories/DepartmentRepository";

export const useImportHubVM = (context: WebPartContext, currentUserEmail: string) => {
  const toast = useToast();
  
  const parserRef = React.useRef(new ExcelParserService());
  const syncExecRef = React.useRef(new SyncExecutionService(context));
  const backupExporterRef = React.useRef(new ExcelExportBackupService(context));

  // ── States ────────────────────────────────────────────────────────────────
  const [role, setRole] = React.useState<SRMRole | null>(null);
  const [loadingRole, setLoadingRole] = React.useState(true);
  const [selectedFiles, setSelectedFiles] = React.useState<File[]>([]);
  const [parsing, setParsing] = React.useState(false);
  const [syncing, setSyncing] = React.useState(false);
  const [exporting, setExporting] = React.useState(false);
  const [parseResults, setParseResults] = React.useState<IExcelParseResult[]>([]);
  const [syncSummary, setSyncSummary] = React.useState<ISyncSummary | null>(null);
  
  const [progressPercent, setProgressPercent] = React.useState(0);
  const [progressMessage, setProgressMessage] = React.useState("");
  const [logs, setLogs] = React.useState<string[]>([]);

  React.useEffect(() => {
    let isMounted = true;
    const deptRepo = new DepartmentRepository(context);
    deptRepo.getUserSRMRole(currentUserEmail)
      .then((userRole) => {
        if (isMounted) {
          setRole(userRole);
          setLoadingRole(false);
        }
      })
      .catch((err) => {
        console.error("Lỗi xác minh quyền Import Hub:", err);
        if (isMounted) setLoadingRole(false);
      });
    return () => {
      isMounted = false;
    };
  }, [context, currentUserEmail]);

  // ── Handlers ──────────────────────────────────────────────────────────────
  
  const handleFilesSelected = (files: FileList): void => {
    const fileList: File[] = [];
    for (let i = 0; i < files.length; i++) {
      const file = files.item(i);
      if (file && (file.name.endsWith(".xlsx") || file.name.endsWith(".xls"))) {
        fileList.push(file);
      }
    }
    
    if (fileList.length === 0) {
      toast.error("Vui lòng chỉ chọn các file Excel (.xlsx, .xls)");
      return;
    }

    setSelectedFiles(fileList);
    setParseResults([]);
    setSyncSummary(null);
    setLogs([]);
    setProgressPercent(0);
    setProgressMessage("");
  };

  const parseFiles = async (): Promise<void> => {
    if (selectedFiles.length === 0) {
      toast.warning("Chưa chọn file nào để phân tích.");
      return;
    }

    setParsing(true);
    setProgressPercent(10);
    setProgressMessage("Đang đọc và phân tích cấu trúc các file Excel...");
    setLogs(["[Parser] Bắt đầu phân tích các file Excel..."]);

    const results: IExcelParseResult[] = [];
    try {
      const step = 80 / selectedFiles.length;
      let currentProgress = 10;

      for (let i = 0; i < selectedFiles.length; i++) {
        const file = selectedFiles[i];
        setLogs(prev => [...prev, `[Parser] Đang xử lý file: ${file.name}...`]);
        
        const res = await parserRef.current.parseFile(file);
        results.push(res);

        currentProgress += step;
        setProgressPercent(Math.round(currentProgress));

        if (res.errors.length > 0) {
          setLogs(prev => [
            ...prev,
            `[Parser] [Lỗi] File "${file.name}" có lỗi:`,
            ...res.errors.map(e => `  - ${e}`)
          ]);
        } else {
          setLogs(prev => [
            ...prev,
            `[Parser] File "${file.name}" hoàn thành: Bóc tách được ${res.projects.length} dự án và ${res.worklogs.length} dòng worklog.`
          ]);
        }
      }

      setParseResults(results);
      setProgressPercent(100);
      setProgressMessage("Phân tích dữ liệu hoàn tất!");
      toast.success("Đã phân tích xong dữ liệu các file!");
    } catch (err) {
      const errMsg = err.message || err;
      setLogs(prev => [...prev, `[Parser] [Lỗi hệ thống] ${errMsg}`]);
      toast.error("Lỗi trong quá trình phân tích file.");
    } finally {
      setParsing(false);
    }
  };

  const runSync = async (): Promise<void> => {
    if (parseResults.length === 0) {
      toast.warning("Vui lòng thực hiện Phân tích file trước khi đồng bộ.");
      return;
    }

    setSyncing(true);
    setProgressPercent(0);
    setProgressMessage("Khởi động tiến trình đồng bộ...");
    setLogs(prev => [...prev, "[Sync] Bắt đầu đẩy dữ liệu lên SharePoint..."]);

    // Gom dữ liệu của tất cả các file
    const allProjects: IRawProjectSync[] = [];
    const allWorklogs: IRawWorklogSync[] = [];

    // Lọc trùng dự án theo code
    const projectCodesSet = new Set<string>();

    parseResults.forEach(res => {
      res.projects.forEach(p => {
        if (!projectCodesSet.has(p.code.toLowerCase())) {
          projectCodesSet.add(p.code.toLowerCase());
          allProjects.push(p);
        }
      });
      allWorklogs.push(...res.worklogs);
    });

    try {
      const summary = await syncExecRef.current.executeSync(
        allProjects,
        allWorklogs,
        (msg, percent) => {
          setProgressMessage(msg);
          setProgressPercent(percent);
          setLogs(prev => [...prev, `[Sync] ${msg}`]);
        }
      );

      setSyncSummary(summary);

      if (summary.errors.length > 0) {
        setLogs(prev => [
          ...prev,
          `[Sync] Đồng bộ kết thúc với ${summary.errors.length} cảnh báo/lỗi:`,
          ...summary.errors.map(e => `  - ${e}`)
        ]);
        toast.warning("Đồng bộ hoàn thành nhưng có một số lỗi.");
      } else {
        setLogs(prev => [...prev, "[Sync] Đồng bộ hoàn thành thành công 100%!"]);
        toast.success("Đồng bộ dữ liệu thành công!");
      }
    } catch (err) {
      const errMsg = err.message || err;
      setLogs(prev => [...prev, `[Sync] [Lỗi hệ thống] ${errMsg}`]);
      toast.error("Đồng bộ thất bại do lỗi hệ thống.");
    } finally {
      setSyncing(false);
    }
  };

  const exportBackup = async (): Promise<void> => {
    setExporting(true);
    setProgressPercent(0);
    setProgressMessage("Khởi động tiến trình xuất dữ liệu dự phòng...");
    setLogs(["[Backup] Bắt đầu tiến trình sao lưu toàn bộ dữ liệu..."]);
    try {
      await backupExporterRef.current.exportBackup((msg, percent) => {
        setProgressMessage(msg);
        setProgressPercent(percent);
        setLogs(prev => [...prev, `[Backup] ${msg}`]);
      });
    } catch (err: any) {
      const errMsg = err.message || err;
      setLogs(prev => [...prev, `[Backup] [Lỗi hệ thống] ${errMsg}`]);
      toast.error("Xuất dữ liệu dự phòng thất bại.");
    } finally {
      setExporting(false);
    }
  };

  const removeFile = (idx: number): void => {
    const updated = selectedFiles.filter((_, i) => i !== idx);
    setSelectedFiles(updated);
    if (updated.length === 0) {
      clear();
    } else {
      setParseResults([]);
      setSyncSummary(null);
      setLogs([]);
      setProgressPercent(0);
      setProgressMessage("");
    }
  };

  const clear = (): void => {
    setSelectedFiles([]);
    setParseResults([]);
    setSyncSummary(null);
    setLogs([]);
    setProgressPercent(0);
    setProgressMessage("");
  };

  // ── Computeds ─────────────────────────────────────────────────────────────
  const totalParsedProjects = parseResults.reduce((sum, r) => sum + r.projects.length, 0);
  const totalParsedWorklogs = parseResults.reduce((sum, r) => sum + r.worklogs.length, 0);
  const hasParseErrors = parseResults.some(r => r.errors.length > 0);

  return {
    role,
    loadingRole,
    selectedFiles,
    parsing,
    syncing,
    exporting,
    parseResults,
    syncSummary,
    progressPercent,
    progressMessage,
    logs,
    totalParsedProjects,
    totalParsedWorklogs,
    hasParseErrors,
    handleFilesSelected,
    parseFiles,
    runSync,
    exportBackup,
    removeFile,
    clear
  };
};
