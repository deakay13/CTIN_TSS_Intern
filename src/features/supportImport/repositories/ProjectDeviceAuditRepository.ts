import { SPHttpClient } from "@microsoft/sp-http";
import { ENV_TSS_DEVICES_LIST_TITLE } from "@config/EnvConfig";

export interface IProjectDeviceAuditSharePointItem {
  id: number;
  deviceCode: string;
  serialNumber: string;
  deviceName: string;
  partNumber: string;
  vendorCode: string;
  supportStartAt: string;
  supportEndAt: string;
}

export interface IProjectDeviceAuditRepository {
  getAllDevices(): Promise<IProjectDeviceAuditSharePointItem[]>;
}

interface ISharePointDeviceRow {
  Id?: unknown;
  DeviceCode?: unknown;
  SerialNumberNormalized?: unknown;
  DeviceName?: unknown;
  PartNumber?: unknown;
  VendorId?: { Id?: unknown; VendorID?: unknown };
  SupportStartAt?: unknown;
  SupportEndAt?: unknown;
}

interface ICollectionResponse {
  value?: ISharePointDeviceRow[];
  "@odata.nextLink"?: string;
  d?: { results?: ISharePointDeviceRow[]; __next?: string };
}

export class ProjectDeviceAuditRepository implements IProjectDeviceAuditRepository {
  public constructor(private readonly spHttpClient: SPHttpClient, private readonly siteUrl: string) {}

  public async getAllDevices(): Promise<IProjectDeviceAuditSharePointItem[]> {
    const listTitle = (ENV_TSS_DEVICES_LIST_TITLE || "TSS_Devices").replace(/'/g, "''");
    const select = [
      "Id",
      "DeviceCode",
      "SerialNumberNormalized",
      "DeviceName",
      "PartNumber",
      "VendorId/Id",
      "VendorId/VendorID",
      "SupportStartAt",
      "SupportEndAt",
    ].join(",");
    const root = this.siteUrl.replace(/\/$/, "");
    let url: string | undefined = `${root}/_api/web/lists/getbytitle('${listTitle}')/items?$select=${select}&$expand=VendorId&$top=500`;
    const rows: ISharePointDeviceRow[] = [];

    while (url) {
      const response = await this.getPage(url);
      const body = await response.json() as ICollectionResponse;
      rows.push(...(body.value || body.d?.results || []));
      url = body["@odata.nextLink"] || body.d?.__next;
    }

    return rows.map(row => ({
      id: Number(row.Id) || 0,
      deviceCode: this.text(row.DeviceCode),
      serialNumber: this.text(row.SerialNumberNormalized),
      deviceName: this.text(row.DeviceName),
      partNumber: this.text(row.PartNumber),
      vendorCode: this.text(row.VendorId?.VendorID),
      supportStartAt: this.text(row.SupportStartAt),
      supportEndAt: this.text(row.SupportEndAt),
    }));
  }

  private text(value: unknown): string {
    return value === undefined || value === null ? "" : String(value).trim();
  }

  private async getPage(url: string): Promise<{ ok: boolean; status: number; headers?: { get(name: string): string | null }; json(): Promise<unknown>; text(): Promise<string> }> {
    for (let attempt = 0; ; attempt++) {
      const response = await this.spHttpClient.get(url, SPHttpClient.configurations.v1);
      if (response.ok) return response;
      const retryable = response.status === 429 || response.status >= 500;
      if (!retryable || attempt >= 3) {
        const detail = await response.text();
        throw new Error(`Không thể đọc danh sách thiết bị. Mã lỗi ${response.status}. ${detail}`.trim());
      }
      const retryAfter = Number(response.headers?.get?.("Retry-After"));
      const delayMs = Number.isFinite(retryAfter) ? retryAfter * 1000 : Math.min(500 * 2 ** attempt, 4000);
      await new Promise(resolve => setTimeout(resolve, delayMs));
    }
  }
}
