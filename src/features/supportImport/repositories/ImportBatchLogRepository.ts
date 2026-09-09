import { SPHttpClient, ISPHttpClientOptions } from "@microsoft/sp-http";
import type { IImportBatchLogEntry } from "../models/IImportBatchLog";

export interface IImportBatchAttachment {
  fileName: string;
  content: string;
  mimeType?: string;
}

export interface IImportBatchLogRepository {
  logBatch(entry: IImportBatchLogEntry, attachments?: readonly IImportBatchAttachment[]): Promise<void>;
}

const IMPORT_BATCHES_LIST = "TSS_ImportBatches";

export class ImportBatchLogRepository implements IImportBatchLogRepository {
  public constructor(private readonly spHttpClient: SPHttpClient, private readonly siteUrl: string) {}

  public async logBatch(entry: IImportBatchLogEntry, attachments: readonly IImportBatchAttachment[] = []): Promise<void> {
    const payload = {
      Title: this.buildBatchCode(entry.importedAt),
      FileName: entry.fileName,
      ImportedAt: entry.importedAt.toISOString(),
      ImportedByEmail: entry.importedByEmail,
      ImportedByName: entry.importedByName || "",
      TotalRows: entry.totalRows,
      NewRows: entry.newRows,
      SkippedRows: entry.skippedRows,
      FailedRows: entry.failedRows,
      ConflictRows: entry.conflictRows,
      Status: entry.status,
      ErrorSummary: entry.errorSummary || "",
    };
    const created = await this.post(this.itemsUrl(), payload);
    const itemId = Number((created as { Id?: unknown }).Id);
    if (attachments.length > 0 && (!Number.isInteger(itemId) || itemId <= 0)) {
      throw new Error("Không thể đính kèm dữ liệu vì SharePoint không trả về mã lần import.");
    }
    for (const attachment of attachments) {
      await this.uploadAttachment(itemId, attachment);
    }
  }

  private async uploadAttachment(itemId: number, attachment: IImportBatchAttachment): Promise<void> {
    const sanitizedFileName = attachment.fileName.replace(/'/g, "''");
    const url = `${this.itemUrl(itemId)}/AttachmentFiles/add(FileName='${sanitizedFileName}')`;
    const response = await this.spHttpClient.post(url, SPHttpClient.configurations.v1, {
      body: attachment.content,
      headers: { "Content-Type": attachment.mimeType || "text/csv" },
    } as ISPHttpClientOptions);
    if (!response.ok) {
      const text = await response.text();
      throw new Error(`Không thể đính kèm báo cáo chi tiết cho lần import. ${text}`);
    }
  }

  private buildBatchCode(importedAt: Date): string {
    const pad = (value: number): string => String(value).padStart(2, "0");
    return `IMP-${importedAt.getFullYear()}${pad(importedAt.getMonth() + 1)}${pad(importedAt.getDate())}-${pad(importedAt.getHours())}${pad(importedAt.getMinutes())}${pad(importedAt.getSeconds())}`;
  }

  private async post(url: string, payload: Record<string, unknown>): Promise<unknown> {
    const response = await this.spHttpClient.post(url, SPHttpClient.configurations.v1, { body: JSON.stringify(payload) } as ISPHttpClientOptions);
    if (!response.ok) {
      const text = await response.text();
      throw new Error(`Không thể ghi lịch sử import. ${text}`);
    }
    try {
      return await response.json();
    } catch (error) {
      if (error instanceof SyntaxError) return {};
      throw error;
    }
  }

  private itemsUrl(): string {
    return `${this.siteUrl}/_api/web/lists/getbytitle('${IMPORT_BATCHES_LIST}')/items`;
  }

  private itemUrl(id: number): string {
    return `${this.itemsUrl()}(${id})`;
  }
}
