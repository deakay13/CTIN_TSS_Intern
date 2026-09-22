import { SPHttpClient, ISPHttpClientOptions } from "@microsoft/sp-http";
import type { IParsedProjectRecord } from "../services/ProjectDataParser";
import { normalizeProjectSharePointDate } from "../services/ProjectSharePointDate";
import { SUPPORT_ASSET_STATUS } from "@features/supportCore";

export interface IProjectImportConflict { entity: string; field: string; existingValue: string; importValue: string; }
export interface IProjectImportResolution { id: number; conflicts: IProjectImportConflict[]; created: boolean; }
export interface IProjectUpsertResult { id: number; conflicts: IProjectImportConflict[]; created: boolean; }
export interface IProjectImportDevice { id: number; vendorId: number; supportStartAt: string; supportEndAt: string; }
export interface IProjectImportReferenceIds { customerId: number; poId?: number; poIds?: number[]; deviceIds: number[]; }
export interface IProjectImportDeviceVendorReference { id: number; unknownId: number; preserveExisting?: boolean; }
export interface IProjectDataImportRepository {
  findOrCreateCustomer(customerCode: string): Promise<IProjectImportResolution>;
  findOrCreateVendor(vendorCode: string): Promise<IProjectImportResolution>;
  findOrCreateProjectPo(poCode: string): Promise<IProjectImportResolution>;
  findOrCreateDevice(record: IParsedProjectRecord, vendor: IProjectImportDeviceVendorReference): Promise<IProjectImportResolution>;
  upsertProject(record: IParsedProjectRecord, references: IProjectImportReferenceIds): Promise<IProjectUpsertResult>;
  getExistingSerialNumbers(): Promise<Set<string>>;
}
interface ISharePointItem { Id: number; [field: string]: unknown; }
interface IFieldInput { name: string; label: string; value: unknown; kind?: "date"; placeholderValue?: unknown; overwriteWhenDifferent?: boolean; }

class ThrottledError extends Error {
  public constructor(public readonly retryAfterMs?: number) {
    super("SharePoint từ chối request do quá tải (429).");
    // TS compiles to ES5 here, which breaks the prototype chain for classes extending
    // built-ins like Error — restore it so `instanceof ThrottledError` works correctly.
    Object.setPrototypeOf(this, ThrottledError.prototype);
  }
}

export class ProjectDataImportRepository implements IProjectDataImportRepository {
  private readonly items = new Map<string, Map<string, ISharePointItem>>();
  private readonly loaded = new Set<string>();
  private readonly locks = new Map<string, Promise<unknown>>();
  public constructor(private readonly spHttpClient: SPHttpClient, private readonly siteUrl: string) {}

  public async getExistingSerialNumbers(): Promise<Set<string>> {
    await this.findExisting("TSS_Devices", "SerialNumberNormalized", "", ["DeviceCode", "DeviceName", "PartNumber", "VendorIdId"]);
    const cache = this.items.get("TSS_Devices|SerialNumberNormalized");
    return new Set(cache ? cache.keys() : []);
  }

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

  public findOrCreateDevice(record: IParsedProjectRecord, vendor: IProjectImportDeviceVendorReference): Promise<IProjectImportResolution> {
    return this.resolve("TSS_Devices", "SerialNumberNormalized", record.serialNumber, ["DeviceCode", "DeviceName", "PartNumber", "VendorIdId", "SupportStartAt", "SupportEndAt"], [
      { name: "DeviceCode", label: "Mã thiết bị", value: record.serialNumber }, { name: "DeviceName", label: "Tên thiết bị", value: record.deviceName },
      { name: "PartNumber", label: "Mã linh kiện", value: record.partNumber },
      ...(vendor.preserveExisting ? [] : [{ name: "VendorIdId", label: "Nhà cung cấp", value: vendor.id, placeholderValue: vendor.unknownId }]),
    ], key => {
      if (vendor.preserveExisting) throw new Error(`Thiết bị ${key} không còn tồn tại. Vui lòng đối soát lại nhà cung cấp trước khi nhập.`);
      return {
        DeviceCode: key,
        SerialNumberNormalized: key,
        DeviceName: record.deviceName,
        PartNumber: record.partNumber,
        Status: SUPPORT_ASSET_STATUS.operating,
        VendorIdId: vendor.id,
      };
    });
  }

  public async findDeviceBySerialNumber(serialNumber: string): Promise<IProjectImportDevice | undefined> {
    const item = await this.findExisting("TSS_Devices", "SerialNumberNormalized", serialNumber, ["VendorIdId", "SupportStartAt", "SupportEndAt"]);
    if (!item) return undefined;
    return { id: item.Id, vendorId: Number(item.VendorIdId), supportStartAt: this.valueText(item.SupportStartAt), supportEndAt: this.valueText(item.SupportEndAt) };
  }

