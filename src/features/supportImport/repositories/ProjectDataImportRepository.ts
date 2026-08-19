import { SPHttpClient, ISPHttpClientOptions } from "@microsoft/sp-http";
import type { IParsedProjectRecord } from "../services/ProjectDataParser";

export interface IProjectImportConflict { entity: string; field: string; existingValue: string; importValue: string; }
export interface IProjectImportResolution { id: number; conflicts: IProjectImportConflict[]; }
export interface IProjectImportDevice { id: number; vendorId: number; supportStartAt: string; supportEndAt: string; }
export interface IProjectImportReferenceIds { customerId: number; vendorId: number; poId?: number; deviceId: number; supStartDate: string; supEndDate: string; }
export interface IProjectDataImportRepository {
  findOrCreateCustomer(customerCode: string): Promise<IProjectImportResolution>;
  findOrCreateVendor(vendorCode: string): Promise<IProjectImportResolution>;
  findOrCreateProjectPo(poCode: string): Promise<IProjectImportResolution>;
  findOrCreateDevice(record: IParsedProjectRecord, vendorId: number): Promise<IProjectImportResolution>;
  upsertProject(record: IParsedProjectRecord, references: IProjectImportReferenceIds): Promise<IProjectImportConflict[]>;
}
interface ISharePointItem { Id: number; [field: string]: unknown; }
interface IFieldInput { name: string; label: string; value: unknown; }

export class ProjectDataImportRepository implements IProjectDataImportRepository {
  private readonly items = new Map<string, Map<string, ISharePointItem>>();
  private readonly loaded = new Set<string>();
  public constructor(private readonly spHttpClient: SPHttpClient, private readonly siteUrl: string) {}

  public findOrCreateCustomer(code: string): Promise<IProjectImportResolution> {
    return this.resolve("TSS_Customers", "CustomerCode", code, ["CustomerName", "Region", "ServiceGroup"], [
      { name: "CustomerName", label: "Tên khách hàng", value: code }, { name: "Region", label: "Khu vực", value: "Toàn quốc" }, { name: "ServiceGroup", label: "Nhóm dịch vụ", value: "Bảo hành" },
    ], key => ({ CustomerCode: key, CustomerName: key, CustomerEmail: "", Region: "Toàn quốc", ServiceGroup: "Bảo hành", IsActive: true }));
  }

  public findOrCreateVendor(code: string): Promise<IProjectImportResolution> {
    return this.resolve("TSS_Vendor", "VendorID", code, ["VendorName"], [{ name: "VendorName", label: "Tên vendor", value: code }], key => ({ VendorID: key, VendorName: key }));
  }

  public findOrCreateProjectPo(code: string): Promise<IProjectImportResolution> {
    return this.resolve("TSS_ProjectPOs", "POCode", code, ["Title", "Status"], [{ name: "Title", label: "Tiêu đề PO", value: code }], key => ({ Title: key, POCode: key, Status: "Active" }));
  }

  public findOrCreateDevice(record: IParsedProjectRecord, vendorId: number): Promise<IProjectImportResolution> {
    return this.resolve("TSS_Devices", "SerialNumberNormalized", record.serialNumber, ["DeviceCode", "DeviceName", "PartNumber", "VendorIdId"], [
      { name: "DeviceCode", label: "Mã thiết bị", value: record.serialNumber }, { name: "DeviceName", label: "Tên thiết bị", value: record.deviceName },
      { name: "PartNumber", label: "Mã linh kiện", value: record.partNumber }, { name: "VendorIdId", label: "Vendor", value: vendorId },
    ], key => ({ DeviceCode: key, SerialNumberNormalized: key, DeviceName: record.deviceName, PartNumber: record.partNumber, Status: "Đang hoạt động", VendorIdId: vendorId }));
  }

  public async findDeviceBySerialNumber(serialNumber: string): Promise<IProjectImportDevice | undefined> {
    const item = await this.findExisting("TSS_Devices", "SerialNumberNormalized", serialNumber, ["VendorIdId", "SupportStartAt", "SupportEndAt"]);
    if (!item) return undefined;
    return { id: item.Id, vendorId: Number(item.VendorIdId), supportStartAt: this.valueText(item.SupportStartAt), supportEndAt: this.valueText(item.SupportEndAt) };
  }

