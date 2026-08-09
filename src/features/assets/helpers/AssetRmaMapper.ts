import {
  ASSET_RMA_STATUSES,
  type AssetRmaStatus,
  type IAssetRmaCase,
} from "../models/IAssetRmaCase";

export const ASSET_RMA_FIELDS = {
  id: "Id",
  ticketId: "TicketId",
  assetId: "AssetId",
  originalSerialNumber: "OriginalSerialNumber",
  replacementSerialNumber: "ReplacementSerialNumber",
  vendorCaseReference: "VendorCaseReference",
  status: "Status",
  openedAt: "OpenedAt",
} as const;

export type IAssetRmaListItem = Record<string, string | number | undefined>;

export class AssetRmaMapper {
  public static mapCase(item: IAssetRmaListItem): IAssetRmaCase {
    return {
      id: this.getRequiredNumber(item, ASSET_RMA_FIELDS.id),
      ticketId: this.getRequiredNumber(item, ASSET_RMA_FIELDS.ticketId),
      assetId: this.getRequiredNumber(item, ASSET_RMA_FIELDS.assetId),
      originalSerialNumber: this.getRequiredString(item, ASSET_RMA_FIELDS.originalSerialNumber),
      replacementSerialNumber: this.getOptionalString(item, ASSET_RMA_FIELDS.replacementSerialNumber),
      vendorCaseReference: this.getOptionalString(item, ASSET_RMA_FIELDS.vendorCaseReference),
      status: this.getStatus(item[ASSET_RMA_FIELDS.status]),
      openedAt: this.getRequiredDate(item, ASSET_RMA_FIELDS.openedAt),
    };
  }

  public static toListItem(input: Partial<IAssetRmaCase>): Record<string, unknown> {
    const data: Record<string, unknown> = {};
    this.assign(data, ASSET_RMA_FIELDS.ticketId, input.ticketId);
    this.assign(data, ASSET_RMA_FIELDS.assetId, input.assetId);
    this.assign(data, ASSET_RMA_FIELDS.originalSerialNumber, input.originalSerialNumber);
    this.assign(data, ASSET_RMA_FIELDS.replacementSerialNumber, input.replacementSerialNumber);
    this.assign(data, ASSET_RMA_FIELDS.vendorCaseReference, input.vendorCaseReference);
    this.assign(data, ASSET_RMA_FIELDS.status, input.status);
    this.assign(data, ASSET_RMA_FIELDS.openedAt, input.openedAt?.toISOString());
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
    return typeof value === "string" && value.trim() ? value : undefined;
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
}
