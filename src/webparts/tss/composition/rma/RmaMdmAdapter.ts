import type { WebPartContext } from "@microsoft/sp-webpart-base";

import {
  ENV_TSS_DEVICES_LIST_TITLE,
  ENV_TSS_PROJECTS_LIST_TITLE,
  ENV_TSS_TARGET_SITE_URL,
} from "@config/EnvConfig";
import { fetchWithRetryAndTimeout } from "@core/helper/httpHelper";
import ListRepository from "@core/repositories/ListRepository";
import type {
  IRmaDeviceSnapshot,
  IRmaMdmPort,
  IRmaProjectSnapshot,
  IRmaReplacementLineage,
  IRmaVendorOption,
} from "@features/rma/contracts/IRmaIntegrationPorts";
import { RmaDomainError } from "@features/rma/domain/RmaErrors";
import type { ITicketCatalogGateway } from "@features/tickets/contracts/ITicketDependencyGateways";
import { SharePointTicketCatalogGateway } from "@features/tickets/adapters/sharepointAdapter/SharePointTicketCatalogGateway";

type Row = Record<string, unknown>;
type ReplacementDeviceResult = Awaited<ReturnType<IRmaMdmPort["ensureReplacementDevice"]>>;
type ProjectMembershipResult = Awaited<ReturnType<IRmaMdmPort["ensureProjectDeviceMembership"]>>;
type ReplacementLineageResult = Awaited<ReturnType<IRmaMdmPort["ensureReplacementLineage"]>>;

/** RMA MDM adapter that preserves the old Device and creates a replacement Device. */
export class RmaMdmAdapter extends ListRepository implements IRmaMdmPort {
  private readonly catalog: Pick<ITicketCatalogGateway, "resolveDeviceBySerial">;

