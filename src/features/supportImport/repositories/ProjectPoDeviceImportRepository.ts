import { SPHttpClient, ISPHttpClientOptions } from "@microsoft/sp-http";
import type { IProjectPoDeviceAssignment } from "../models/IProjectPoImport";
import { projectDeviceSupportPeriodKey, normalizeSupportPeriodDate, type IProjectDeviceSupportPeriodInput } from "../services/ProjectDeviceSupportPeriodPolicy";

export interface IProjectPoDeviceImportRepository {
  assertSupportPeriodSchema?(): Promise<void>;
  getAssignments(projectId: number): Promise<readonly IProjectPoDeviceAssignment[]>;
  ensureAssignment(input: IProjectDeviceSupportPeriodInput): Promise<{ created: boolean; updated?: boolean }>;
}

interface IAssignmentItem { Id: number; ProjectId?: { Id?: number }; ProjectPOId?: { Id?: number; POCode?: string }; DeviceId?: { Id?: number }; IsActive?: boolean; SupportStartAt?: string; SupportEndAt?: string; ProjectPODeviceKey?: string; "@odata.etag"?: string; "odata.etag"?: string; }
class AssignmentWriteError extends Error {
  public constructor(public readonly status: number, public readonly duplicate: boolean) {
    super(status === 412 ? "Liên kết vừa được thay đổi. Vui lòng đối soát lại trước khi cập nhật." : "Không thể ghi quan hệ PO và thiết bị.");
    Object.setPrototypeOf(this, AssignmentWriteError.prototype);
  }
}

export class ProjectPoDeviceImportRepository implements IProjectPoDeviceImportRepository {
  private readonly pending = new Map<string, Promise<unknown>>();
  public constructor(
    private readonly client: SPHttpClient,
    private readonly siteUrl: string,
    private readonly listTitle: string = "TSS_ProjectPODevices",
  ) {}

  public async assertSupportPeriodSchema(): Promise<void> {
    const response = await this.client.get(`${this.siteUrl}/_api/web/lists/getbytitle('${this.listTitle}')/fields?$select=InternalName,TypeAsString,Required,Indexed,EnforceUniqueValues`, SPHttpClient.configurations.v1);
    if (!response.ok) throw new Error("Chưa kiểm tra được cấu trúc khoảng hỗ trợ. Hãy chạy migration trước khi nhập.");
    const fields = (await response.json()).value as Array<{ InternalName: string; TypeAsString: string; Required: boolean; Indexed: boolean; EnforceUniqueValues: boolean }>;
    const field = (name: string) => fields?.find(item => item.InternalName === name);
    if (field("ProjectId")?.TypeAsString !== "Lookup" || !field("ProjectId")?.Required || !field("ProjectId")?.Indexed
      || field("ProjectPOId")?.TypeAsString !== "Lookup" || field("ProjectPOId")?.Required
      || field("SupportStartAt")?.TypeAsString !== "DateTime" || field("SupportEndAt")?.TypeAsString !== "DateTime"
      || !field("ProjectPODeviceKey")?.EnforceUniqueValues) {
      throw new Error("Cấu trúc khoảng hỗ trợ chưa sẵn sàng. Hoàn tất migration Project–thiết bị trước khi nhập dữ liệu.");
    }
  }

  public async getAssignments(projectId: number): Promise<readonly IProjectPoDeviceAssignment[]> {
    const result: IProjectPoDeviceAssignment[] = [];
    let url: string | undefined = `${this.itemsUrl()}?$select=Id,ProjectId/Id,ProjectPOId/Id,ProjectPOId/POCode,DeviceId/Id,IsActive,SupportStartAt,SupportEndAt,ProjectPODeviceKey&$expand=ProjectId,ProjectPOId,DeviceId&$filter=ProjectId/Id eq ${projectId}&$top=500`;
    while (url) {
      const response = await this.client.get(url, SPHttpClient.configurations.v1);
      if (!response.ok) throw new Error("Không thể đọc quan hệ PO và thiết bị.");
      const body = await response.json() as { value?: IAssignmentItem[]; "@odata.nextLink"?: string };
      (body.value || []).forEach(item => result.push({
        id: item.Id,
        projectId: Number(item.ProjectId?.Id),
        projectPoId: item.ProjectPOId?.Id ? Number(item.ProjectPOId.Id) : undefined,
        supportStartAt: item.SupportStartAt || undefined,
        supportEndAt: item.SupportEndAt || undefined,
        key: item.ProjectPODeviceKey,
        poCode: String(item.ProjectPOId?.POCode || ""),
        deviceId: Number(item.DeviceId?.Id),
        isActive: item.IsActive !== false,
      }));
      url = body["@odata.nextLink"];
    }
    return result;
  }

