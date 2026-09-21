import { SPHttpClient } from "@microsoft/sp-http";
import { ENV_TSS_PROJECTS_LIST_TITLE, ENV_TSS_PROJECT_POS_LIST_TITLE, ENV_TSS_PROJECT_PO_DEVICES_LIST_TITLE } from "@config/EnvConfig";
import type { IProjectImportProject, IProjectImportProjectPo } from "../models/IProjectImportComparison";
import type { IProjectPoDeviceAssignment } from "../models/IProjectPoImport";

export interface IProjectImportPreviewRepository {
  getProjects(): Promise<IProjectImportProject[]>;
  getProjectPos?(): Promise<IProjectImportProjectPo[]>;
  getProjectPoAssignments?(): Promise<IProjectPoDeviceAssignment[]>;
}

interface IProjectSharePointRow {
  Id?: unknown;
  ProjectCode?: unknown;
  ProjectName?: unknown;
  CustomerId?: { Id?: unknown; CustomerCode?: unknown };
  POId?: IProjectLookup | IProjectLookup[] | { results?: IProjectLookup[] };
  ServiceStartDate?: unknown;
  ServiceEndDate?: unknown;
  CustomerWarning?: unknown;
  DeviceId?: Array<{ Id?: unknown }> | { results?: Array<{ Id?: unknown }> };
}

interface IProjectLookup {
  Id?: unknown;
  POCode?: unknown;
  Title?: unknown;
}

interface ICollectionResponse {
  value?: IProjectSharePointRow[];
  "@odata.nextLink"?: string;
  d?: { results?: IProjectSharePointRow[]; __next?: string };
}

export class ProjectImportPreviewRepository implements IProjectImportPreviewRepository {
  public constructor(private readonly spHttpClient: SPHttpClient, private readonly siteUrl: string) {}

  public async getProjects(): Promise<IProjectImportProject[]> {
    const listTitle = (ENV_TSS_PROJECTS_LIST_TITLE || "TSS_Projects").replace(/'/g, "''");
    const select = [
      "Id", "ProjectCode", "ProjectName",
      "CustomerId/Id", "CustomerId/CustomerCode",
      "POId/Id", "POId/POCode",
      "ServiceStartDate", "ServiceEndDate", "CustomerWarning",
      "DeviceId/Id",
    ].join(",");
    const root = this.siteUrl.replace(/\/$/, "");
    let url: string | undefined = `${root}/_api/web/lists/getbytitle('${listTitle}')/items?$select=${select}&$expand=CustomerId,POId,DeviceId&$top=500`;
    const rows: IProjectSharePointRow[] = [];

    while (url) {
      const response = await this.spHttpClient.get(url, SPHttpClient.configurations.v1);
      if (!response.ok) {
        const detail = await response.text();
        throw new Error(`Không thể đọc danh sách dự án. Mã lỗi ${response.status}. ${detail}`.trim());
      }
      const body = await response.json() as ICollectionResponse;
      rows.push(...(body.value || body.d?.results || []));
      url = body["@odata.nextLink"] || body.d?.__next;
    }

    return rows.map(row => ({
      id: Number(row.Id) || undefined,
      projectCode: this.text(row.ProjectCode),
      projectName: this.text(row.ProjectName),
      customer: this.text(row.CustomerId?.CustomerCode),
      po: this.lookupCodes(row.POId).join("; "),
      startDate: this.text(row.ServiceStartDate),
      endDate: this.text(row.ServiceEndDate),
      customerWarning: this.text(row.CustomerWarning),
      deviceIds: this.lookupIds(row.DeviceId),
    }));
  }

  public async getProjectPos(): Promise<IProjectImportProjectPo[]> {
    const list = (ENV_TSS_PROJECT_POS_LIST_TITLE || "TSS_ProjectPOs").replace(/'/g, "''");
    const rows = await this.getRows<Record<string, any>>(`${this.siteUrl.replace(/\/$/, "")}/_api/web/lists/getbytitle('${list}')/items?$select=Id,ProjectId/Id,POCode,ServiceStartDate,ServiceEndDate,Status&$expand=ProjectId&$top=500`, "PO dự án");
    return rows.map(row => ({ id: Number(row.Id), projectId: Number(row.ProjectId?.Id), poCode: this.text(row.POCode), serviceStartDate: this.text(row.ServiceStartDate), serviceEndDate: this.text(row.ServiceEndDate), isActive: row.Status !== "Inactive" }));
  }

  public async getProjectPoAssignments(): Promise<IProjectPoDeviceAssignment[]> {
    const list = (ENV_TSS_PROJECT_PO_DEVICES_LIST_TITLE || "TSS_ProjectPODevices").replace(/'/g, "''");
    const [projectPos, rows] = await Promise.all([
      this.getProjectPos(),
      this.getRows<Record<string, any>>(`${this.siteUrl.replace(/\/$/, "")}/_api/web/lists/getbytitle('${list}')/items?$select=Id,ProjectId/Id,ProjectPOId/Id,DeviceId/Id,IsActive,SupportStartAt,SupportEndAt,ProjectPODeviceKey&$expand=ProjectId,ProjectPOId,DeviceId&$top=500`, "quan hệ PO và thiết bị"),
    ]);
    const projectPoById = new Map(projectPos.map(projectPo => [projectPo.id, projectPo]));
    return rows.map(row => {
      const projectPoId = Number(row.ProjectPOId?.Id);
      const projectPo = projectPoById.get(projectPoId);
      return {
        id: Number(row.Id),
        projectId: Number(row.ProjectId?.Id),
        projectPoId: projectPoId || undefined,
        supportStartAt: this.text(row.SupportStartAt),
        supportEndAt: this.text(row.SupportEndAt),
        key: this.text(row.ProjectPODeviceKey),
        poCode: this.text(projectPo?.poCode),
        deviceId: Number(row.DeviceId?.Id),
        isActive: row.IsActive !== false,
      };
    });
  }

  private async getRows<T>(initialUrl: string, label: string): Promise<T[]> {
    const rows: T[] = [];
    let url: string | undefined = initialUrl;
    while (url) {
      const response = await this.spHttpClient.get(url, SPHttpClient.configurations.v1);
      if (!response.ok) throw new Error(`Không thể đọc ${label}. Mã lỗi ${response.status}. ${await response.text()}`.trim());
      const body = await response.json() as { value?: T[]; "@odata.nextLink"?: string; d?: { results?: T[]; __next?: string } };
      rows.push(...(body.value || body.d?.results || []));
      url = body["@odata.nextLink"] || body.d?.__next;
    }
    return rows;
  }

  private lookupIds(value: IProjectSharePointRow["DeviceId"]): number[] {
    const items = Array.isArray(value) ? value : value?.results || [];
    return items.map(item => Number(item.Id)).filter(id => id > 0);
  }

  private lookupCodes(value: IProjectSharePointRow["POId"]): string[] {
    let items: IProjectLookup[] = [];
    if (Array.isArray(value)) items = value as IProjectLookup[];
    else if (value && "results" in value) items = value.results || [];
    else if (value) items = [value as IProjectLookup];
    return items
      .map(item => this.text(item.POCode || item.Title))
      .filter(Boolean);
  }

  private text(value: unknown): string {
    return value === undefined || value === null ? "" : String(value).trim();
  }
}