  public constructor(
    context: WebPartContext,
    catalog: Pick<ITicketCatalogGateway, "resolveDeviceBySerial"> = new SharePointTicketCatalogGateway(context),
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
        "Id", "ProjectCode", "ProjectName", "CustomerId/Id", "DeviceId/Id",
      ],
      expand: ["CustomerId", "DeviceId"],
    });
    return row ? this.mapProject(row) : undefined;
  }

  public async listEligibleDevices(projectId: number): Promise<readonly IRmaDeviceSnapshot[]> {
    const project = await this.getProjectById(projectId);
    if (!project || project.deviceIds.length === 0) return [];
    const rows = await this.getDevicesByIds(project.deviceIds);
    return rows
      .filter((row) => ["Đang hoạt động", "Operating"].indexOf(this.requiredText(row.Status, "Device.Status")) >= 0)
      .map((row) => this.mapDevice(row, [project.id]));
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
    if (existing) return { value: existing, created: false };
    const payload = {
      Title: input.deviceCode,
      DeviceCode: input.deviceCode,
      DeviceName: input.deviceName || input.deviceCode,
      SerialNumberNormalized: this.normalizeSerial(input.normalizedSerial),
      PartNumber: input.partNumber || null,
      InstallationLocation: input.installationLocation || null,
      VendorIdId: input.vendorId,
      Status: input.status,
      SupportStartAt: input.warrantyStartAt || null,
      SupportEndAt: input.warrantyEndAt || null,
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
    if (current.deviceIds.indexOf(input.deviceId) >= 0) return { value: current, changed: false };
    const nextIds = Array.from(new Set(current.deviceIds.concat(input.deviceId)));
    await this.mergeWithEtag(
      this.projectList(),
      current.id,
      { DeviceIdId: { results: nextIds } },
      this.etag(row),
    );
    const updated = await this.getProjectById(current.id);
    if (!updated) throw new RmaDomainError("RMA_OPERATION_FAILED", "Không thể đọc lại dự án sau khi cập nhật.");
    return { value: updated, changed: true };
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
    const current = this.mapDevice(row, await this.resolveProjectIds(row, deviceId));
    if (current.status === "Thay thế" || current.status === "Replaced") return { value: current, changed: false };
    await this.mergeWithEtag(this.deviceList(), deviceId, { Status: "Thay thế" }, this.etag(row));
    const updated = await this.getDeviceById(deviceId);
    if (!updated) throw new RmaDomainError("RMA_OPERATION_FAILED", "Không thể đọc lại thiết bị cũ.");
    return { value: updated, changed: true };
  }

  public async ensureReplacementLineage(
    input: Parameters<IRmaMdmPort["ensureReplacementLineage"]>[0],
  ): Promise<ReplacementLineageResult> {
    const listTitle = "TSS_DeviceReplacements";
    const existing = await this.getItems<Row>(listTitle, {
      select: ["Id", "ReplacementKey", "RmaId/Id", "OldDeviceId/Id", "NewDeviceId/Id"],
      expand: ["RmaId", "OldDeviceId", "NewDeviceId"],
      filter: `ReplacementKey eq '${this.escape(input.replacementKey)}'`,
      top: 2,
    });
    if (existing.items.length > 1) throw new RmaDomainError("RMA_OPERATION_FAILED", "Trùng khóa lịch sử thay thế.");
    if (existing.items[0]) return { value: this.mapLineage(existing.items[0], input), created: false };
    try {
      const created = await this.addItem<Row>(listTitle, {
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
      return { value: this.mapLineage(created, input), created: true };
    } catch (caught) {
      const reconciled = await this.getItems<Row>(listTitle, {
        select: ["Id", "ReplacementKey", "RmaId/Id", "OldDeviceId/Id", "NewDeviceId/Id"],
        expand: ["RmaId", "OldDeviceId", "NewDeviceId"],
        filter: `ReplacementKey eq '${this.escape(input.replacementKey)}'`,
        top: 2,
      });
      if (reconciled.items[0]) return { value: this.mapLineage(reconciled.items[0], input), created: false };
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

  protected async mergeWithEtag(
    listTitle: string,
    id: number,
    payload: Record<string, unknown>,
    expectedEtag: string,
  ): Promise<void> {
    if (!expectedEtag) throw new RmaDomainError("RMA_CONCURRENT_UPDATE", "Thiếu ETag MDM để cập nhật an toàn.");
    const entityType = await this.ensureListItemEntityType(listTitle);
    const response = await fetchWithRetryAndTimeout(
      this.context.spHttpClient,
      this.buildListItemEndpoint(listTitle, id),
      "POST",
      {
        headers: {
          Accept: "application/json;odata=verbose",
          "Content-Type": "application/json;odata=verbose",
          "OData-Version": "3.0",
          "IF-MATCH": expectedEtag,
          "X-HTTP-Method": "MERGE",
        },
        body: JSON.stringify({ __metadata: { type: entityType }, ...payload }),
      },
      { maxRetries: 0 },
    );
    if (response.status === 412) throw new RmaDomainError("RMA_CONCURRENT_UPDATE", "Dữ liệu MDM đã được cập nhật.");
    if (!response.ok) throw new RmaDomainError("RMA_OPERATION_FAILED", "Không thể cập nhật dữ liệu MDM.");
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

  private mapDevice(row: Row, projectIds: readonly number[]): IRmaDeviceSnapshot {
    const serial = this.requiredText(row.SerialNumberNormalized, "Device.SerialNumberNormalized");
    const vendor = this.lookup(row.VendorId);
    return {
      id: this.requiredId(row.Id, "Device.Id"),
      code: this.requiredText(row.DeviceCode, "Device.DeviceCode"),
      name: this.text(row.DeviceName),
      serialNumber: serial,
      normalizedSerial: this.normalizeSerial(serial),
      status: this.requiredText(row.Status, "Device.Status"),
      partNumber: this.text(row.PartNumber),
      installationLocation: this.text(row.InstallationLocation),
      vendorId: this.optionalId(vendor?.Id),
      vendorName: this.text(vendor?.VendorName),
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
      deviceIds: this.lookupArray(row.DeviceId ?? row.DeviceIdId)
        .map((item) => this.optionalId(typeof item === "object" ? (item as Row).Id : item))
        .filter((id): id is number => id !== undefined),
    };
  }

  private mapLineage(row: Row, fallback: Parameters<IRmaMdmPort["ensureReplacementLineage"]>[0]): IRmaReplacementLineage {
    return {
      id: this.requiredId(row.Id, "Replacement.Id"),
      replacementKey: this.text(row.ReplacementKey) || fallback.replacementKey,
      rmaCaseId: this.optionalId(this.lookup(row.RmaId)?.Id) || fallback.rmaCaseId,
      oldDeviceId: this.optionalId(this.lookup(row.OldDeviceId)?.Id) || fallback.oldDeviceId,
      newDeviceId: this.optionalId(this.lookup(row.NewDeviceId)?.Id) || fallback.newDeviceId,
    };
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
}