  public upsertProject(record: IParsedProjectRecord, refs: IProjectImportReferenceIds): Promise<IProjectUpsertResult> {
    return this.withLock(`entity:TSS_Projects|ProjectCode|${this.normalize(record.projectCode)}`, async () => {
      const existing = await this.findExisting("TSS_Projects", "ProjectCode", record.projectCode, ["ProjectName", "ServiceStartDate", "ServiceEndDate", "CustomerWarning", "CustomerIdId", "POIdId", "DeviceIdId", "IsActive"]);
      const fields: IFieldInput[] = [
        { name: "ProjectName", label: "Tên dự án", value: record.projectName }, { name: "ServiceStartDate", label: "Ngày bắt đầu", value: record.startDate, kind: "date" }, { name: "ServiceEndDate", label: "Ngày kết thúc", value: record.endDate, kind: "date" },
        { name: "CustomerWarning", label: "Cảnh báo khách hàng", value: record.customerWarning },
        { name: "CustomerIdId", label: "Khách hàng", value: refs.customerId },
      ];
      if (!existing) {
        const payload = this.projectPayload(record, refs);
        const created = await this.post(this.itemsUrl("TSS_Projects"), payload);
        this.cacheItem("TSS_Projects", "ProjectCode", record.projectCode, { Id: this.itemId(created, "TSS_Projects"), ...payload });
        return { id: this.itemId(created, "TSS_Projects"), conflicts: [], created: true };
      }
      const { patch, conflicts } = this.fillEmpty("Dự án", existing, fields);
      // TSS_Projects.IsActive has no application default — only the UI form writes it.
      // Backfill true for a project this import already knows about, but never override
      // an explicit false (an admin deliberately deactivated it via the UI).
      if (existing.IsActive !== true && existing.IsActive !== false) patch.IsActive = true;
      const currentDeviceIds = this.lookupIds(existing.DeviceIdId);
      const mergedDeviceIds = Array.from(new Set([...currentDeviceIds, ...refs.deviceIds]));
      if (mergedDeviceIds.length !== currentDeviceIds.length) patch.DeviceIdId = mergedDeviceIds;
      const incomingPoIds = Array.from(new Set(
        Array.isArray(refs.poIds)
          ? refs.poIds.filter((poId) => Number.isInteger(poId) && poId > 0)
          : refs.poId !== undefined && Number.isInteger(refs.poId) && refs.poId > 0 ? [refs.poId] : [],
      ));
      const currentPoIds = this.lookupIds(existing.POIdId);
      const mergedPoIds = Array.from(new Set([...currentPoIds, ...incomingPoIds]));
      if (mergedPoIds.length !== currentPoIds.length) patch.POIdId = mergedPoIds;
      if (Object.keys(patch).length > 0) {
        await this.post(this.itemUrl("TSS_Projects", existing.Id), patch, { "X-HTTP-Method": "MERGE", "IF-MATCH": "*" });
        Object.assign(existing, patch);
      }
      return { id: existing.Id, conflicts, created: false };
    });
  }

  private resolve(list: string, keyField: string, key: string, fields: readonly string[], inputs: readonly IFieldInput[], create: (key: string) => Record<string, unknown>): Promise<IProjectImportResolution> {
    return this.withLock(`entity:${list}|${keyField}|${this.normalize(key)}`, async () => {
      const existing = await this.findExisting(list, keyField, key, fields);
      if (!existing) {
        const payload = create(key.trim());
        const createdItem = await this.post(this.itemsUrl(list), payload);
        const id = this.itemId(createdItem, list);
        this.cacheItem(list, keyField, key, { Id: id, ...payload });
        return { id, conflicts: [], created: true };
      }
      const { patch, conflicts } = this.fillEmpty(list, existing, inputs);
      if (Object.keys(patch).length > 0) {
        await this.post(this.itemUrl(list, existing.Id), patch, { "X-HTTP-Method": "MERGE", "IF-MATCH": "*" });
        Object.assign(existing, patch);
      }
      return { id: existing.Id, conflicts, created: false };
    });
  }