  public async ensureAssignment(input: IProjectDeviceSupportPeriodInput): Promise<{ created: boolean; updated?: boolean }> {
    const key = projectDeviceSupportPeriodKey(input);
    const previous = this.pending.get(key) || Promise.resolve();
    const work = previous.catch(() => undefined).then(() => this.upsert(input, key));
    this.pending.set(key, work);
    try { return await work; } finally { if (this.pending.get(key) === work) this.pending.delete(key); }
  }

  private async upsert(input: IProjectDeviceSupportPeriodInput, key: string, collisionRetry = false): Promise<{ created: boolean; updated?: boolean }> {
    const literal = encodeURIComponent(key.replace(/'/g, "''"));
    const response = await this.client.get(`${this.itemsUrl()}?$select=Id,ProjectId/Id,ProjectPOId/Id,DeviceId/Id,SupportStartAt,SupportEndAt,IsActive&$expand=ProjectId,ProjectPOId,DeviceId&$filter=ProjectPODeviceKey eq '${literal}'&$top=1`, SPHttpClient.configurations.v1, { headers: { Accept: "application/json;odata.metadata=minimal" } });
    if (!response.ok) throw new Error("Không thể kiểm tra quan hệ PO và thiết bị.");
    const existing = ((await response.json() as { value?: IAssignmentItem[] }).value || [])[0];
    if (existing) {
      if (Number(existing.ProjectId?.Id) !== input.projectId || Number(existing.DeviceId?.Id) !== input.deviceId
        || Number(existing.ProjectPOId?.Id || 0) !== Number(input.projectPoId || 0)) throw new Error("Quan hệ PO và thiết bị không thuộc dự án yêu cầu.");
      const patch: Record<string, unknown> = {};
      if (existing.IsActive === false) patch.IsActive = true;
      if (input.projectPoId) {
        const start = normalizeSupportPeriodDate(input.supportStartAt);
        const end = normalizeSupportPeriodDate(input.supportEndAt);
        const resultingStart = start || normalizeSupportPeriodDate(existing.SupportStartAt);
        const resultingEnd = end || normalizeSupportPeriodDate(existing.SupportEndAt);
        if (resultingStart && resultingEnd && resultingStart > resultingEnd) throw new Error("Khoảng hỗ trợ sau cập nhật không hợp lệ.");
        if (start && start !== normalizeSupportPeriodDate(existing.SupportStartAt)) patch.SupportStartAt = start;
        if (end && end !== normalizeSupportPeriodDate(existing.SupportEndAt)) patch.SupportEndAt = end;
      }
      if (!Object.keys(patch).length) return { created: false, updated: false };
      const etag = existing["@odata.etag"] || existing["odata.etag"];
      if (!etag) throw new Error("Không xác định được phiên bản liên kết để cập nhật an toàn. Vui lòng đối soát lại.");
      await this.write(`${this.itemsUrl()}(${existing.Id})`, patch, true, etag);
      return { created: false, updated: true };
    }
    if (collisionRetry) throw new Error("Không đọc được liên kết vừa được tạo đồng thời. Vui lòng đối soát lại.");
    if (input.projectPoId) {
      const poResponse = await this.client.get(`${this.siteUrl}/_api/web/lists/getbytitle('TSS_ProjectPOs')/items(${input.projectPoId})?$select=Id,ProjectId/Id&$expand=ProjectId`, SPHttpClient.configurations.v1);
      if (!poResponse.ok || Number((await poResponse.json()).ProjectId?.Id) !== input.projectId) throw new Error("PO không thuộc dự án yêu cầu.");
    }
    try {
      await this.write(this.itemsUrl(), { ProjectIdId: input.projectId, ProjectPOIdId: input.projectPoId || null, DeviceIdId: input.deviceId, SupportStartAt: normalizeSupportPeriodDate(input.supportStartAt) || null, SupportEndAt: normalizeSupportPeriodDate(input.supportEndAt) || null, ProjectPODeviceKey: key, IsActive: true });
    } catch (error) {
      if (error instanceof AssignmentWriteError && error.duplicate) return this.upsert(input, key, true);
      throw error;
    }
    return { created: true };
  }

  private async write(url: string, payload: Record<string, unknown>, merge = false, etag?: string): Promise<void> {
    for (let attempt = 0; ; attempt++) {
    const response = await this.client.post(url, SPHttpClient.configurations.v1, {
      body: JSON.stringify(payload), ...(merge ? { headers: { "X-HTTP-Method": "MERGE", "IF-MATCH": etag! } } : {}),
    } as ISPHttpClientOptions);
    if (response.ok) return;
    if (response.status === 429 && attempt < 3) {
      const seconds = Number(response.headers?.get("Retry-After")) || 2 ** attempt;
      await new Promise(resolve => setTimeout(resolve, Math.min(30, Math.max(1, seconds)) * 1000));
      continue;
    }
    const text = await response.text();
    throw new AssignmentWriteError(response.status, response.status === 400 && /-2130575169|duplicate field value/i.test(text));
    }
  }

  private itemsUrl(): string { return `${this.siteUrl}/_api/web/lists/getbytitle('${this.listTitle}')/items`; }
}
