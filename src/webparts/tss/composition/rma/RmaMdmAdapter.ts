import { readDeviceSupportPeriods, latestDeviceSupportPeriod } from "@features/supportCore/helpers/deviceSupportPeriods";
import type { WebPartContext } from "@microsoft/sp-webpart-base";

import {
  ENV_TSS_DEVICES_LIST_TITLE,
  ENV_TSS_DEVICE_REPLACEMENTS_LIST_TITLE,
  ENV_TSS_PROJECTS_LIST_TITLE,
  ENV_TSS_TARGET_SITE_URL,
} from "@config/EnvConfig";
import type {
  IRmaDeviceSnapshot,
  IRmaMdmPort,
  IRmaProjectSnapshot,
  IRmaReplacementLineage,
  IRmaVendorOption,
} from "@features/rma/contracts/IRmaIntegrationPorts";
import { RmaDomainError } from "@features/rma/domain/RmaErrors";
import { rmaDiagnosticWarn } from "@features/rma/services/rmaDiagnostics";
import { normalizeSupportAssetStatus, selectSupportAssetStatusChoice } from "@features/supportCore";
import type { ITicketCatalogGateway } from "@features/tickets/contracts/ITicketDependencyGateways";
import { SharePointTicketCatalogGateway } from "@features/tickets/adapters/sharepointAdapter/SharePointTicketCatalogGateway";
import { RmaMdmWriteRepository } from "./RmaMdmWriteRepository";

type Row = Record<string, unknown>;
type ReplacementDeviceResult = Awaited<ReturnType<IRmaMdmPort["ensureReplacementDevice"]>>;
type ProjectMembershipResult = Awaited<ReturnType<IRmaMdmPort["ensureProjectDeviceMembership"]>>;
type ReplacementLineageResult = Awaited<ReturnType<IRmaMdmPort["ensureReplacementLineage"]>>;

/** RMA MDM adapter that preserves the old Device and creates a replacement Device. */
export class RmaMdmAdapter extends RmaMdmWriteRepository implements IRmaMdmPort {
  private readonly catalog: Pick<ITicketCatalogGateway, "resolveDeviceBySerial">;

  public constructor(
    context: WebPartContext,
    catalog: Pick<ITicketCatalogGateway, "resolveDeviceBySerial"> = new SharePointTicketCatalogGateway(context),
    private readonly onMdmChanged: (projectId?: number) => void = () => undefined,
  ) {
    super(context, ENV_TSS_TARGET_SITE_URL);
    this.catalog = catalog;
  }

  public async getDeviceById(deviceId: number): Promise<IRmaDeviceSnapshot | undefined> {
    const row = await this.getItemById<Row>(this.deviceList(), deviceId, {
      select: [
        "Id", "DeviceCode", "DeviceName", "SerialNumberNormalized", "Status",
        "PartNumber", "InstallationLocation", "VendorId/Id", "VendorId/VendorName",
      ],
      expand: ["VendorId"],
    });
    if (!row) return undefined;
    return this.mapDevice(row, await this.resolveProjectIds(row, deviceId));
  }

  public async getProjectById(projectId: number): Promise<IRmaProjectSnapshot | undefined> {
    const row = await this.getItemById<Row>(this.projectList(), projectId, {
      select: [
        "Id", "ProjectCode", "ProjectName", "ServiceEndDate", "CustomerId/Id", "DeviceId/Id",
      ],
      expand: ["CustomerId", "DeviceId"],
    });
    return row ? this.mapProject(row) : undefined;
  }

  public async listEligibleDevices(projectId: number): Promise<readonly IRmaDeviceSnapshot[]> {
    const project = await this.getProjectById(projectId);
    if (!project || project.deviceIds.length === 0) return [];
    const rows = await this.getDevicesByIds(project.deviceIds);
    return this.mapDevices(rows.filter(row => normalizeSupportAssetStatus(row.Status) === "Operating"), project.id);
  }

