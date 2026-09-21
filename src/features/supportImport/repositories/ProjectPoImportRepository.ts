import { SPHttpClient, ISPHttpClientOptions } from "@microsoft/sp-http";
import type { IProjectPoResolution } from "../models/IProjectPoImport";
import { projectPoKey } from "../services/ProjectPoImportPolicy";
import { normalizeProjectSharePointDate } from "../services/ProjectSharePointDate";

export interface IProjectPoImportInput {
  projectId: number;
  poCode: string;
  serviceStartDate: string;
  serviceEndDate: string;
}

export interface IProjectPoImportRepository {
  findOrCreate(input: IProjectPoImportInput): Promise<IProjectPoResolution>;
}

interface IProjectPoItem { Id: number; ProjectIdId?: number; POCode?: string; ServiceStartDate?: string; ServiceEndDate?: string; Status?: string; }

export class ProjectPoImportRepository implements IProjectPoImportRepository {
  public constructor(
    private readonly client: SPHttpClient,
    private readonly siteUrl: string,
    private readonly listTitle: string = "TSS_ProjectPOs",
  ) {}

  public async findOrCreate(input: IProjectPoImportInput): Promise<IProjectPoResolution> {
    const key = projectPoKey(input.projectId, input.poCode);
    const existing = await this.find(key);
    if (existing) return this.updateExisting(existing, input, key);
    const payload = {
      ProjectIdId: input.projectId,
      POCode: input.poCode.trim(),
      ProjectPOKey: key,
      ServiceStartDate: input.serviceStartDate || null,
      ServiceEndDate: input.serviceEndDate || null,
      Status: "Active",
    };
    const response = await this.client.post(this.itemsUrl(), SPHttpClient.configurations.v1, { body: JSON.stringify(payload) } as ISPHttpClientOptions);
    if (!response.ok) {
      // A concurrent import may have won the unique-key race. Re-read before surfacing the error.
      const raced = await this.find(key);
      if (raced) return this.updateExisting(raced, input, key);
      throw new Error(`Không thể tạo PO ${input.poCode} cho dự án.`);
    }
    const created = await response.json() as { Id?: number };
    if (!created.Id) throw new Error(`Không nhận được ID khi tạo PO ${input.poCode}.`);
    return { id: created.Id, conflicts: [], created: true, updated: false };
  }

  private async updateExisting(item: IProjectPoItem, input: IProjectPoImportInput, key: string): Promise<IProjectPoResolution> {
    const conflicts: IProjectPoResolution["conflicts"] = [];
    const patch: Record<string, unknown> = {};
    ([
      ["ServiceStartDate", "Ngày bắt đầu PO", input.serviceStartDate],
      ["ServiceEndDate", "Ngày kết thúc PO", input.serviceEndDate],
    ] as const).forEach(([field, label, incoming]) => {
      if (!incoming) return;
      const current = String(item[field] || "");
      if (!current) patch[field] = incoming;
      else if (normalizeProjectSharePointDate(current) !== normalizeProjectSharePointDate(incoming)) {
        conflicts.push({ field: label, existingValue: current, importValue: incoming });
      }
    });
    if (item.Status !== "Active") patch.Status = "Active";
    if (Object.keys(patch).length) {
      const response = await this.client.post(`${this.itemsUrl()}(${item.Id})`, SPHttpClient.configurations.v1, {
        body: JSON.stringify(patch), headers: { "X-HTTP-Method": "MERGE", "IF-MATCH": "*" },
      } as ISPHttpClientOptions);
      if (!response.ok) throw new Error(`Không thể cập nhật PO ${input.poCode} cho dự án.`);
    }
    return { id: item.Id, conflicts, created: false, updated: Object.keys(patch).length > 0 };
  }

  private async find(key: string): Promise<IProjectPoItem | undefined> {
    const literal = encodeURIComponent(key.replace(/'/g, "''"));
    const url = `${this.itemsUrl()}?$select=Id,ProjectIdId,POCode,ServiceStartDate,ServiceEndDate,Status&$filter=ProjectPOKey eq '${literal}'&$top=1`;
    const response = await this.client.get(url, SPHttpClient.configurations.v1);
    if (!response.ok) throw new Error("Không thể đọc danh sách PO dự án.");
    const body = await response.json() as { value?: IProjectPoItem[] };
    return body.value?.[0];
  }

  private itemsUrl(): string { return `${this.siteUrl}/_api/web/lists/getbytitle('${this.listTitle}')/items`; }
}
