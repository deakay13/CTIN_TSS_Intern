import {
  ASSET_RMA_STATUSES,
  type AssetRmaStatus,
  type IAssetRmaCase,
} from "../models/IAssetRmaCase";

export const ASSET_RMA_FIELDS = {
  id: "Id",
  ticketId: "TicketId", // (Lookup) Tên cột trên SP là TicketId
  assetId: "OldDeviceIdId", // Cột trên SP là OldDeviceId (Lookup), API cần truyền OldDeviceIdId
  originalSerialNumber: "OriginalSerialNumber", // Tạm giữ (nếu có dùng)
  replacementSerialNumber: "NewSerial",
  vendorCaseReference: "RmaCaseNo",
  status: "Status", // Tạm giữ
  openedAt: "RMACreatedDate",
  note: "Note",
  owner: "Owner", // (Lookup) Tên cột trên SP là Owner
  receivedAt: "ReceiveDate",
  defectReceivedAt: "DefectReceiveDate",
  defectReturnedAt: "DefectReturnDate",
  replacementAt: "ReplacementAt", // Cột ReplacementAt trên SP
} as const;

export type IAssetRmaListItem = Record<string, string | number | { Id?: unknown; Title?: unknown; EMail?: unknown } | undefined>;

export class AssetRmaMapper {
  public static mapCase(item: IAssetRmaListItem): IAssetRmaCase {
    // ticketId can be optional now if it's missing or 0
    let ticketId: number | undefined = undefined;
    const ticketValue = item[ASSET_RMA_FIELDS.ticketId];
    if (ticketValue && typeof ticketValue === "object") {
      const lookupId = Number(ticketValue.Id);
      ticketId = Number.isInteger(lookupId) && lookupId > 0 ? lookupId : undefined;
    } else if (typeof ticketValue === "number" && ticketValue !== 0) {
      ticketId = ticketValue;
    } else if (typeof ticketValue === "string" && ticketValue) {
      ticketId = parseInt(ticketValue, 10) || undefined;
    }

    return {
      id: this.getRequiredNumber(item, ASSET_RMA_FIELDS.id),
      ticketId: ticketId,
      assetId: this.getRequiredNumber(item, ASSET_RMA_FIELDS.assetId),
      assetCode: typeof item.AssetCode === "string" ? item.AssetCode : (typeof item.DeviceCode === "string" ? item.DeviceCode : ""),
      originalSerialNumber: this.getOptionalString(item, ASSET_RMA_FIELDS.originalSerialNumber) || "N/A", // Not in SP list, fallback to N/A
      replacementSerialNumber: this.getOptionalString(item, ASSET_RMA_FIELDS.replacementSerialNumber),
      vendorCaseReference: this.getOptionalString(item, ASSET_RMA_FIELDS.vendorCaseReference),
      status: (this.getOptionalString(item, ASSET_RMA_FIELDS.status) as any) || "Closed", // Not in SP list, fallback to Closed
      openedAt: this.getRequiredDate(item, ASSET_RMA_FIELDS.openedAt),
      replacementAt: this.getOptionalDate(item, ASSET_RMA_FIELDS.replacementAt),
      note: this.getOptionalString(item, ASSET_RMA_FIELDS.note),
      owner: this.getOptionalString(item, ASSET_RMA_FIELDS.owner),
      receivedAt: this.getOptionalDate(item, ASSET_RMA_FIELDS.receivedAt),
      defectReceivedAt: this.getOptionalDate(item, ASSET_RMA_FIELDS.defectReceivedAt),
      defectReturnedAt: this.getOptionalDate(item, ASSET_RMA_FIELDS.defectReturnedAt),
    };
  }

  public static toListItem(input: Partial<IAssetRmaCase>): Record<string, unknown> {
    const data: Record<string, unknown> = {};
    if (input.ticketId !== undefined) {
      this.assign(data, ASSET_RMA_FIELDS.ticketId, input.ticketId);
    }
    this.assign(data, ASSET_RMA_FIELDS.assetId, input.assetId);
    // this.assign(data, ASSET_RMA_FIELDS.originalSerialNumber, input.originalSerialNumber); // Not in SP List
    this.assign(data, ASSET_RMA_FIELDS.replacementSerialNumber, input.replacementSerialNumber);
    this.assign(data, ASSET_RMA_FIELDS.vendorCaseReference, input.vendorCaseReference);
    // this.assign(data, ASSET_RMA_FIELDS.status, input.status || "Closed"); // Not in SP List
    
    const openedAtStr = input.openedAt instanceof Date ? input.openedAt.toISOString() : (input.openedAt || new Date().toISOString());
    this.assign(data, ASSET_RMA_FIELDS.openedAt, openedAtStr);
    
    if (input.replacementAt) {
      this.assign(data, ASSET_RMA_FIELDS.replacementAt, input.replacementAt instanceof Date ? input.replacementAt.toISOString() : input.replacementAt);
    }
    
    this.assign(data, ASSET_RMA_FIELDS.note, input.note);
    this.assign(data, ASSET_RMA_FIELDS.owner, input.owner);
    this.assign(data, ASSET_RMA_FIELDS.receivedAt, input.receivedAt instanceof Date ? input.receivedAt.toISOString() : input.receivedAt);
    this.assign(data, ASSET_RMA_FIELDS.defectReceivedAt, input.defectReceivedAt instanceof Date ? input.defectReceivedAt.toISOString() : input.defectReceivedAt);
    this.assign(data, ASSET_RMA_FIELDS.defectReturnedAt, input.defectReturnedAt instanceof Date ? input.defectReturnedAt.toISOString() : input.defectReturnedAt);

    return data;
  }

  private static assign(data: Record<string, unknown>, field: string, value: unknown): void {
    if (value !== undefined) data[field] = value;
  }

  private static getRequiredNumber(item: IAssetRmaListItem, field: string): number {
    const value = item[field];
    if (typeof value !== "number") throw new Error(`Asset RMA field '${field}' is required.`);
    return value;
  }

  private static getRequiredString(item: IAssetRmaListItem, field: string): string {
    const value = item[field];
    if (typeof value !== "string" || !value.trim()) {
      throw new Error(`Asset RMA field '${field}' is required.`);
    }
    return value;
  }

  private static getOptionalString(item: IAssetRmaListItem, field: string): string | undefined {
    const value = item[field];
    if (typeof value === "string") return value.trim() || undefined;
    if (value && typeof value === "object") {
      const personValue = value.Title || value.EMail;
      return typeof personValue === "string" && personValue.trim() ? personValue.trim() : undefined;
    }
    return undefined;
  }

  private static getStatus(value: IAssetRmaListItem[string]): AssetRmaStatus {
    if (typeof value !== "string" || ASSET_RMA_STATUSES.indexOf(value as AssetRmaStatus) < 0) {
      throw new Error("Asset RMA case has an invalid Status value.");
    }
    return value as AssetRmaStatus;
  }

  private static getRequiredDate(item: IAssetRmaListItem, field: string): Date {
    const value = item[field];
    const date = typeof value === "string" ? new Date(value) : undefined;
    if (!date || Number.isNaN(date.getTime())) {
      throw new Error(`Asset RMA field '${field}' is not a valid date.`);
    }
    return date;
  }

  private static getOptionalDate(item: IAssetRmaListItem, field: string): Date | undefined {
    const value = item[field];
    if (typeof value === "string" && value.trim()) {
      const date = new Date(value);
      if (!Number.isNaN(date.getTime())) {
        return date;
      }
    }
    return undefined;
  }
}