  public async searchProjectDevices(
    projectId: number,
    keyword: string,
    limit: number,
  ): Promise<readonly IRmaDeviceSnapshot[]> {
    const project = await this.getProjectById(projectId);
    const term = keyword.trim();
    if (!project || term.length < 2 || project.deviceIds.length === 0) return [];

    const safeTerm = this.escape(term);
    const safeLimit = Math.min(Math.max(Math.floor(limit), 1), 50);
    const queryLimit = Math.min(safeLimit * 5, 100);
    const select = [
      "Id", "DeviceCode", "DeviceName", "SerialNumberNormalized", "Status",
      "PartNumber", "InstallationLocation", "VendorId/Id", "VendorId/VendorName",
    ];
    const pages = await Promise.all([
      ["DeviceCode", safeTerm],
      ["DeviceName", safeTerm],
      ["SerialNumberNormalized", this.normalizeSerial(safeTerm)],
    ].map(([field, value]) => this.getItems<Row>(this.deviceList(), {
      select,
      expand: ["VendorId"],
      filter: `startswith(${field},'${value}')`,
      top: queryLimit,
      orderBy: [{ field: "DeviceCode", ascending: true }],
    })));

    const projectDeviceIds = new Set(project.deviceIds);
    const rowsById = new Map<number, Row>();
    pages.forEach((page) => page.items.forEach((row) => {
      const id = this.optionalId(row.Id);
      if (id && projectDeviceIds.has(id) && this.text(row.SerialNumberNormalized)) rowsById.set(id, row);
    }));
    return this.mapDevices(Array.from(rowsById.values())
      .sort((left, right) => (this.text(left.DeviceCode) || "").localeCompare(this.text(right.DeviceCode) || ""))
      .slice(0, safeLimit), project.id);
  }

  public async listVendors(): Promise<readonly IRmaVendorOption[]> {
    const items = await this.getAllItems<Row>("TSS_Vendor", {
      select: ["Id", "VendorID", "VendorName", "IsActive"],
      filter: "IsActive eq 1",
      top: 200,
    });
    const invalidItemIds: number[] = [];
    const vendors = items
      .map((row): IRmaVendorOption | undefined => {
        const id = this.optionalId(row.Id);
        const code = this.text(row.VendorID);
        const name = this.text(row.VendorName);
        if (!id || !code || !name) {
          if (id) invalidItemIds.push(id);
          return undefined;
        }
        return { id, code, name, active: row.IsActive !== false };
      })
      .filter((vendor): vendor is IRmaVendorOption => vendor !== undefined);
    if (invalidItemIds.length > 0) {
      console.warn("[RMA_VENDOR_CATALOG_INVALID_ROWS]", { itemIds: invalidItemIds });
    }
    return vendors;
  }

  public normalizeSerial(serialNumber: string): string {
    return serialNumber.trim().toUpperCase();
  }

  public async findByNormalizedSerial(normalizedSerial: string): Promise<IRmaDeviceSnapshot | undefined> {
    const value = this.normalizeSerial(normalizedSerial);
    if (!value) return undefined;
    const result = await this.getItems<Row>(this.deviceList(), {
      select: [
        "Id", "DeviceCode", "DeviceName", "SerialNumberNormalized", "Status",
        "PartNumber", "InstallationLocation", "VendorId/Id", "VendorId/VendorName",
      ],
      expand: ["VendorId"],
      filter: `SerialNumberNormalized eq '${this.escape(value)}'`,
      top: 2,
    });
    if (result.items.length > 1) {
      throw new RmaDomainError("RMA_NEW_SERIAL_DUPLICATE", "Có nhiều thiết bị dùng cùng số serial.");
    }
    if (!result.items[0]) return undefined;
    const id = this.requiredId(result.items[0].Id, "Device.Id");
    return this.mapDevice(result.items[0], await this.resolveProjectIds(result.items[0], id));
  }

