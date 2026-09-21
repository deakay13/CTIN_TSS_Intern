import { SPHttpClient } from "@microsoft/sp-http";
import { ENV_TSS_PROJECTS_LIST_TITLE } from "@config/EnvConfig";
import type { IProjectImportProject } from "../models/IProjectImportComparison";

export interface IProjectImportPreviewRepository {
  getProjects(): Promise<IProjectImportProject[]>;
}

interface IProjectSharePointRow {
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
      "ProjectCode", "ProjectName",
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
