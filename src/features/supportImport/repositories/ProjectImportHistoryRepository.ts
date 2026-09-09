import { SPHttpClient } from "@microsoft/sp-http";
import type { IProjectImportHistoryEntry, IProjectImportHistoryPage, IProjectImportSnapshot } from "../models/IProjectImportHistory";
import type { ImportBatchLogStatus } from "../models/IImportBatchLog";
import { parseProjectImportSnapshot, PROJECT_IMPORT_SNAPSHOT_FILE_NAME } from "../services/ProjectImportSnapshot";

export interface IProjectImportHistoryRepository {
  list(nextLink?: string): Promise<IProjectImportHistoryPage>;
  read(id: number): Promise<IProjectImportSnapshot | null>;
}

interface IAttachmentRow { FileName?: unknown; }
interface IHistoryRow {
  Id?: unknown; Title?: unknown; FileName?: unknown; ImportedAt?: unknown; ImportedByName?: unknown;
  ImportedByEmail?: unknown; TotalRows?: unknown; NewRows?: unknown; SkippedRows?: unknown;
  FailedRows?: unknown; ConflictRows?: unknown; Status?: unknown; AttachmentFiles?: IAttachmentRow[] | { results?: IAttachmentRow[] };
}
interface IHistoryResponse { value?: IHistoryRow[]; "@odata.nextLink"?: string; d?: { results?: IHistoryRow[]; __next?: string }; }

const LIST_TITLE = "TSS_ImportBatches";
const SELECT_FIELDS = ["Id", "Title", "FileName", "ImportedAt", "ImportedByName", "ImportedByEmail", "TotalRows", "NewRows", "SkippedRows", "FailedRows", "ConflictRows", "Status", "AttachmentFiles/FileName"];
const STATUSES: readonly ImportBatchLogStatus[] = ["Completed", "PartiallyFailed", "Failed"];
const FIXED_QUERY: Readonly<Record<string, string>> = {
  "$select": SELECT_FIELDS.join(","), "$expand": "AttachmentFiles", "$orderby": "ImportedAt desc", "$top": "50",
};

export class ProjectImportHistoryRepository implements IProjectImportHistoryRepository {
  private readonly root: string;
  public constructor(private readonly spHttpClient: SPHttpClient, siteUrl: string) { this.root = siteUrl.replace(/\/$/, ""); }

  public async list(nextLink?: string): Promise<IProjectImportHistoryPage> {
    const url = nextLink ? this.validateNextLink(nextLink) : this.buildListUrl();
    const response = await this.spHttpClient.get(url, SPHttpClient.configurations.v1);
    if (!response.ok) throw new Error(`Không thể đọc lịch sử import. Mã lỗi ${response.status}. ${(await response.text()).trim()}`.trim());
    const body = await response.json() as IHistoryResponse;
    const rows = body.value || body.d?.results || [];
    const rawNextLink = body["@odata.nextLink"] || body.d?.__next;
    return { items: rows.map(row => this.map(row)), ...(rawNextLink ? { nextLink: this.validateNextLink(rawNextLink) } : {}) };
  }

  public async read(id: number): Promise<IProjectImportSnapshot | null> {
    if (!Number.isInteger(id) || id <= 0) throw new Error("Mã lần import không hợp lệ.");
    const fileName = PROJECT_IMPORT_SNAPSHOT_FILE_NAME.replace(/'/g, "''");
    const url = `${this.itemsUrl()}(${id})/AttachmentFiles('${fileName}')/$value`;
    const response = await this.spHttpClient.get(url, SPHttpClient.configurations.v1);
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`Không thể đọc dữ liệu lịch sử import. Mã lỗi ${response.status}. ${(await response.text()).trim()}`.trim());
    return parseProjectImportSnapshot(await response.text());
  }