  public async ensureReplacementDevice(
    input: Parameters<IRmaMdmPort["ensureReplacementDevice"]>[0],
  ): Promise<ReplacementDeviceResult> {
    const existing = await this.findDeviceByCode(input.deviceCode);
    if (existing) {
      this.notifyMdmChanged();
      return { value: existing, created: false };
    }
    const payload = {
      Title: input.deviceCode,
      DeviceCode: input.deviceCode,
      DeviceName: input.deviceName || input.deviceCode,
      SerialNumberNormalized: this.normalizeSerial(input.normalizedSerial),
      PartNumber: input.partNumber || null,
      InstallationLocation: input.installationLocation || null,
      VendorIdId: input.vendorId,
      Status: selectSupportAssetStatusChoice(input.status, await this.getFieldChoices(this.deviceList(), "Status")),
    };
    try {
      const created = await this.addItem<Row>(this.deviceList(), payload);
      const id = this.requiredId(created.Id, "Device.Id");
      const value = await this.getDeviceById(id);
      if (!value) throw new Error("Replacement Device could not be read after create.");
      return { value, created: true };
    } catch (caught) {
      const reconciled = await this.findDeviceByCode(input.deviceCode);
      if (reconciled) return { value: reconciled, created: false };
      throw caught;
    } finally {
      this.notifyMdmChanged();
    }
  }

  public async ensureProjectDeviceMembership(
    input: Parameters<IRmaMdmPort["ensureProjectDeviceMembership"]>[0],
  ): Promise<ProjectMembershipResult> {
    const row = await this.getItemById<Row>(this.projectList(), input.projectId, {
      select: [
        "Id", "ProjectCode", "ProjectName", "CustomerId/Id", "DeviceId/Id",
      ],
      expand: ["CustomerId", "DeviceId"],
    });
    if (!row) throw new RmaDomainError("RMA_DEVICE_PROJECT_MISMATCH", "Không tìm thấy dự án RMA.");
    const current = this.mapProject(row);
    if (current.deviceIds.indexOf(input.deviceId) >= 0) {
      this.notifyMdmChanged(current.id);
      return { value: current, changed: false };
    }
    const nextIds = Array.from(new Set(current.deviceIds.concat(input.deviceId)));
    try {
      await this.mergeWithEtag(this.projectList(), current.id, { DeviceIdId: { results: nextIds } }, this.etag(row));
      const updated = await this.getProjectById(current.id);
      if (!updated || nextIds.some((id) => updated.deviceIds.filter((value) => value === id).length !== 1)) {
        throw new RmaDomainError("RMA_OPERATION_FAILED", "Quan hệ thiết bị chưa được lưu đầy đủ trong dự án.");
      }
      return { value: updated, changed: true };
    } finally {
      this.notifyMdmChanged(current.id);
    }
  }

  public async ensureOldDeviceReplaced(deviceId: number): Promise<{
    readonly value: IRmaDeviceSnapshot;
    readonly changed: boolean;
  }> {
    const row = await this.getItemById<Row>(this.deviceList(), deviceId, {
      select: [
        "Id", "DeviceCode", "DeviceName", "SerialNumberNormalized", "Status",
        "PartNumber", "InstallationLocation", "VendorId/Id", "VendorId/VendorName",
      ],
      expand: ["VendorId"],
    });
    if (!row) throw new RmaDomainError("RMA_DEVICE_PROJECT_MISMATCH", "Không tìm thấy thiết bị cũ.");
    const current = await this.mapDevice(row, await this.resolveProjectIds(row, deviceId));
    if (current.status === "Retired") {
      this.notifyMdmChanged();
      return { value: current, changed: false };
    }
    const status = selectSupportAssetStatusChoice("Retired", await this.getFieldChoices(this.deviceList(), "Status"));
    try {
      await this.mergeWithEtag(this.deviceList(), deviceId, { Status: status }, this.etag(row));
      const updated = await this.getDeviceById(deviceId);
      if (!updated || updated.status !== "Retired") {
        throw new RmaDomainError("RMA_OPERATION_FAILED", "Thiết bị cũ chưa được lưu trạng thái ngưng sử dụng.");
      }
      return { value: updated, changed: true };
    } finally {
      this.notifyMdmChanged();
    }
  }