  public async upsertProject(record: IParsedProjectRecord, refs: IProjectImportReferenceIds): Promise<IProjectImportConflict[]> {
    const existing = await this.findExisting("TSS_Projects", "ProjectCode", record.projectCode, ["ProjectName", "ServiceStartDate", "ServiceEndDate", "SupStartDate", "SupEndDate", "CustomerWarning", "VendorWarning", "CustomerIdId", "VendorIdId", "POIdId", "DeviceIdId"]);
    const fields: IFieldInput[] = [
      { name: "ProjectName", label: "Tên dự án", value: record.projectName }, { name: "ServiceStartDate", label: "Ngày bắt đầu", value: record.startDate }, { name: "ServiceEndDate", label: "Ngày kết thúc", value: record.endDate },
      { name: "SupStartDate", label: "Ngày bắt đầu vendor", value: refs.supStartDate }, { name: "SupEndDate", label: "Ngày kết thúc vendor", value: refs.supEndDate },
      { name: "CustomerWarning", label: "Cảnh báo khách hàng", value: record.customerWarning }, { name: "VendorWarning", label: "Cảnh báo vendor", value: record.vendorWarning },
      { name: "CustomerIdId", label: "Khách hàng", value: refs.customerId }, { name: "VendorIdId", label: "Vendor", value: refs.vendorId },
      ...(refs.poId === undefined ? [] : [{ name: "POIdId", label: "PO", value: refs.poId }]),
    ];
    if (!existing) {
      const payload = this.projectPayload(record, refs);
      const created = await this.post(this.itemsUrl("TSS_Projects"), payload);
      this.cacheItem("TSS_Projects", "ProjectCode", record.projectCode, { Id: this.itemId(created, "TSS_Projects"), ...payload });
      return [];
    }
    const { patch, conflicts } = this.fillEmpty("Dự án", existing, fields);
    const deviceIds = this.lookupIds(existing.DeviceIdId);
    if (deviceIds.indexOf(refs.deviceId) < 0) patch.DeviceIdId = [...deviceIds, refs.deviceId];
    if (Object.keys(patch).length > 0) {
      await this.post(this.itemUrl("TSS_Projects", existing.Id), patch, { "X-HTTP-Method": "MERGE", "IF-MATCH": "*" });
      Object.assign(existing, patch);
    }
    return conflicts;
  }

  private async resolve(list: string, keyField: string, key: string, fields: readonly string[], inputs: readonly IFieldInput[], create: (key: string) => Record<string, unknown>): Promise<IProjectImportResolution> {
    const existing = await this.findExisting(list, keyField, key, fields);
    if (!existing) {
      const payload = create(key.trim());
      const created = await this.post(this.itemsUrl(list), payload);
      const id = this.itemId(created, list);
      this.cacheItem(list, keyField, key, { Id: id, ...payload });
      return { id, conflicts: [] };
    }
    const { patch, conflicts } = this.fillEmpty(list, existing, inputs);
    if (Object.keys(patch).length > 0) {
      await this.post(this.itemUrl(list, existing.Id), patch, { "X-HTTP-Method": "MERGE", "IF-MATCH": "*" });
      Object.assign(existing, patch);
    }
    return { id: existing.Id, conflicts };
  }

  private fillEmpty(entity: string, item: ISharePointItem, fields: readonly IFieldInput[]): { patch: Record<string, unknown>; conflicts: IProjectImportConflict[] } {
    const patch: Record<string, unknown> = {}; const conflicts: IProjectImportConflict[] = [];
    fields.forEach(field => {
      if (field.value === "" || field.value === undefined || field.value === null) return;
      const current = item[field.name]; const currentText = this.valueText(current);
      if (this.isEmpty(current)) patch[field.name] = field.name === "DeviceIdId" ? [field.value] : field.value;
      else if (currentText !== this.valueText(field.value)) conflicts.push({ entity, field: field.label, existingValue: currentText, importValue: this.valueText(field.value) });
    });
    return { patch, conflicts };
  }