  private map(row: IHistoryRow): IProjectImportHistoryEntry {
    const status = this.text(row.Status) as ImportBatchLogStatus;
    if (STATUSES.indexOf(status) < 0) throw new Error("Lịch sử import có trạng thái không hợp lệ.");
    const id = Number(row.Id);
    if (!Number.isInteger(id) || id <= 0) throw new Error("Lịch sử import có mã không hợp lệ.");
    return {
      id, code: this.text(row.Title), fileName: this.text(row.FileName), importedAt: this.importedAt(row.ImportedAt),
      importedByName: this.text(row.ImportedByName), importedByEmail: this.text(row.ImportedByEmail),
      totalRows: this.count(row.TotalRows, "TotalRows"), newRows: this.count(row.NewRows, "NewRows"),
      skippedRows: this.count(row.SkippedRows, "SkippedRows"), failedRows: this.count(row.FailedRows, "FailedRows"),
      conflictRows: this.count(row.ConflictRows, "ConflictRows"), status,
      hasSnapshot: this.attachments(row.AttachmentFiles).some(file => this.text(file.FileName).toLowerCase() === PROJECT_IMPORT_SNAPSHOT_FILE_NAME),
    };
  }

  private validateNextLink(value: string): string {
    let candidate: URL;
    let site: URL;
    try { candidate = new URL(value); site = new URL(this.root); } catch (_) { throw new Error("Liên kết trang lịch sử import không hợp lệ."); }
    const expectedPath = `${site.pathname.replace(/\/$/, "")}/_api/web/lists/getbytitle('${LIST_TITLE}')/items`.toLowerCase();
    if (candidate.origin !== site.origin || candidate.pathname.toLowerCase() !== expectedPath || candidate.username || candidate.password
      || candidate.hash) {
      throw new Error("Liên kết trang lịch sử import không hợp lệ.");
    }
    const allowed = new Set([...Object.keys(FIXED_QUERY), "$skiptoken"]);
    const keys: string[] = [];
    candidate.searchParams.forEach((_, key) => { if (keys.indexOf(key) < 0) keys.push(key); });
    for (const key of keys) {
      const values = candidate.searchParams.getAll(key);
      const expected = FIXED_QUERY[key];
      if (!allowed.has(key) || values.length !== 1 || (expected !== undefined && values[0] !== expected)) {
        throw new Error("Liên kết trang lịch sử import không hợp lệ.");
      }
    }
    const pagingTokens = candidate.searchParams.getAll("$skiptoken");
    if (pagingTokens.length !== 1 || pagingTokens[0].trim() === "") throw new Error("Liên kết trang lịch sử import không hợp lệ.");
    return this.buildListUrl(pagingTokens[0]);
  }
  private buildListUrl(skipToken?: string): string {
    const query = Object.keys(FIXED_QUERY).map(key => `${key}=${FIXED_QUERY[key]}`).join("&");
    return `${this.itemsUrl()}?${query}${skipToken === undefined ? "" : `&$skiptoken=${encodeURIComponent(skipToken)}`}`;
  }
  private itemsUrl(): string { return `${this.root}/_api/web/lists/getbytitle('${LIST_TITLE}')/items`; }
  private attachments(value: IHistoryRow["AttachmentFiles"]): IAttachmentRow[] {
    return Array.isArray(value) ? value : value?.results || [];
  }
  private text(value: unknown): string { return value === undefined || value === null ? "" : String(value).trim(); }
  private count(value: unknown, field: string): number {
    if (typeof value !== "number" || !Number.isInteger(value) || value < 0) {
      throw new Error(`Lịch sử import có giá trị ${field} không hợp lệ.`);
    }
    return value;
  }
  private importedAt(value: unknown): string {
    const text = this.text(value);
    const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.exec(text);
    if (!match || !this.isCalendarTimestamp(match) || isNaN(new Date(text).getTime())) {
      throw new Error("Lịch sử import có thời điểm ImportedAt không hợp lệ.");
    }
    return text;
  }
  private isCalendarTimestamp(match: RegExpExecArray): boolean {
    const [year, month, day, hour, minute, second] = match.slice(1, 7).map(Number);
    const date = new Date(Date.UTC(year, month - 1, day, hour, minute, second));
    return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
      && date.getUTCHours() === hour && date.getUTCMinutes() === minute && date.getUTCSeconds() === second;
  }
}