  public async ensureReplacementLineage(
    input: Parameters<IRmaMdmPort["ensureReplacementLineage"]>[0],
  ): Promise<ReplacementLineageResult> {
    const existing = await this.readLineage(input);
    if (existing) return { value: existing, created: false };
    try {
      await this.addItem<Row>(this.lineageList(), {
        Title: input.replacementKey,
        ReplacementKey: input.replacementKey,
        RmaIdId: input.rmaCaseId,
        TicketIdId: input.ticketId,
        OldDeviceIdId: input.oldDeviceId,
        NewDeviceIdId: input.newDeviceId,
        OwnerId: input.ownerId,
        ReplacementAt: input.replacementAt,
        ReceiveDate: input.receiveDate,
        RMACreatedDate: input.rmaCreatedDate,
        RmaCaseNo: input.rmaCaseNumber,
        NewSerial: input.newSerial,
      });
      const value = await this.readLineage(input);
      if (!value) throw new RmaDomainError("RMA_OPERATION_FAILED", "Không thể đọc lại lịch sử thay thế sau khi lưu.");
      return { value, created: true };
    } catch (caught) {
      const reconciled = await this.readLineage(input);
      if (reconciled) return { value: reconciled, created: false };
      throw caught;
    }
  }

  public async resolveSerial(normalizedSerial: string): Promise<{
    readonly normalizedSerial: string;
    readonly device?: IRmaDeviceSnapshot;
    readonly project?: IRmaProjectSnapshot;
    readonly customerId?: number;
  }> {
    const normalized = this.normalizeSerial(normalizedSerial);
    const resolved = await this.catalog.resolveDeviceBySerial(normalized);
    if (!resolved) return { normalizedSerial: normalized };
    const [device, project] = await Promise.all([
      this.getDeviceById(resolved.id),
      this.getProjectById(resolved.projectId),
    ]);
    return { normalizedSerial: normalized, device, project, customerId: resolved.customerId };
  }

  private async findDeviceByCode(deviceCode: string): Promise<IRmaDeviceSnapshot | undefined> {
    const result = await this.getItems<Row>(this.deviceList(), {
      select: [
        "Id", "DeviceCode", "DeviceName", "SerialNumberNormalized", "Status",
        "PartNumber", "InstallationLocation", "VendorId/Id", "VendorId/VendorName",
      ],
      expand: ["VendorId"],
      filter: `DeviceCode eq '${this.escape(deviceCode)}'`,
      top: 2,
    });
    if (result.items.length > 1) throw new RmaDomainError("RMA_OPERATION_FAILED", "Trùng mã thiết bị thay thế.");
    if (!result.items[0]) return undefined;
    const id = this.requiredId(result.items[0].Id, "Device.Id");
    return this.mapDevice(result.items[0], await this.resolveProjectIds(result.items[0], id));
  }

  private async getDevicesByIds(deviceIds: readonly number[]): Promise<readonly Row[]> {
    const uniqueIds = Array.from(new Set(deviceIds.filter((id) => Number.isInteger(id) && id > 0)));
    const rows: Row[] = [];
    for (let offset = 0; offset < uniqueIds.length; offset += 40) {
      const batch = uniqueIds.slice(offset, offset + 40);
      const result = await this.getItems<Row>(this.deviceList(), {
        select: [
          "Id", "DeviceCode", "DeviceName", "SerialNumberNormalized", "Status",
          "PartNumber", "InstallationLocation", "VendorId/Id", "VendorId/VendorName",
        ],
        expand: ["VendorId"],
        filter: `(${batch.map((id) => `Id eq ${id}`).join(" or ")})`,
        top: batch.length,
      });
      rows.push(...result.items);
    }
    return rows;
  }