  /**
   * Runs `fn` after any previous call queued under the same `key` has settled, so concurrent
   * callers sharing a business key (e.g. the same ProjectCode) never race on find-then-create/patch.
   * Different keys run fully in parallel.
   */
  private withLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
    const previous = this.locks.get(key) || Promise.resolve();
    const next = previous.then(fn, fn);
    this.locks.set(key, next.catch(() => undefined));
    return next;
  }

  private fillEmpty(entity: string, item: ISharePointItem, fields: readonly IFieldInput[]): { patch: Record<string, unknown>; conflicts: IProjectImportConflict[] } {
    const patch: Record<string, unknown> = {}; const conflicts: IProjectImportConflict[] = [];
    fields.forEach(field => {
      if (field.value === "" || field.value === undefined || field.value === null) return;
      const current = item[field.name]; const currentText = this.valueText(current);
      if (this.isEmpty(current)) patch[field.name] = field.name === "DeviceIdId" ? [field.value] : field.value;
      // SharePoint always reads a DateTimeOffset field back with a full "yyyy-mm-ddTHH:mm:ssZ"
      // timestamp, even when only a date was written — comparing that raw text against a plain
      // "yyyy-mm-dd" from the file would flag every re-import as a conflict on an unchanged date.
      else {
        const currentComparable = this.compareText(field, currentText);
        const importText = this.valueText(field.value);
        const importComparable = this.compareText(field, importText);
        if (currentComparable === importComparable) return;
        if (field.overwriteWhenDifferent) {
          patch[field.name] = field.value;
          return;
        }
        if (field.placeholderValue !== undefined) {
          const placeholderComparable = this.compareText(field, this.valueText(field.placeholderValue));
          if (currentComparable === placeholderComparable && importComparable !== placeholderComparable) {
            patch[field.name] = field.value;
            return;
          }
          if (importComparable === placeholderComparable && currentComparable !== placeholderComparable) return;
        }
        conflicts.push({ entity, field: field.label, existingValue: currentText, importValue: importText });
      }
    });
    return { patch, conflicts };
  }

  private compareText(field: IFieldInput, text: string): string {
    if (field.kind !== "date") return text;
    return normalizeProjectSharePointDate(text);
  }

  private async findExisting(list: string, keyField: string, key: string, fields: readonly string[]): Promise<ISharePointItem | undefined> {
    const cacheKey = `${list}|${keyField}`; const normalized = this.normalize(key);
    if (!this.loaded.has(cacheKey)) {
      await this.withLock(`load:${cacheKey}`, async () => {
        if (this.loaded.has(cacheKey)) return;
        const rows = await this.getAllItems(list, ["Id", keyField, ...fields]); const map = new Map<string, ISharePointItem>();
        rows.forEach(row => { if (row[keyField] !== undefined) map.set(this.normalize(String(row[keyField])), row); });
        this.items.set(cacheKey, map); this.loaded.add(cacheKey);
      });
    }
    return this.items.get(cacheKey)!.get(normalized);
  }

  private cacheItem(list: string, keyField: string, key: string, item: ISharePointItem): void {
    this.items.get(`${list}|${keyField}`)?.set(this.normalize(key), item);
  }

  private async getAllItems(list: string, select: readonly string[]): Promise<ISharePointItem[]> {
    const rows: ISharePointItem[] = []; let url: string | undefined = `${this.itemsUrl(list)}?$select=${select.join(",")}&$top=500`;
    while (url) {
      const currentUrl = url;
      const body = await this.withRetry(async () => {
        const response = await this.spHttpClient.get(currentUrl, SPHttpClient.configurations.v1);
        return this.read(response, `đọc danh sách ${list}`) as Promise<{ value?: ISharePointItem[]; "@odata.nextLink"?: string }>;
      });
      rows.push(...(body.value || [])); url = body["@odata.nextLink"];
    }
    return rows;
  }

  private projectPayload(record: IParsedProjectRecord, refs: IProjectImportReferenceIds): Record<string, unknown> {
    const poIds = Array.from(new Set(
      Array.isArray(refs.poIds)
        ? refs.poIds.filter((poId) => Number.isInteger(poId) && poId > 0)
        : refs.poId !== undefined && Number.isInteger(refs.poId) && refs.poId > 0 ? [refs.poId] : [],
    ));
    return { ProjectCode: record.projectCode, ProjectName: record.projectName, ServiceStartDate: record.startDate || null, ServiceEndDate: record.endDate || null, CustomerWarning: record.customerWarning, CustomerIdId: refs.customerId, POIdId: poIds, DeviceIdId: refs.deviceIds, IsActive: true };
  }
  private async post(url: string, payload: Record<string, unknown>, headers?: Record<string, string>): Promise<unknown> {
    return this.withRetry(async () => {
      const response = await this.spHttpClient.post(url, SPHttpClient.configurations.v1, { body: JSON.stringify(payload), headers } as ISPHttpClientOptions);
      return this.read(response, "ghi dữ liệu import");
    });
  }
  private async read(response: { ok?: boolean; status?: number; headers?: { get(name: string): string | null }; json(): Promise<unknown>; text?: () => Promise<string> }, action: string): Promise<unknown> {
    if (response.status === 429) {
      const retryAfterHeader = response.headers?.get?.("Retry-After");
      const retryAfterSeconds = retryAfterHeader ? Number(retryAfterHeader) : NaN;
      throw new ThrottledError(isNaN(retryAfterSeconds) ? undefined : retryAfterSeconds * 1000);
    }
    if (response.ok === false) throw new Error(`Không thể ${action}. ${response.text ? await response.text() : ""}`.trim());
    try {
      return await response.json();
    } catch (error) {
      if (error instanceof SyntaxError) return undefined;
      throw error;
    }
  }

  /**
   * SharePoint Online returns 429 when too many concurrent requests hit the site; retrying after
   * the server's Retry-After hint (or an exponential backoff) lets the import self-heal instead of
   * permanently failing rows whenever throttling kicks in.
   */
  private async withRetry<T>(action: () => Promise<T>, maxRetries = 5): Promise<T> {
    for (let attempt = 0; ; attempt++) {
      try {
        return await action();
      } catch (error) {
        if (!(error instanceof ThrottledError) || attempt >= maxRetries) throw error;
        const backoffMs = error.retryAfterMs ?? Math.min(500 * 2 ** attempt + Math.random() * 250, 10000);
        await new Promise(resolve => setTimeout(resolve, backoffMs));
      }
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
