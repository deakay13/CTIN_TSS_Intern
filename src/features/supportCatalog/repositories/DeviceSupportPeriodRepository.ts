import { SPHttpClient, ISPHttpClientOptions } from "@microsoft/sp-http";
import { ENV_TSS_PROJECT_PO_DEVICES_LIST_TITLE } from "@config/EnvConfig";
import { normalizeSupportPeriodDate, projectDeviceSupportPeriodKey } from "@features/supportCore/helpers/supportPeriodPolicy";
import type { IDeviceSupportPeriodDraft, IProjectDeviceSupportPeriod } from "../models/IProjectPo";

interface IPeriodRow {
  Id: number;
  ProjectId?: { Id: number; ProjectCode?: string; ProjectName?: string };
  ProjectPOId?: { Id: number; POCode?: string };
  DeviceId?: { Id: number; SerialNumberNormalized?: string };
  SupportStartAt?: string;
  SupportEndAt?: string;
  IsActive?: boolean;
  "@odata.etag"?: string;
  "odata.etag"?: string;
}

export class DeviceSupportPeriodRepository {
  public constructor(private readonly client: SPHttpClient, private readonly siteUrl: string) {}

  public async list(deviceId: number): Promise<IProjectDeviceSupportPeriod[]> {
    const rows = await this.read(`${this.items()}?${this.select()}&$filter=DeviceIdId eq ${deviceId}&$top=500`);
    return rows.filter(row => row.IsActive !== false).map(row => this.map(row));
  }

  public async save(deviceId: number, draft: IDeviceSupportPeriodDraft, id?: number): Promise<IProjectDeviceSupportPeriod> {
    const key = projectDeviceSupportPeriodKey({ ...draft, deviceId });
    let etag: string | undefined;
    if (id !== undefined) {
      const response = await this.client.get(`${this.items()}(${id})?${this.select()}`, SPHttpClient.configurations.v1, { headers: { Accept: "application/json;odata.metadata=minimal" } });
      if (!response.ok) throw new Error("Khoảng hỗ trợ không còn tồn tại. Vui lòng tải lại.");
      const current = await response.json() as IPeriodRow;
      if (current.DeviceId?.Id !== deviceId || current.ProjectId?.Id !== draft.projectId
        || current.ProjectPOId?.Id !== draft.projectPoId || current.IsActive === false) {
        throw new Error("Quan hệ của khoảng hỗ trợ đã thay đổi. Vui lòng tải lại trước khi sửa.");
      }
      etag = draft.etag;
      if (!etag) throw new Error("Chưa có phiên bản khoảng hỗ trợ. Vui lòng tải lại trước khi sửa.");
    }
    const duplicates = await this.read(`${this.items()}?${this.select()}&$filter=ProjectPODeviceKey eq '${key.replace(/'/g, "''")}'&$top=2`);
    if (duplicates.some(row => row.Id !== id)) throw new Error("Khoảng hỗ trợ đã tồn tại cho thiết bị và dự án/PO này. Hãy sửa bản ghi hiện có.");
    const payload = {
      ProjectIdId: draft.projectId, ProjectPOIdId: draft.projectPoId || null, DeviceIdId: deviceId,
      SupportStartAt: normalizeSupportPeriodDate(draft.supportStartAt) || null,
      SupportEndAt: normalizeSupportPeriodDate(draft.supportEndAt) || null,
      ProjectPODeviceKey: key, IsActive: true,
    };
    const response = await this.client.post(id === undefined ? this.items() : `${this.items()}(${id})`, SPHttpClient.configurations.v1, {
      body: JSON.stringify(payload),
      ...(id === undefined ? {} : { headers: { "X-HTTP-Method": "MERGE", "IF-MATCH": etag! } }),
    } as ISPHttpClientOptions);
    if (!response.ok) {
      if (response.status === 412) throw new Error("Khoảng hỗ trợ vừa được người khác cập nhật. Vui lòng tải lại.");
      const detail = await response.text();
      if (/duplicate|-2130575169/i.test(detail)) throw new Error("Khoảng hỗ trợ đã tồn tại. Vui lòng tải lại danh sách.");
      throw new Error(`Không thể lưu thời hạn hỗ trợ (HTTP ${response.status}). ${detail}`);
    }
    const savedId = id === undefined ? Number((await response.json()).Id) : id;
    if (!savedId) throw new Error("Không nhận được ID khoảng hỗ trợ vừa lưu.");
    // Return the committed identity even if a subsequent list reload fails.
    return { id: savedId, deviceId, projectId: draft.projectId, projectPoId: draft.projectPoId, poCode: "", serialNumber: "",
      supportStartAt: payload.SupportStartAt || undefined, supportEndAt: payload.SupportEndAt || undefined, source: "relation" };
  }

  private async read(initialUrl: string): Promise<IPeriodRow[]> {
    const rows: IPeriodRow[] = [];
    let url: string | undefined = initialUrl;
    while (url) {
      const response = await this.client.get(url, SPHttpClient.configurations.v1, { headers: { Accept: "application/json;odata.metadata=minimal" } });
      if (!response.ok) throw new Error("Không thể tải thời hạn hỗ trợ của thiết bị.");
      const body = await response.json() as { value?: IPeriodRow[]; "@odata.nextLink"?: string };
      rows.push(...body.value || []);
      url = body["@odata.nextLink"];
    }
    return rows;
  }

  private map(row: IPeriodRow): IProjectDeviceSupportPeriod {
    return { id: row.Id, projectId: Number(row.ProjectId?.Id), projectPoId: row.ProjectPOId?.Id,
      projectCode: row.ProjectId?.ProjectCode, projectName: row.ProjectId?.ProjectName,
      deviceId: Number(row.DeviceId?.Id), serialNumber: row.DeviceId?.SerialNumberNormalized || "",
      poCode: row.ProjectPOId?.POCode || "", supportStartAt: normalizeSupportPeriodDate(row.SupportStartAt) || undefined,
      supportEndAt: normalizeSupportPeriodDate(row.SupportEndAt) || undefined, source: "relation", etag: row["@odata.etag"] || row["odata.etag"] };
  }
  private select(): string {
    return "$select=Id,ProjectId/Id,ProjectId/ProjectCode,ProjectId/ProjectName,ProjectPOId/Id,ProjectPOId/POCode,DeviceId/Id,DeviceId/SerialNumberNormalized,SupportStartAt,SupportEndAt,IsActive&$expand=ProjectId,ProjectPOId,DeviceId";
  }
  private items(): string {
    const list = (ENV_TSS_PROJECT_PO_DEVICES_LIST_TITLE || "TSS_ProjectPODevices").replace(/'/g, "''");
    return `${this.siteUrl.replace(/\/$/, "")}/_api/web/lists/getbytitle('${list}')/items`;
  }
}