  private async resolveProjectIds(row: Row, deviceId: number): Promise<readonly number[]> {
    const serial = this.requiredText(row.SerialNumberNormalized, "Device.SerialNumberNormalized");
    const resolved = await this.catalog.resolveDeviceBySerial(serial);
    if (!resolved || resolved.id !== deviceId) return [];
    const projectIds = (resolved.projects || []).map((project) => project.id);
    if (projectIds.length === 0 && resolved.projectId) projectIds.push(resolved.projectId);
    return Array.from(new Set(projectIds));
  }

  private async mapDevice(row: Row, projectIds: readonly number[]): Promise<IRmaDeviceSnapshot> {
    const periods = await readDeviceSupportPeriods(this, [this.requiredId(row.Id, "Device.Id")], projectIds.length === 1 ? projectIds[0] : undefined);
    return this.mapDeviceSnapshot(row, projectIds, latestDeviceSupportPeriod(periods)?.SupportEndAt);
  }

  private async mapDevices(rows: Row[], projectId: number): Promise<IRmaDeviceSnapshot[]> {
    const periods = await readDeviceSupportPeriods(this, rows.map(row => this.requiredId(row.Id, "Device.Id")), projectId);
    return rows.map(row => this.mapDeviceSnapshot(row, [projectId], latestDeviceSupportPeriod(periods.filter(period => period.DeviceId?.Id === row.Id))?.SupportEndAt));
  }

  private mapDeviceSnapshot(row: Row, projectIds: readonly number[], supportEndAt?: string): IRmaDeviceSnapshot {
    const serial = this.requiredText(row.SerialNumberNormalized, "Device.SerialNumberNormalized");
    const vendor = this.lookup(row.VendorId);
    const status = normalizeSupportAssetStatus(row.Status);
    if (!status) throw new RmaDomainError("RMA_OPERATION_FAILED", "Trạng thái thiết bị không thuộc danh mục được hỗ trợ.");
    return {
      id: this.requiredId(row.Id, "Device.Id"),
      code: this.requiredText(row.DeviceCode, "Device.DeviceCode"),
      name: this.text(row.DeviceName),
      serialNumber: serial,
      normalizedSerial: this.normalizeSerial(serial),
      status,
      partNumber: this.text(row.PartNumber),
      installationLocation: this.text(row.InstallationLocation),
      vendorId: this.optionalId(vendor?.Id),
      vendorName: this.text(vendor?.VendorName),
      supportEndAt,
      projectIds: Array.from(new Set(projectIds)),
    };
  }

  private mapProject(row: Row): IRmaProjectSnapshot {
    const customer = this.lookup(row.CustomerId);
    return {
      id: this.requiredId(row.Id, "Project.Id"),
      code: this.requiredText(row.ProjectCode, "Project.ProjectCode"),
      name: this.text(row.ProjectName),
      customerId: this.requiredId(customer?.Id ?? row.CustomerIdId, "Project.CustomerId"),
      serviceEndDate: this.text(row.ServiceEndDate),
      deviceIds: this.lookupArray(row.DeviceId ?? row.DeviceIdId)
        .map((item) => this.optionalId(typeof item === "object" ? (item as Row).Id : item))
        .filter((id): id is number => id !== undefined),
    };
  }

