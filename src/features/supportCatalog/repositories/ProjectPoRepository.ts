import { SPHttpClient, ISPHttpClientOptions } from "@microsoft/sp-http";
import type { IProjectPo, IProjectPoDraft, IProjectDeviceSupportPeriod } from "../models/IProjectPo";

interface IPoRow { Id: number; ProjectId?: { Id?: number }; POCode?: string; ServiceStartDate?: string; ServiceEndDate?: string; Status?: string; }
interface ILinkRow { Id: number; ProjectId?: { Id?: number }; ProjectPOId?: { Id?: number; POCode?: string }; DeviceId?: { Id?: number; SerialNumberNormalized?: string }; IsActive?: boolean; SupportStartAt?: string; SupportEndAt?: string; }

export class ProjectPoRepository {
  public constructor(
    private readonly client: SPHttpClient,
    private readonly siteUrl: string,
    private readonly poList = "TSS_ProjectPOs",
    private readonly linkList = "TSS_ProjectPODevices",
  ) {}

  public async listForProject(projectId: number): Promise<IProjectPo[]> {
    const pos = await this.getAll<IPoRow>(`${this.items(this.poList)}?$select=Id,ProjectId/Id,POCode,ServiceStartDate,ServiceEndDate,Status&$expand=ProjectId&$filter=ProjectId/Id eq ${projectId}&$top=500`);
    const links = await this.getAll<ILinkRow>(`${this.items(this.linkList)}?$select=Id,ProjectId/Id,ProjectPOId/Id,DeviceId/Id,IsActive&$expand=ProjectId,ProjectPOId,DeviceId&$filter=ProjectId/Id eq ${projectId}&$top=500`);
    return pos.map(item => ({
      id: item.Id, projectId: Number(item.ProjectId?.Id), poCode: String(item.POCode || ""),
      serviceStartAt: String(item.ServiceStartDate || ""), serviceEndAt: String(item.ServiceEndDate || ""),
      status: item.Status === "Inactive" ? "Inactive" : "Active",
      deviceCount: links.filter(link => link.IsActive !== false && Number(link.ProjectPOId?.Id) === item.Id).length,
    }));
  }

  public async save(projectId: number, draft: IProjectPoDraft, id?: number): Promise<IProjectPo> {
    const payload = { ProjectIdId: projectId, POCode: draft.poCode.trim(), ProjectPOKey: `${projectId}|${draft.poCode.trim().toLocaleLowerCase()}`, ServiceStartDate: draft.serviceStartAt || null, ServiceEndDate: draft.serviceEndAt || null, Status: draft.status };
    const url = id ? `${this.items(this.poList)}(${id})` : this.items(this.poList);
    const response = await this.client.post(url, SPHttpClient.configurations.v1, { body: JSON.stringify(payload), ...(id ? { headers: { "X-HTTP-Method": "MERGE", "IF-MATCH": "*" } } : {}) } as ISPHttpClientOptions);
    if (!response.ok) throw new Error("Không thể lưu PO của dự án.");
    const body = id ? { Id: id } : await response.json() as { Id?: number };
    if (!body.Id) throw new Error("Không nhận được ID của PO dự án.");
    return { id: body.Id, projectId, poCode: payload.POCode, serviceStartAt: draft.serviceStartAt, serviceEndAt: draft.serviceEndAt, status: draft.status, deviceCount: 0 };
  }

  public async getActiveAssignments(projectId: number): Promise<Array<{ id: number; projectPoId: number; deviceId: number }>> {
    const rows = await this.getAll<ILinkRow>(`${this.items(this.linkList)}?$select=Id,ProjectId/Id,ProjectPOId/Id,DeviceId/Id,IsActive&$expand=ProjectId,ProjectPOId,DeviceId&$filter=ProjectId/Id eq ${projectId}&$top=500`);
    return rows.filter(row => row.IsActive !== false).map(row => ({ id: row.Id, projectPoId: Number(row.ProjectPOId?.Id), deviceId: Number(row.DeviceId?.Id) }));
  }

  public async ensureAssignment(projectPoId: number, deviceId: number): Promise<void> {
    const key = `${projectPoId}|${deviceId}`;
    const poResponse = await this.client.get(`${this.items(this.poList)}(${projectPoId})?$select=Id,ProjectId/Id&$expand=ProjectId`, SPHttpClient.configurations.v1);
    if (!poResponse.ok) throw new Error("Không thể xác minh dự án của PO.");
    const projectId = Number((await poResponse.json()).ProjectId?.Id);
    if (!projectId) throw new Error("PO chưa có dự án.");
    const response = await this.client.post(this.items(this.linkList), SPHttpClient.configurations.v1, { body: JSON.stringify({ ProjectIdId: projectId, ProjectPOIdId: projectPoId, DeviceIdId: deviceId, ProjectPODeviceKey: key, IsActive: true }) } as ISPHttpClientOptions);
    if (!response.ok) throw new Error("Không thể gắn thiết bị vào PO.");
  }

  public async listSupportPeriods(projectId: number): Promise<IProjectDeviceSupportPeriod[]> {
    const rows = await this.getAll<ILinkRow>(`${this.items(this.linkList)}?$select=Id,ProjectId/Id,ProjectPOId/Id,ProjectPOId/POCode,DeviceId/Id,DeviceId/SerialNumberNormalized,SupportStartAt,SupportEndAt,IsActive&$expand=ProjectId,ProjectPOId,DeviceId&$filter=ProjectId/Id eq ${projectId}&$top=500`);
    return rows.filter(row => row.IsActive !== false).map(row => ({ id: row.Id, projectId: Number(row.ProjectId?.Id), projectPoId: row.ProjectPOId?.Id, poCode: row.ProjectPOId?.POCode || "", deviceId: Number(row.DeviceId?.Id), serialNumber: row.DeviceId?.SerialNumberNormalized || "", supportStartAt: row.SupportStartAt, supportEndAt: row.SupportEndAt }));
  }

  public async listLegacyDevicePeriods(projectId: number): Promise<IProjectDeviceSupportPeriod[]> {
    const response = await this.client.get(`${this.items("TSS_Projects")}(${projectId})?$select=Id,DeviceId/Id,DeviceId/SerialNumberNormalized,DeviceId/SupportStartAt,DeviceId/SupportEndAt&$expand=DeviceId`, SPHttpClient.configurations.v1);
    if (!response.ok) throw new Error("Không thể đọc ngày hỗ trợ thiết bị cũ của dự án.");
    type Device = { Id: number; SerialNumberNormalized?: string; SupportStartAt?: string; SupportEndAt?: string };
    const body = await response.json() as { DeviceId?: Device[] | { results?: Device[] } };
    const devices = Array.isArray(body.DeviceId) ? body.DeviceId : body.DeviceId?.results || [];
    return devices.map(device => ({ id: -device.Id, projectId, deviceId: device.Id, serialNumber: device.SerialNumberNormalized || "", poCode: "", supportStartAt: device.SupportStartAt, supportEndAt: device.SupportEndAt, source: "legacy-device" }));
  }

  private async getAll<T>(initial: string): Promise<T[]> {
    const rows: T[] = []; let url: string | undefined = initial;
    while (url) { const response = await this.client.get(url, SPHttpClient.configurations.v1); if (!response.ok) throw new Error("Không thể đọc PO của dự án."); const body = await response.json() as { value?: T[]; "@odata.nextLink"?: string }; rows.push(...(body.value || [])); url = body["@odata.nextLink"]; }
    return rows;
  }
  private items(list: string): string { return `${this.siteUrl.replace(/\/$/, "")}/_api/web/lists/getbytitle('${list}')/items`; }
}