  private async findExisting(list: string, keyField: string, key: string, fields: readonly string[]): Promise<ISharePointItem | undefined> {
    const cacheKey = `${list}|${keyField}`; const normalized = this.normalize(key);
    if (!this.loaded.has(cacheKey)) {
      const rows = await this.getAllItems(list, ["Id", keyField, ...fields]); const map = new Map<string, ISharePointItem>();
      rows.forEach(row => { if (row[keyField] !== undefined) map.set(this.normalize(String(row[keyField])), row); });
      this.items.set(cacheKey, map); this.loaded.add(cacheKey);
    }
    return this.items.get(cacheKey)!.get(normalized);
  }

  private cacheItem(list: string, keyField: string, key: string, item: ISharePointItem): void {
    this.items.get(`${list}|${keyField}`)?.set(this.normalize(key), item);
  }

  private async getAllItems(list: string, select: readonly string[]): Promise<ISharePointItem[]> {
    const rows: ISharePointItem[] = []; let url: string | undefined = `${this.itemsUrl(list)}?$select=${select.join(",")}&$top=500`;
    while (url) { const response = await this.spHttpClient.get(url, SPHttpClient.configurations.v1); const body = await this.read(response, `đọc danh sách ${list}`) as { value?: ISharePointItem[]; "@odata.nextLink"?: string }; rows.push(...(body.value || [])); url = body["@odata.nextLink"]; }
    return rows;
  }

  private projectPayload(record: IParsedProjectRecord, refs: IProjectImportReferenceIds): Record<string, unknown> {
    return { ProjectCode: record.projectCode, ProjectName: record.projectName, ServiceStartDate: record.startDate, ServiceEndDate: record.endDate, SupStartDate: refs.supStartDate || null, SupEndDate: refs.supEndDate || null, CustomerWarning: record.customerWarning, VendorWarning: record.vendorWarning, CustomerIdId: refs.customerId, VendorIdId: refs.vendorId, ...(refs.poId === undefined ? {} : { POIdId: refs.poId }), DeviceIdId: [refs.deviceId] };
  }
  private async post(url: string, payload: Record<string, unknown>, headers?: Record<string, string>): Promise<unknown> { const response = await this.spHttpClient.post(url, SPHttpClient.configurations.v1, { body: JSON.stringify(payload), headers } as ISPHttpClientOptions); return this.read(response, "ghi dữ liệu import"); }
  private async read(response: { ok?: boolean; json(): Promise<unknown>; text?: () => Promise<string> }, action: string): Promise<unknown> {
    if (response.ok === false) throw new Error(`Không thể ${action}. ${response.text ? await response.text() : ""}`.trim());
    try {
      return await response.json();
    } catch (error) {
      if (error instanceof SyntaxError) return undefined;
      throw error;
    }
  }
  private itemsUrl(list: string): string { return `${this.siteUrl}/_api/web/lists/getbytitle('${list}')/items`; }
  private itemUrl(list: string, id: number): string { return `${this.itemsUrl(list)}(${id})`; }
  private normalize(value: string): string { return value.trim().toLocaleLowerCase(); }
  private isEmpty(value: unknown): boolean { return value === undefined || value === null || this.valueText(value) === ""; }
  private valueText(value: unknown): string {
    if (value === undefined || value === null) return "";
    if (Array.isArray(value)) return value.map(item => this.valueText(item)).join(",");
    if (typeof value === "object") {
      const item = value as { Id?: unknown; results?: unknown };
      if (item.Id !== undefined) return String(item.Id);
      if (item.results !== undefined) return this.valueText(item.results);
    }
    return String(value).trim();
  }
  private lookupIds(value: unknown): number[] {
    const resolved = typeof value === "object" && value !== null && !Array.isArray(value)
      ? (value as { results?: unknown }).results ?? value
      : value;
    const values = Array.isArray(resolved) ? resolved : resolved === undefined || resolved === null ? [] : [resolved];
    return values.map(entry => Number(typeof entry === "object" && entry !== null ? (entry as { Id?: unknown }).Id : entry)).filter(id => id > 0);
  }
  private itemId(value: unknown, list: string): number { const id = Number((value as { Id?: unknown }).Id); if (!id) throw new Error(`Không nhận được ID khi tạo danh sách ${list}.`); return id; }
}
