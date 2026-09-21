import type { IImportBatchLogEntry, ImportBatchLogStatus } from "../models/IImportBatchLog";
import type { IProjectImportHistoryPage, IProjectImportHistoryService, IProjectImportSaveInput, IProjectImportSnapshot } from "../models/IProjectImportHistory";
import type { IImportBatchAttachment, IImportBatchLogRepository } from "../repositories/ImportBatchLogRepository";
import type { IProjectImportHistoryRepository } from "../repositories/ProjectImportHistoryRepository";
import { buildImportBatchIssuesCsv } from "./ImportBatchIssuesCsvBuilder";
import { createProjectImportSnapshot, PROJECT_IMPORT_SNAPSHOT_FILE_NAME, serializeProjectImportSnapshot } from "./ProjectImportSnapshot";
import { PROJECT_PO_IMPORT_SUMMARY_FILE_NAME, serializeProjectPoImportSummary } from "./ProjectPoImportSummary";

export class ProjectImportHistoryService implements IProjectImportHistoryService {
  public constructor(
    private readonly logRepository: IImportBatchLogRepository,
    private readonly historyRepository: IProjectImportHistoryRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}

  public list(nextLink?: string): Promise<IProjectImportHistoryPage> { return this.historyRepository.list(nextLink); }
  public read(id: number): Promise<IProjectImportSnapshot | null> { return this.historyRepository.read(id); }

  public async save(input: IProjectImportSaveInput): Promise<void> {
    const capturedAt = this.now();
    if (isNaN(capturedAt.getTime())) throw new Error("Thời điểm lưu lịch sử import không hợp lệ.");
    const snapshot = createProjectImportSnapshot(input, capturedAt);
    const attachments: IImportBatchAttachment[] = [{
      fileName: PROJECT_IMPORT_SNAPSHOT_FILE_NAME,
      content: serializeProjectImportSnapshot(snapshot),
      mimeType: "application/json",
    }];
    if (input.result) attachments.push({
      fileName: PROJECT_PO_IMPORT_SUMMARY_FILE_NAME,
      content: serializeProjectPoImportSummary(input.result),
      mimeType: "application/json",
    });
    if (input.result && (input.result.failedRows.length > 0 || input.result.conflicts.length > 0)) {
      attachments.push({
        fileName: "chi-tiet-loi.csv",
        content: buildImportBatchIssuesCsv(input.result.failedRows, input.result.conflicts),
        mimeType: "text/csv",
      });
    }
    await this.logRepository.logBatch(this.toLogEntry(input, capturedAt), attachments);
  }

  private toLogEntry(input: IProjectImportSaveInput, importedAt: Date): IImportBatchLogEntry {
    const result = input.result;
    const status: ImportBatchLogStatus = input.errorMessage !== undefined ? "Failed"
      : result && result.failedRows.length > 0 ? "PartiallyFailed" : "Completed";
    return {
      fileName: input.fileName, importedAt,
      importedByEmail: input.currentUser?.email || "", importedByName: input.currentUser?.displayName,
      totalRows: input.records.length, newRows: result?.importedRows || 0, skippedRows: result?.skippedRows || 0,
      failedRows: result?.failedRows.length || 0, conflictRows: result?.conflicts.length || 0,
      status, errorSummary: [input.errorMessage, input.heldRows?.length
        ? `Tạm giữ ${input.heldRows.length.toLocaleString("vi-VN")} dòng thuộc nhóm dự án cần xử lý; các dòng này chưa được nhập.`
        : undefined].filter(Boolean).join("\n") || input.errorMessage,
    };
  }
}