  private async readLineage(input: Parameters<IRmaMdmPort["ensureReplacementLineage"]>[0]): Promise<IRmaReplacementLineage | undefined> {
    const result = await this.getItems<Row>(this.lineageList(), {
      select: ["Id", "ReplacementKey", "RmaId/Id", "TicketId/Id", "OldDeviceId/Id", "NewDeviceId/Id"],
      expand: ["RmaId", "TicketId", "OldDeviceId", "NewDeviceId"],
      filter: `ReplacementKey eq '${this.escape(input.replacementKey)}'`,
      top: 2,
    });
    if (result.items.length > 1) throw new RmaDomainError("RMA_OPERATION_FAILED", "Trùng khóa lịch sử thay thế.");
    const row = result.items[0];
    if (!row) return undefined;
    const lineage: IRmaReplacementLineage = {
      id: this.requiredId(row.Id, "Replacement.Id"),
      replacementKey: this.requiredText(row.ReplacementKey, "Replacement.ReplacementKey"),
      rmaCaseId: this.requiredId(this.lookup(row.RmaId)?.Id, "Replacement.RmaId"),
      oldDeviceId: this.requiredId(this.lookup(row.OldDeviceId)?.Id, "Replacement.OldDeviceId"),
      newDeviceId: this.requiredId(this.lookup(row.NewDeviceId)?.Id, "Replacement.NewDeviceId"),
    };
    if (lineage.replacementKey !== input.replacementKey || lineage.rmaCaseId !== input.rmaCaseId
      || lineage.oldDeviceId !== input.oldDeviceId || lineage.newDeviceId !== input.newDeviceId
      || this.requiredId(this.lookup(row.TicketId)?.Id, "Replacement.TicketId") !== input.ticketId) {
      throw new RmaDomainError("RMA_OPERATION_FAILED", "Lịch sử thay thế không khớp RMA, Ticket hoặc cặp thiết bị.");
    }
    return lineage;
  }

  private lookup(value: unknown): Row | undefined {
    return value && typeof value === "object" && !Array.isArray(value) ? value as Row : undefined;
  }

  private lookupArray(value: unknown): unknown[] {
    if (Array.isArray(value)) return value;
    const row = this.lookup(value);
    const results = row?.results;
    if (Array.isArray(results)) return results;
    if (value === undefined || value === null) return [];
    return [value];
  }

  private etag(row: Row): string {
    const metadata = this.lookup(row.__metadata);
    return this.text(row["@odata.etag"] ?? metadata?.etag ?? row.OData__UIVersionString) || "";
  }

  private requiredId(value: unknown, field: string): number {
    const id = this.optionalId(value);
    if (!id) throw new RmaDomainError("RMA_OPERATION_FAILED", `Thiếu trường ${field}.`);
    return id;
  }

  private optionalId(value: unknown): number | undefined {
    const parsed = typeof value === "number" ? value : Number(value);
    return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
  }

  private requiredText(value: unknown, field: string): string {
    const text = this.text(value);
    if (!text) throw new RmaDomainError("RMA_OPERATION_FAILED", `Thiếu trường ${field}.`);
    return text;
  }

  private text(value: unknown): string | undefined {
    return typeof value === "string" && value.trim() ? value.trim() : undefined;
  }

  private escape(value: string): string { return value.replace(/'/g, "''"); }

  private deviceList(): string {
    if (!ENV_TSS_DEVICES_LIST_TITLE) throw new Error("TSS_DEVICES_LIST_TITLE is not configured.");
    return ENV_TSS_DEVICES_LIST_TITLE;
  }

  private projectList(): string {
    if (!ENV_TSS_PROJECTS_LIST_TITLE) throw new Error("TSS_PROJECTS_LIST_TITLE is not configured.");
    return ENV_TSS_PROJECTS_LIST_TITLE;
  }

  private lineageList(): string {
    if (!ENV_TSS_DEVICE_REPLACEMENTS_LIST_TITLE) throw new Error("TSS_DEVICE_REPLACEMENTS_LIST_TITLE is not configured.");
    return ENV_TSS_DEVICE_REPLACEMENTS_LIST_TITLE;
  }

  private notifyMdmChanged(projectId?: number): void {
    try { this.onMdmChanged(projectId); }
    catch (error) {
      // Cache observers must never turn a committed MDM write into a failed RMA.
      rmaDiagnosticWarn("RMA_MDM_CACHE_INVALIDATION_FAILED", { projectId }, error);
    }
  }
}
