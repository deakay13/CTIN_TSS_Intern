import type { WebPartContext } from "@microsoft/sp-webpart-base";
import {
  ENV_TSS_CUSTOMERS_LIST_TITLE,
  ENV_TSS_DEVICES_LIST_TITLE,
  ENV_TSS_INTAKE_BRIDGE_URL,
  ENV_TSS_PROJECTS_LIST_TITLE,
  ENV_TSS_SEVERITY_LIST_TITLE,
  ENV_TSS_TARGET_SITE_URL,
} from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";

type SharePointItem = Record<string, any>;

const text = (value: unknown): string => String(value === undefined || value === null ? "" : value).trim();
const id = (value: unknown): number => {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : 0;
};
const lookupId = (item: SharePointItem, ...fields: string[]): number => {
  for (const field of fields) {
    const value = item[field];
    const parsed = id(value && typeof value === "object" ? value.Id : value);
    if (parsed) return parsed;
  }
  return 0;
};
const lookupIds = (value: unknown): number[] => {
  const values = Array.isArray(value) ? value : [value];
  return values.flatMap((entry) => {
    if (entry && typeof entry === "object" && Array.isArray((entry as any).results)) return lookupIds((entry as any).results);
    const parsed = id(entry && typeof entry === "object" ? (entry as any).Id : entry);
    return parsed ? [parsed] : [];
  });
};

export class CatalogSnapshotSyncService {
  private readonly repository: ListRepository;
  private readonly bridgeUrl: string;

  public constructor(context: WebPartContext) {
    this.repository = new ListRepository(context, ENV_TSS_TARGET_SITE_URL);
    this.bridgeUrl = String(ENV_TSS_INTAKE_BRIDGE_URL || "").replace(/\/$/, "");
  }

  public async sync(): Promise<void> {
    if (!this.bridgeUrl) return;
    const [customerItems, projectItems, deviceItems, severityItems] = await Promise.all([
      this.repository.getAllItems<SharePointItem>(ENV_TSS_CUSTOMERS_LIST_TITLE || "TSS_Customers"),
      this.repository.getAllItems<SharePointItem>(ENV_TSS_PROJECTS_LIST_TITLE || "TSS_Projects", { select: ["Id", "ProjectCode", "ProjectName", "Title", "CustomerIdId", "DeviceId/Id"], expand: ["DeviceId"] }),
      this.repository.getAllItems<SharePointItem>(ENV_TSS_DEVICES_LIST_TITLE || "TSS_Devices", {
        select: ["Id", "DeviceCode", "DeviceName", "Title", "SerialNumberNormalized", "Status"],
      }),
      this.repository.getAllItems<SharePointItem>(ENV_TSS_SEVERITY_LIST_TITLE || "TSS_Severity"),
    ]);

    const customers = customerItems.filter((item) => item.IsActive !== false).map((item) => ({
      id: id(item.Id), code: text(item.CustomerCode || item.Title || item.Id), name: text(item.CustomerName || item.Title || item.CustomerCode || item.Id), phone: text(item.CustomerPhone), email: text(item.CustomerEmail),
    }));
    const customerIds = new Set(customers.map((item) => item.id));
    const projects = projectItems.map((item) => ({
      id: id(item.Id), customerId: lookupId(item, "CustomerIdId", "CustomerId"),
      code: text(item.ProjectCode || item.Title || item.Id), name: text(item.ProjectName || item.Title || item.ProjectCode || item.Id), deviceIds: Array.from(new Set([...lookupIds(item.DeviceIdId), ...lookupIds(item.DeviceId)])),
    })).filter((item) => customerIds.has(item.customerId));
    const projectIds = new Set(projects.map((item) => item.id));
    const projectDeviceIds = new Set(projects.flatMap((item) => item.deviceIds));
    const devices = deviceItems.filter((item) => !["retired", "returned"].includes(text(item.Status).toLowerCase())).map((item) => ({
      id: id(item.Id),
      code: text(item.DeviceCode || item.Title || item.Id), name: text(item.DeviceName || item.Title || item.DeviceCode || item.Id),
      serial: text(item.SerialNumberNormalized || item.SerialNumber),
    })).map((item) => ({
      ...item,
      projectId: projects.find((project) => project.deviceIds.includes(item.id))?.id || 0,
    })).filter((item) => projectIds.has(item.projectId) || projectDeviceIds.has(item.id));
    const severities = severityItems.map((item) => ({
      id: id(item.Id), code: text(item.SeverityCode || item.Title || item.Id), level: text(item.Level || item.SeverityName || item.Title),
    }));

    const response = await fetch(`${this.bridgeUrl}/api/catalog/snapshot`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ schemaVersion: "1.0", customers, projects, devices, severities }),
    });
    const body = await response.json().catch(() => ({})) as { error?: { message?: string } };
    if (!response.ok) throw new Error(body.error?.message || `Catalog bridge trả về HTTP ${response.status}`);
  }
}
